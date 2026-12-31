import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, "Please enter the coupon code"],
      unique: true,
      trim: true,
    },
    amount: { type: Number, required: [true, "Please enter the discount"], min: 1 },
    minOrder: { type: Number, default: 0, min: 0 },
    // Coupons were single use before this field existed, so one is the default.
    maxUses: { type: Number, default: 1, min: 1 },
    used: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export const Coupon = mongoose.model("Coupon", schema);

/** Codes match whatever case they are typed in, including older ones. */
export const findCoupon = (code: string) =>
  Coupon.findOne({ code }).collation({ locale: "en", strength: 2 });
