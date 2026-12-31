import mongoose, { type HydratedDocument, type InferSchemaType } from "mongoose";

export const ORDER_STATUSES = ["Processing", "Shipped", "Delivered", "Cancelled"] as const;

export const shippingSchema = new mongoose.Schema(
  {
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    country: { type: String, required: true },
    // A string, so nothing is lost if a code ever starts with a zero.
    pinCode: { type: String, required: true },
    phone: String,
  },
  { _id: false }
);

export const orderItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  photo: { type: String, required: true },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
});

const schema = new mongoose.Schema(
  {
    shippingInfo: { type: shippingSchema, required: true },
    user: { type: String, ref: "User", required: true, index: true },
    subtotal: { type: Number, required: true },
    tax: { type: Number, required: true },
    shippingCharges: { type: Number, required: true },
    discount: { type: Number, required: true },
    total: { type: Number, required: true },
    coupon: String,
    status: { type: String, enum: ORDER_STATUSES, default: "Processing", required: true },
    shippedAt: Date,
    deliveredAt: Date,
    cancelledAt: Date,
    // "manual" marks older orders that were saved without a payment id.
    refund: { type: String, enum: ["pending", "refunded", "manual"] },
    paymentIntentId: String,
    orderItems: { type: [orderItemSchema], required: true },
  },
  { timestamps: true }
);

schema.index({ createdAt: -1 });
// One payment can only ever make one order. Older orders have no payment id.
schema.index(
  { paymentIntentId: 1 },
  { unique: true, partialFilterExpression: { paymentIntentId: { $type: "string" } } }
);

export type OrderDocument = HydratedDocument<InferSchemaType<typeof schema>>;
export const Order = mongoose.model("Order", schema);
