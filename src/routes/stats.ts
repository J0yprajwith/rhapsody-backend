import { Router } from "express";
import { barCharts, dashboard, lineCharts, pieCharts } from "../controllers/stats.js";
import { adminOnly } from "../middlewares/auth.js";

// /api/v1/dashboard
export const statsRoutes = Router()
  .use(adminOnly)
  .get("/stats", dashboard)
  .get("/pie", pieCharts)
  .get("/bar", barCharts)
  .get("/line", lineCharts);
