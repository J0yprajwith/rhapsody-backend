import { config } from "../config.js";
import { handler } from "../middlewares/error.js";
import { Product } from "../models/product.js";
import { services } from "../services/index.js";
import { cached, productsChanged } from "../utils/cache.js";
import { HttpError } from "../utils/http-error.js";
import {
  newProductInput,
  readId,
  searchInput,
  updateProductInput,
} from "../utils/validate.js";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const latestProducts = handler(async (_req, res) => {
  const products = await cached("products:latest", () =>
    Product.find().sort({ createdAt: -1, _id: -1 }).limit(12).lean()
  );
  res.json({ success: true, products });
});

export const allCategories = handler(async (_req, res) => {
  const categories = await cached("products:categories", () =>
    Product.aggregate<{ name: string; count: number; photos: string[] }>([
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$category", count: { $sum: 1 }, photos: { $push: "$photo" } } },
      { $project: { _id: 0, name: "$_id", count: 1, photos: { $slice: ["$photos", 5] } } },
      { $sort: { name: 1 } },
    ])
  );
  res.json({ success: true, categories });
});

export const searchProducts = handler(async (req, res) => {
  const { search, category, price, sort, inStock, page } = searchInput.parse(req.query);

  const filter = {
    ...(search && { name: { $regex: escapeRegex(search), $options: "i" } }),
    ...(category && { category }),
    ...(price !== undefined && { price: { $lte: price } }),
    ...(inStock === "true" && { stock: { $gt: 0 } }),
  };
  const order: Record<string, 1 | -1> =
    sort === "asc"
      ? { price: 1, _id: 1 }
      : sort === "dsc"
        ? { price: -1, _id: 1 }
        : { createdAt: -1, _id: -1 };

  const limit = config.productsPerPage;
  const [products, total] = await Promise.all([
    Product.find(filter).sort(order).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);

  res.json({ success: true, products, total, totalPage: Math.ceil(total / limit) });
});

export const adminProducts = handler(async (_req, res) => {
  const products = await Product.find().sort({ createdAt: -1, _id: -1 }).lean();
  res.json({ success: true, products });
});

export const singleProduct = handler(async (req, res) => {
  const id = readId(req.params.id, "Product");
  const product = await cached(`products:${id}`, () => Product.findById(id).lean());
  if (!product) throw new HttpError(404, "Product not found");
  res.json({ success: true, product });
});

export const newProduct = handler(async (req, res) => {
  const input = newProductInput.parse(req.body ?? {});
  if (!req.file) throw new HttpError(400, "Please add a photo");

  const photo = await services.uploadImage(req.file.buffer);
  const product = await Product.create({ ...input, photo: photo.url, photoId: photo.id });

  productsChanged();
  res.status(201).json({ success: true, message: `${product.name} was added`, product });
});

export const updateProduct = handler(async (req, res) => {
  const id = readId(req.params.id, "Product");
  const input = updateProductInput.parse(req.body ?? {});
  const product = await Product.findById(id).select("+photoId");
  if (!product) throw new HttpError(404, "Product not found");

  const oldPhoto = product.photoId;
  product.set(input);
  if (req.file) {
    const photo = await services.uploadImage(req.file.buffer);
    product.set({ photo: photo.url, photoId: photo.id });
  }
  await product.save();
  if (req.file && oldPhoto) await removePhoto(oldPhoto);

  productsChanged();
  res.json({ success: true, message: `${product.name} was updated` });
});

export const deleteProduct = handler(async (req, res) => {
  const id = readId(req.params.id, "Product");
  const product = await Product.findByIdAndDelete(id).select("+photoId");
  if (!product) throw new HttpError(404, "Product not found");
  if (product.photoId) await removePhoto(product.photoId);

  productsChanged();
  res.json({ success: true, message: `${product.name} was deleted` });
});

/** A leftover picture is not worth failing the request for. */
const removePhoto = (id: string) =>
  services.deleteImage(id).catch((error) => console.error("Photo not removed", id, error));
