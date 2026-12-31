import mongoose, { type HydratedDocument, type InferSchemaType } from "mongoose";

const schema = new mongoose.Schema(
  {
    // The Firebase user id.
    _id: { type: String, required: true },
    name: { type: String, required: [true, "Please enter your name"], trim: true },
    email: {
      type: String,
      required: [true, "Please enter your email"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    photo: { type: String, default: "" },
    role: { type: String, enum: ["admin", "user"], default: "user", required: true },
    // Both optional: shoppers should not have to share these to buy something.
    gender: { type: String, enum: ["male", "female", "other"] },
    dob: Date,
  },
  { timestamps: true }
);

export type UserDocument = HydratedDocument<InferSchemaType<typeof schema>>;
export const User = mongoose.model("User", schema);
