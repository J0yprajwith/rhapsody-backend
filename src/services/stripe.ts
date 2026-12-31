import Stripe from "stripe";
import { config } from "../config.js";

export type PaymentState = {
  id: string;
  succeeded: boolean;
  amountReceived: number;
};

let client: Stripe | undefined;
const stripe = () => (client ??= new Stripe(config.stripeKey));

export type DeliverTo = {
  address: string;
  city: string;
  state: string;
  pinCode: string;
  phone: string;
};

export const createPayment = async (input: {
  amount: number;
  userId: string;
  name: string;
  deliverTo: DeliverTo;
}) => {
  const { address, city, state, pinCode, phone } = input.deliverTo;
  const intent = await stripe().paymentIntents.create({
    amount: input.amount,
    currency: "inr",
    automatic_payment_methods: { enabled: true },
    // Stripe accounts in India need these to accept cards from abroad.
    description: "Rhapsody order",
    shipping: {
      name: input.name,
      phone,
      address: { line1: address, city, state, postal_code: pinCode, country: "IN" },
    },
    metadata: { userId: input.userId },
  });
  return { id: intent.id, clientSecret: intent.client_secret ?? "" };
};

export const getPayment = async (id: string): Promise<PaymentState> => {
  const intent = await stripe().paymentIntents.retrieve(id, { expand: ["latest_charge"] });
  const charge = intent.latest_charge;
  // Stripe still calls a payment "succeeded" after the money has gone back, and
  // that must never turn into an order.
  const refunded = typeof charge === "object" && charge !== null && charge.amount_refunded > 0;
  return {
    id: intent.id,
    succeeded: intent.status === "succeeded" && !refunded,
    amountReceived: intent.amount_received,
  };
};

/** Safe to call twice: Stripe returns the first refund for the same key. */
export const refundPayment = async (id: string) => {
  await stripe().refunds.create(
    { payment_intent: id },
    { idempotencyKey: `refund-${id}` }
  );
};

/** Returns the id of a payment that succeeded, or null for any other event. */
export const readWebhook = async (body: Buffer, signature: string) => {
  const event = await stripe().webhooks.constructEventAsync(
    body,
    signature,
    config.stripeWebhookSecret
  );
  return event.type === "payment_intent.succeeded" ? event.data.object.id : null;
};
