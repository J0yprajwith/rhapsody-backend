import { Router } from "express";
import {
  allCoupons,
  deleteCoupon,
  newCoupon,
  quote,
  singleCoupon,
  startPayment,
  updateCoupon,
} from "../controllers/payment.js";
import { adminOnly, customerOnly } from "../middlewares/auth.js";
import { checkoutLimit } from "../middlewares/limits.js";

// /api/v1/payment (the Stripe webhook is mounted in create-app.ts)
export const paymentRoutes = Router()
  .post("/quote", checkoutLimit, quote)
  .post("/create", checkoutLimit, customerOnly, startPayment)
  .get("/coupon/all", adminOnly, allCoupons)
  .post("/coupon/new", adminOnly, newCoupon)
  .get("/coupon/:id", adminOnly, singleCoupon)
  .put("/coupon/:id", adminOnly, updateCoupon)
  .delete("/coupon/:id", adminOnly, deleteCoupon);
