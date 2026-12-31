import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import morgan from "morgan";
import { config } from "./config.js";
import { webhook } from "./controllers/payment.js";
import { errorMiddleware } from "./middlewares/error.js";
import { generalLimit } from "./middlewares/limits.js";
import { orderRoutes } from "./routes/order.js";
import { paymentRoutes } from "./routes/payment.js";
import { productRoutes } from "./routes/products.js";
import { statsRoutes } from "./routes/stats.js";
import { userRoutes } from "./routes/user.js";

const LOCAL_ORIGINS = ["http://localhost:5173", "http://localhost:4173"];

export const createApp = () => {
  const app = express();

  // Render puts one proxy in front. Without this every visitor would share a
  // single address, and so a single rate limit.
  app.set("trust proxy", 1);
  // Plain strings only, so ?id[$ne]=x can never reach a database query.
  app.set("query parser", "simple");

  app.use(helmet());
  if (process.env.NODE_ENV !== "test") app.use(morgan("dev"));
  app.use(
    cors({ origin: config.frontendUrls.length ? config.frontendUrls : LOCAL_ORIGINS })
  );

  app.get("/", (_req, res) => {
    res.send("Rhapsody API. Endpoints are under /api/v1");
  });
  app.get("/health", (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ ok: ready });
  });

  // Stripe signs the exact bytes it sent, so this must come before the JSON parser.
  app.post("/api/v1/payment/webhook", express.raw({ type: "application/json" }), webhook);

  app.use(generalLimit);
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/v1/user", userRoutes);
  app.use("/api/v1/product", productRoutes);
  app.use("/api/v1/order", orderRoutes);
  app.use("/api/v1/payment", paymentRoutes);
  app.use("/api/v1/dashboard", statsRoutes);

  app.use((_req, res) => {
    res.status(404).json({ success: false, message: "There is nothing at this address" });
  });
  app.use(errorMiddleware);

  return app;
};
