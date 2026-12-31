import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import mongoose from "mongoose";
import request from "supertest";
import { vi } from "vitest";
import { createApp } from "../src/create-app.js";
import { connectDB } from "../src/db.js";
import { Product } from "../src/models/product.js";
import { User } from "../src/models/user.js";
import { services } from "../src/services/index.js";
import { createTokenVerifier } from "../src/services/tokens.js";
import { clearCache } from "../src/utils/cache.js";

const PROJECT = "rhapsody-test";
const { privateKey, publicKey } = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "RS256" };

export const tokenFor = (uid: string, project = PROJECT, expires = "1h") =>
  new SignJWT({ email: `${uid}@example.com`, name: uid, picture: "" })
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .setSubject(uid)
    .setIssuer(`https://securetoken.google.com/${project}`)
    .setAudience(project)
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(privateKey);

/** Stands in for Stripe. `pay` is what the card form does in the browser. */
export const stripe = {
  payments: new Map<string, { amount: number; paid: boolean }>(),
  refunds: [] as string[],
  pay(id: string, amount?: number) {
    const payment = this.payments.get(id)!;
    payment.paid = true;
    if (amount !== undefined) payment.amount = amount;
  },
};

export const app = createApp();

export const start = async () => {
  await connectDB(process.env.TEST_MONGO_URI, "rhapsody_test");

  Object.assign(services, {
    verifyToken: createTokenVerifier(PROJECT, createLocalJWKSet({ keys: [jwk] })),
    createPayment: async ({ amount }: { amount: number }) => {
      const id = `pi_${Math.random().toString(36).slice(2)}`;
      stripe.payments.set(id, { amount, paid: false });
      return { id, clientSecret: `${id}_secret_x` };
    },
    getPayment: async (id: string) => {
      const payment = stripe.payments.get(id);
      return {
        id,
        succeeded: payment?.paid ?? false,
        amountReceived: payment?.paid ? payment.amount : 0,
      };
    },
    refundPayment: async (id: string) => {
      if (!stripe.refunds.includes(id)) stripe.refunds.push(id);
    },
    uploadImage: vi.fn(async () => ({ url: "https://img.test/new.jpg", id: "img_new" })),
    deleteImage: vi.fn(async () => {}),
  });
};

export const reset = async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  clearCache();
  stripe.payments.clear();
  stripe.refunds.length = 0;
};

export const stop = async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};

export const makeUser = async (uid: string, role: "user" | "admin" = "user") => {
  await User.create({ _id: uid, name: uid, email: `${uid}@example.com`, role });
  return `Bearer ${await tokenFor(uid)}`;
};

export const makeProduct = (fields: Record<string, unknown> = {}) =>
  Product.create({
    name: "Forest Honey",
    photo: "/products/honey.svg",
    price: 300,
    stock: 10,
    category: "pantry",
    ...fields,
  });

export const shippingInfo = {
  address: "12 Lake Road",
  city: "Hyderabad",
  state: "Telangana",
  country: "india",
  pinCode: "500001",
  phone: "9876543210",
};

export const startCheckout = (
  auth: string,
  items: { productId: unknown; quantity: number }[],
  extra: Record<string, unknown> = {}
) =>
  request(app)
    .post("/api/v1/payment/create")
    .set("Authorization", auth)
    .send({
      items: items.map((item) => ({ ...item, productId: String(item.productId) })),
      shippingInfo,
      ...extra,
    });

export const paymentIdOf = (response: request.Response) =>
  String(response.body.clientSecret).split("_secret")[0];

export const confirm = (auth: string, paymentIntentId: string) =>
  request(app)
    .post("/api/v1/order/new")
    .set("Authorization", auth)
    .send({ paymentIntentId });

export { request };
