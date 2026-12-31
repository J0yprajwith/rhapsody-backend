import mongoose from "mongoose";
import { connectDB } from "../db.js";
import { Coupon } from "../models/coupon.js";
import { Product } from "../models/product.js";
import { sampleCoupon, sampleProducts } from "./seed-data.js";

// npm run seed            fills an empty store
// npm run seed -- --add   adds the samples next to products you already have
await connectDB();

const existing = await Product.countDocuments();
if (existing > 0 && !process.argv.includes("--add")) {
  console.log(
    `The store already has ${existing} products, so nothing was changed. ` +
      "To add the samples anyway, run: npm run seed -- --add"
  );
} else {
  // Skips samples that are already there, so running it twice is harmless.
  const names = new Set(await Product.distinct("name"));
  const added = await Product.create(sampleProducts.filter(({ name }) => !names.has(name)));
  await Coupon.updateOne(
    { code: sampleCoupon.code },
    { $setOnInsert: sampleCoupon },
    { upsert: true }
  );
  console.log(`Added ${added.length} products and the coupon ${sampleCoupon.code}.`);
}

await mongoose.disconnect();
