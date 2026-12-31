import { Router } from "express";
import {
  allOrders,
  cancel,
  deleteOrder,
  myOrders,
  newOrder,
  processOrder,
  singleOrder,
} from "../controllers/order.js";
import { adminOnly, customerOnly } from "../middlewares/auth.js";

// /api/v1/order
export const orderRoutes = Router()
  .post("/new", customerOnly, newOrder)
  .get("/my", customerOnly, myOrders)
  .get("/all", adminOnly, allOrders)
  .get("/:id", customerOnly, singleOrder)
  .post("/:id/cancel", customerOnly, cancel)
  .put("/:id", adminOnly, processOrder)
  .delete("/:id", adminOnly, deleteOrder);
