import mongoose from "mongoose";
import { Checkout } from "../models/checkout.js";
import { Coupon } from "../models/coupon.js";
import { Order, type OrderDocument } from "../models/order.js";
import { Product } from "../models/product.js";
import { productsChanged, statsChanged } from "../utils/cache.js";
import { HttpError } from "../utils/http-error.js";
import { toPaise } from "../utils/money.js";
import { services } from "./index.js";

const isDuplicate = (error: unknown) =>
  (error as { code?: unknown })?.code === 11000;

/** The payment went through but the order can no longer be filled. */
class CannotFill extends Error {}

/**
 * Turns a successful payment into an order. The browser calls this right after
 * paying and Stripe's webhook calls it too, so it must be safe to run twice.
 */
export const placeOrder = async (paymentIntentId: string, userId?: string) => {
  const checkout = await Checkout.findOne({ paymentIntentId });
  if (!checkout || (userId && checkout.user !== userId))
    throw new HttpError(404, "We could not find that payment");

  if (checkout.refundedBecause) throw new HttpError(409, checkout.refundedBecause);

  const existing = await Order.findOne({ paymentIntentId });
  if (existing) return { order: existing, created: false };

  const payment = await services.getPayment(paymentIntentId);
  if (!payment.succeeded || payment.amountReceived !== toPaise(checkout.total))
    throw new HttpError(402, "This payment has not been completed");

  try {
    const order = await mongoose.connection.transaction(async (session) => {
      const [created] = await Order.create(
        [
          {
            paymentIntentId,
            user: checkout.user,
            shippingInfo: checkout.shippingInfo,
            orderItems: checkout.orderItems,
            subtotal: checkout.subtotal,
            tax: checkout.tax,
            shippingCharges: checkout.shippingCharges,
            discount: checkout.discount,
            total: checkout.total,
            coupon: checkout.coupon,
          },
        ],
        { session }
      );

      for (const item of checkout.orderItems) {
        // Only matches while enough is left, so stock can never go below zero.
        const taken = await Product.updateOne(
          { _id: item.productId, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { session }
        );
        if (taken.modifiedCount === 0)
          throw new CannotFill(`${item.name} sold out while you were paying`);
      }

      if (checkout.coupon) {
        const redeemed = await Coupon.updateOne(
          {
            code: checkout.coupon,
            $expr: {
              $lt: [{ $ifNull: ["$used", 0] }, { $ifNull: ["$maxUses", 1] }],
            },
          },
          { $inc: { used: 1 } },
          { session }
        );
        if (redeemed.modifiedCount === 0)
          throw new CannotFill("Your coupon was used up while you were paying");
      }

      return created;
    });

    productsChanged();
    statsChanged();
    return { order: order as unknown as OrderDocument, created: true };
  } catch (error) {
    if (isDuplicate(error)) {
      const order = await Order.findOne({ paymentIntentId });
      if (order) return { order, created: false };
    }

    if (error instanceof CannotFill) {
      await services.refundPayment(paymentIntentId);
      const message = `${error.message}. Your ₹${checkout.total} has been refunded.`;
      await Checkout.updateOne({ paymentIntentId }, { refundedBecause: message });
      throw new HttpError(409, message);
    }

    throw error;
  }
};

/** Puts the items back on the shelf and returns the money. */
export const cancelOrder = async (id: string) => {
  const order = await mongoose.connection.transaction(async (session) => {
    const cancelled = await Order.findOneAndUpdate(
      { _id: id, status: "Processing" },
      { status: "Cancelled", cancelledAt: new Date(), refund: "pending" },
      { returnDocument: "after", session }
    );
    if (!cancelled)
      throw new HttpError(409, "This order has already shipped, so it cannot be cancelled");

    for (const item of cancelled.orderItems)
      await Product.updateOne(
        { _id: item.productId },
        { $inc: { stock: item.quantity } },
        { session }
      );

    return cancelled;
  });

  productsChanged();
  statsChanged();
  return refundCancelled(order as unknown as OrderDocument);
};

/** Kept apart so a refund that failed can be tried again. */
export const refundCancelled = async (order: OrderDocument) => {
  if (!order.paymentIntentId) {
    order.refund = "manual";
  } else {
    try {
      await services.refundPayment(order.paymentIntentId);
      order.refund = "refunded";
    } catch (error) {
      console.error(`Refund failed for order ${order._id}`, error);
      return order;
    }
  }
  await order.save();
  return order;
};
