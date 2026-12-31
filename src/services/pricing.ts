import { findCoupon } from "../models/coupon.js";
import { Product } from "../models/product.js";
import { round2 } from "../utils/money.js";

export const TAX_RATE = 0.18;
export const DELIVERY_FEE = 200;
export const FREE_DELIVERY_ABOVE = 1000;

export type CartLine = { productId: string; quantity: number };

export type QuoteLine = {
  productId: string;
  name: string;
  photo: string;
  price: number;
  quantity: number;
  stock: number;
  problem?: string;
};

/**
 * Works out what a cart costs from the prices in the database. This is the only
 * place a total is calculated; the browser never gets to choose one.
 */
export const priceCart = async (cart: CartLine[], couponCode?: string) => {
  const wanted = new Map<string, number>();
  for (const { productId, quantity } of cart)
    wanted.set(productId, (wanted.get(productId) ?? 0) + quantity);

  const products = await Product.find({ _id: { $in: [...wanted.keys()] } }).lean();
  const byId = new Map(products.map((product) => [String(product._id), product]));

  const lines: QuoteLine[] = [];
  const removed: string[] = [];

  for (const [productId, quantity] of wanted) {
    const product = byId.get(productId);
    if (!product) {
      removed.push(productId);
      continue;
    }

    const stock = Math.max(product.stock, 0);
    lines.push({
      productId,
      name: product.name,
      photo: product.photo,
      price: product.price,
      quantity,
      stock,
      ...(stock === 0
        ? { problem: "Sold out" }
        : quantity > stock
          ? { problem: `Only ${stock} left` }
          : {}),
    });
  }

  const subtotal = round2(
    lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
  );
  const shippingCharges =
    subtotal === 0 || subtotal > FREE_DELIVERY_ABOVE ? 0 : DELIVERY_FEE;
  const tax = Math.round(subtotal * TAX_RATE);

  const { discount, coupon, couponProblem } = await readCoupon(couponCode, subtotal);

  return {
    lines,
    removed,
    subtotal,
    tax,
    shippingCharges,
    discount,
    total: round2(subtotal + tax + shippingCharges - discount),
    freeDeliveryAbove: FREE_DELIVERY_ABOVE,
    coupon,
    couponProblem,
  };
};

const readCoupon = async (
  code: string | undefined,
  subtotal: number
): Promise<{ discount: number; coupon?: string; couponProblem?: string }> => {
  if (!code) return { discount: 0 };

  const coupon = await findCoupon(code);
  if (!coupon || coupon.used >= coupon.maxUses)
    return { discount: 0, couponProblem: "This coupon is not valid" };

  if (subtotal < coupon.minOrder)
    return {
      discount: 0,
      couponProblem: `Add items worth ₹${round2(coupon.minOrder - subtotal)} more to use this coupon`,
    };

  if (coupon.amount >= subtotal)
    return {
      discount: 0,
      couponProblem: `This coupon needs a cart above ₹${coupon.amount}`,
    };

  return { discount: coupon.amount, coupon: coupon.code };
};
