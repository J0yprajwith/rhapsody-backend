import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Please enter a name"], trim: true },
    description: { type: String, trim: true, default: "" },
    photo: { type: String, required: [true, "Please add a photo"] },
    // Cloudinary's id, so the picture can be removed with the product.
    photoId: { type: String, select: false },
    price: { type: Number, required: [true, "Please enter a price"], min: 1 },
    // Printed price, shown struck through when it is higher than the price.
    mrp: { type: Number, min: 0 },
    // Pack size, such as "500 g".
    unit: { type: String, trim: true, default: "" },
    stock: { type: Number, required: [true, "Please enter the stock"], min: 0 },
    category: {
      type: String,
      required: [true, "Please enter a category"],
      trim: true,
      lowercase: true,
      index: true,
    },
  },
  { timestamps: true }
);

schema.index({ createdAt: -1 });

export const Product = mongoose.model("Product", schema);
