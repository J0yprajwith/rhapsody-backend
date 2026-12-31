import { Router } from "express";
import { allUsers, deleteUser, signIn } from "../controllers/user.js";
import { adminOnly, signedIn } from "../middlewares/auth.js";

// /api/v1/user
export const userRoutes = Router()
  .post("/new", signedIn, signIn)
  .get("/all", adminOnly, allUsers)
  .delete("/:id", adminOnly, deleteUser);
