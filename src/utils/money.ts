export const round2 = (amount: number) => Math.round(amount * 100) / 100;

/** Stripe counts in paise. */
export const toPaise = (rupees: number) => Math.round(rupees * 100);
