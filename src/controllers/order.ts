import type { Request } from "express";
import { handler } from "../middlewares/error.js";
import { Order } from "../models/order.js";
import { cancelOrder, placeOrder, refundCancelled } from "../services/orders.js";
import { statsChanged } from "../utils/cache.js";
import { HttpError } from "../utils/http-error.js";
import { confirmInput, readId } from "../utils/validate.js";

export const newOrder = handler(async (req, res) => {
  const { paymentIntentId } = confirmInput.parse(req.body ?? {});
  const { order, created } = await placeOrder(paymentIntentId, req.user!._id);
  res
    .status(created ? 201 : 200)
    .json({ success: true, message: "Order placed", orderId: order._id });
});

export const myOrders = handler(async (req, res) => {
  const orders = await Order.find({ user: req.user!._id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, orders });
});

export const allOrders = handler(async (_req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 }).populate("user", "name").lean();
  res.json({ success: true, orders });
});

/** Shoppers can open their own orders. Admins can open any. */
const findOrder = async (req: Request) => {
  const order = await Order.findById(readId(req.params.id, "Order"));
  const allowed = order && (req.user!.role === "admin" || order.user === req.user!._id);
  // Same answer for "not yours" and "does not exist", so ids cannot be probed.
  if (!allowed) throw new HttpError(404, "Order not found");
  return order;
};

export const singleOrder = handler(async (req, res) => {
  const order = await findOrder(req);
  await order.populate("user", "name email");
  res.json({ success: true, order });
});

export const processOrder = handler(async (req, res) => {
  const order = await findOrder(req);

  if (order.status === "Processing") order.set({ status: "Shipped", shippedAt: new Date() });
  else if (order.status === "Shipped")
    order.set({ status: "Delivered", deliveredAt: new Date() });
  else throw new HttpError(409, `This order is already ${order.status.toLowerCase()}`);

  await order.save();
  statsChanged();
  res.json({ success: true, message: `Order marked as ${order.status.toLowerCase()}` });
});

export const cancel = handler(async (req, res) => {
  const order = await findOrder(req);
  const cancelled =
    order.status === "Cancelled" && order.refund === "pending"
      ? await refundCancelled(order)
      : await cancelOrder(String(order._id));

  const message = {
    refunded: `Order cancelled. ₹${cancelled.total} is on its way back to you.`,
    pending: "Order cancelled. The refund did not go through yet; please try again shortly.",
    manual: "Order cancelled. This older order needs to be refunded by hand.",
  }[cancelled.refund ?? "pending"];
  res.json({ success: true, message });
});

export const deleteOrder = handler(async (req, res) => {
  const order = await findOrder(req);
  if (order.status === "Processing" || order.status === "Shipped")
    throw new HttpError(409, "Finish or cancel this order before deleting it");

  await order.deleteOne();
  statsChanged();
  res.json({ success: true, message: "Order deleted" });
});
