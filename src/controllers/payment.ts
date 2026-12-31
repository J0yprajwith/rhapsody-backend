import { config } from "../config.js";
import { handler } from "../middlewares/error.js";
import { Checkout } from "../models/checkout.js";
import { Coupon } from "../models/coupon.js";
import { services } from "../services/index.js";
import { placeOrder } from "../services/orders.js";
import { priceCart } from "../services/pricing.js";
import { HttpError } from "../utils/http-error.js";
import { toPaise } from "../utils/money.js";
import {
  cartInput,
  checkoutInput,
  newCouponInput,
  readId,
  updateCouponInput,
} from "../utils/validate.js";

/** What this cart costs right now. Open to guests, changes nothing. */
export const quote = handler(async (req, res) => {
  const { items, coupon } = cartInput.parse(req.body ?? {});
  res.json({ success: true, quote: await priceCart(items, coupon) });
});

export const startPayment = handler(async (req, res) => {
  const { items, coupon, shippingInfo } = checkoutInput.parse(req.body ?? {});
  const cart = await priceCart(items, coupon);

  const problem = cart.lines.find((line) => line.problem);
  if (problem) throw new HttpError(409, `${problem.name}: ${problem.problem}`);
  if (cart.removed.length > 0)
    throw new HttpError(409, "Something in your cart is no longer sold. Please check your cart.");
  if (cart.couponProblem) throw new HttpError(409, cart.couponProblem);

  const payment = await services.createPayment({
    amount: toPaise(cart.total),
    userId: req.user!._id,
    name: req.user!.name,
    deliverTo: shippingInfo,
  });

  await Checkout.create({
    paymentIntentId: payment.id,
    user: req.user!._id,
    shippingInfo,
    orderItems: cart.lines.map(({ productId, name, photo, price, quantity }) => ({
      productId,
      name,
      photo,
      price,
      quantity,
    })),
    subtotal: cart.subtotal,
    tax: cart.tax,
    shippingCharges: cart.shippingCharges,
    discount: cart.discount,
    total: cart.total,
    coupon: cart.coupon,
  });

  res.status(201).json({ success: true, clientSecret: payment.clientSecret, quote: cart });
});

/**
 * Stripe calls this when a payment succeeds, so the order is still made if the
 * shopper closes the tab the moment they have paid.
 */
export const webhook = handler(async (req, res) => {
  if (!config.stripeWebhookSecret) throw new HttpError(404, "Webhook is not set up");

  let paymentId: string | null;
  try {
    paymentId = await services.readWebhook(
      req.body as Buffer,
      String(req.headers["stripe-signature"] ?? "")
    );
  } catch {
    throw new HttpError(400, "Bad signature");
  }

  if (paymentId) {
    try {
      await placeOrder(paymentId);
    } catch (error) {
      // 404: a payment from elsewhere on this Stripe account. 409: already
      // refunded. Neither gets better if Stripe sends it again.
      if (!(error instanceof HttpError && [404, 409].includes(error.statusCode))) throw error;
    }
  }
  res.json({ received: true });
});

export const newCoupon = handler(async (req, res) => {
  const coupon = await Coupon.create(newCouponInput.parse(req.body ?? {}));
  res.status(201).json({ success: true, message: `Coupon ${coupon.code} was created` });
});

export const allCoupons = handler(async (_req, res) => {
  const coupons = await Coupon.find().sort({ _id: -1 });
  res.json({ success: true, coupons });
});

const findById = async (id: unknown) => {
  const coupon = await Coupon.findById(readId(id, "Coupon"));
  if (!coupon) throw new HttpError(404, "Coupon not found");
  return coupon;
};

export const singleCoupon = handler(async (req, res) => {
  res.json({ success: true, coupon: await findById(req.params.id) });
});

export const updateCoupon = handler(async (req, res) => {
  const coupon = await findById(req.params.id);
  coupon.set(updateCouponInput.parse(req.body ?? {}));
  await coupon.save();
  res.json({ success: true, message: `Coupon ${coupon.code} was updated` });
});

export const deleteCoupon = handler(async (req, res) => {
  const coupon = await findById(req.params.id);
  await coupon.deleteOne();
  res.json({ success: true, message: `Coupon ${coupon.code} was deleted` });
});
