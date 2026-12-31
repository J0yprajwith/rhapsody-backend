import { Router } from "express";
import {
  adminProducts,
  allCategories,
  deleteProduct,
  latestProducts,
  newProduct,
  searchProducts,
  singleProduct,
  updateProduct,
} from "../controllers/product.js";
import { adminOnly } from "../middlewares/auth.js";
import { photoUpload } from "../middlewares/upload.js";

// /api/v1/product
export const productRoutes = Router()
  .get("/latest", latestProducts)
  .get("/categories", allCategories)
  .get("/all", searchProducts)
  .get("/admin-products", adminOnly, adminProducts)
  .post("/new", adminOnly, photoUpload, newProduct)
  .get("/:id", singleProduct)
  .put("/:id", adminOnly, photoUpload, updateProduct)
  .delete("/:id", adminOnly, deleteProduct);
