import mongoose from "mongoose";
import { orderItemSchema, shippingSchema } from "./order.js";

/**
 * What the shopper agreed to pay for, saved when the payment starts. The order
 * is built from this record and never from what the browser sends afterwards.
 */
const schema = new mongoose.Schema({
  paymentIntentId: { type: String, required: true, unique: true },
  user: { type: String, required: true },
  shippingInfo: { type: shippingSchema, required: true },
  orderItems: { type: [orderItemSchema], required: true },
  subtotal: { type: Number, required: true },
  tax: { type: Number, required: true },
  shippingCharges: { type: Number, required: true },
  discount: { type: Number, required: true },
  total: { type: Number, required: true },
  coupon: String,
  // Set when the payment had to be returned, with the reason to show.
  refundedBecause: String,
  // MongoDB removes checkouts a week after they were started.
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 },
});

export const Checkout = mongoose.model("Checkout", schema);
