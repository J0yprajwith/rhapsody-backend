import { config as loadEnv } from "dotenv";

loadEnv({ quiet: true });

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim().replace(/\/+$/, ""))
    .filter(Boolean);

export const config = {
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGO_URI ?? "",
  dbName: process.env.DB_NAME ?? "Ecommerce",
  // The first version of the README said STRIPE_SECRET_KEY while the code read
  // STRIPE_KEY, so both names work.
  stripeKey: process.env.STRIPE_KEY || process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID ?? "",
  cloudinary: {
    cloud_name: process.env.CLOUD_NAME ?? "",
    api_key: process.env.CLOUD_API_KEY ?? "",
    api_secret: process.env.CLOUD_API_SECRET ?? "",
  },
  // Comma separated, so a preview address can be allowed next to the live one.
  frontendUrls: list(process.env.FRONTEND_URL),
  productsPerPage: Number(process.env.PRODUCT_PER_PAGE) || 12,
  timezone: process.env.STORE_TIMEZONE ?? "Asia/Kolkata",
};

export const missingConfig = () =>
  Object.entries({
    MONGO_URI: config.mongoUri,
    STRIPE_KEY: config.stripeKey,
    FIREBASE_PROJECT_ID: config.firebaseProjectId,
    CLOUD_NAME: config.cloudinary.cloud_name,
    CLOUD_API_KEY: config.cloudinary.api_key,
    CLOUD_API_SECRET: config.cloudinary.api_secret,
  })
    .filter(([, value]) => !value)
    .map(([name]) => name);
