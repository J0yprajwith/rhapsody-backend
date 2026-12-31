import mongoose from "mongoose";
import { connectDB } from "../db.js";
import { User } from "../models/user.js";

// npm run make-admin -- you@example.com
const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- you@example.com");
  process.exit(1);
}

await connectDB();
const user = await User.findOneAndUpdate({ email }, { role: "admin" });
console.log(
  user
    ? `${user.name} is now an admin. Reload the store to see the admin panel.`
    : `Nobody with ${email} has signed in yet. Sign in to the store once, then run this again.`
);
await mongoose.disconnect();
