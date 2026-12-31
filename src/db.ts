import mongoose from "mongoose";
import { config } from "./config.js";
import { Checkout } from "./models/checkout.js";
import { Coupon } from "./models/coupon.js";
import { Order } from "./models/order.js";
import { Product } from "./models/product.js";
import { User } from "./models/user.js";

export const connectDB = async (uri = config.mongoUri, dbName = config.dbName) => {
  await mongoose.connect(uri, { dbName });
  // Build the unique indexes before taking orders. They stop double orders.
  await Promise.all([User, Product, Coupon, Order, Checkout].map((model) => model.init()));
};
