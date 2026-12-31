import { rateLimit } from "express-rate-limit";

const limiter = (limit: number, minutes: number) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests. Please wait a minute and try again.",
    },
  });

export const generalLimit = limiter(300, 1);

/** Tighter, because these check coupon codes or start payments. */
export const checkoutLimit = limiter(60, 1);
