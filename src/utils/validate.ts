import mongoose from "mongoose";
import { z } from "zod";
import { HttpError } from "./http-error.js";

const text = (label: string, max: number) =>
  z
    .string({ error: `Please enter ${label}` })
    .trim()
    .min(1, `Please enter ${label}`)
    .max(max, `${label[0].toUpperCase()}${label.slice(1)} is too long`);

const money = (label: string) =>
  z.coerce
    .number({ error: `Please enter ${label}` })
    .min(1, `${label[0].toUpperCase()}${label.slice(1)} must be at least ₹1`)
    .max(10_000_000, `${label[0].toUpperCase()}${label.slice(1)} is too high`);

const objectId = z
  .string()
  .refine((value) => mongoose.isObjectIdOrHexString(value), "That id is not valid");

/** Reads an id from the address. A malformed one is simply not found. */
export const readId = (value: unknown, what: string) => {
  const parsed = objectId.safeParse(value);
  if (!parsed.success) throw new HttpError(404, `${what} not found`);
  return parsed.data;
};

export const profileInput = z.object({
  gender: z.enum(["male", "female", "other"]).optional(),
  dob: z.coerce
    .date()
    .min(new Date("1900-01-01"), "Please check the date of birth")
    .refine((date) => date < new Date(), "Please check the date of birth")
    .optional(),
});

const productFields = {
  name: text("a name", 120),
  category: text("a category", 40).transform((value) => value.toLowerCase()),
  price: money("the price"),
  stock: z.coerce
    .number({ error: "Please enter the stock" })
    .int("Stock must be a whole number")
    .min(0, "Stock cannot be below zero")
    .max(1_000_000, "Stock is too high"),
  description: z.string().trim().max(2000, "The description is too long").optional(),
  unit: z.string().trim().max(30, "The pack size is too long").optional(),
  // An empty box in the form arrives as "", which means "no printed price".
  mrp: z.preprocess(
    (value) => (value === "" ? 0 : value),
    z.coerce.number().min(0).max(10_000_000).optional()
  ),
};

export const newProductInput = z.object(productFields);
export const updateProductInput = z.object(productFields).partial();

export const searchInput = z.object({
  search: z.string().trim().max(80).default(""),
  category: z.string().trim().max(40).default(""),
  price: z.coerce.number().min(0).optional().catch(undefined),
  sort: z.enum(["", "asc", "dsc", "newest"]).default("").catch(""),
  inStock: z.enum(["true", "false"]).default("false").catch("false"),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
});

export const cartInput = z.object({
  items: z
    .array(
      z.object({
        productId: objectId,
        quantity: z.coerce.number().int().min(1).max(999),
      })
    )
    .max(100, "That is too many items for one order"),
  coupon: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((value) => value || undefined),
});

export const checkoutInput = cartInput.extend({
  items: cartInput.shape.items.min(1, "Your cart is empty"),
  shippingInfo: z.object({
    address: text("your address", 300),
    city: text("your city", 80),
    state: text("your state", 80),
    country: z.literal("india", { error: "We only deliver in India for now" }),
    pinCode: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, "Please enter a 6-digit PIN code"),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, "Please enter a 10-digit mobile number"),
  }),
});

export const confirmInput = z.object({
  paymentIntentId: z.string().regex(/^pi_\w+$/, "We could not find that payment"),
});

const couponFields = {
  code: text("the coupon code", 40)
    .regex(/^\S+$/, "Coupon codes cannot contain spaces")
    .transform((value) => value.toUpperCase()),
  amount: money("the discount"),
  minOrder: z.coerce.number().min(0).max(10_000_000).default(0),
  maxUses: z.coerce.number().int().min(1).max(1_000_000).default(1),
};

export const newCouponInput = z.object(couponFields);
export const updateCouponInput = z.object({
  code: couponFields.code.optional(),
  amount: couponFields.amount.optional(),
  minOrder: z.coerce.number().min(0).max(10_000_000).optional(),
  maxUses: z.coerce.number().int().min(1).max(1_000_000).optional(),
});
