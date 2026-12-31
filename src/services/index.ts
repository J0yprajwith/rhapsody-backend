import { deleteImage, uploadImage } from "../utils/cloudinary.js";
import {
  createPayment,
  getPayment,
  readWebhook,
  refundPayment,
} from "./stripe.js";
import { verifyFirebaseToken } from "./tokens.js";

/**
 * Everything the API needs from outside. Kept in one object so the tests can
 * swap Google, Stripe and Cloudinary for local stand-ins.
 */
export const services = {
  verifyToken: verifyFirebaseToken,
  createPayment,
  getPayment,
  refundPayment,
  readWebhook,
  uploadImage,
  deleteImage,
};

export type Services = typeof services;
