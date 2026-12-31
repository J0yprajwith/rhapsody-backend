import multer from "multer";
import { HttpError } from "../utils/http-error.js";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, done) => {
    if (PHOTO_TYPES.includes(file.mimetype)) return done(null, true);
    done(new HttpError(400, "Please upload a JPG, PNG, WebP or AVIF photo"));
  },
}).single("photo");
