import { v2 as cloudinary } from "cloudinary";
import { config } from "../config.js";

cloudinary.config(config.cloudinary);

export type StoredImage = { url: string; id: string };

export const uploadImage = (buffer: Buffer): Promise<StoredImage> =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        { resource_type: "image", folder: "rhapsody/products" },
        (error, result) => {
          if (error || !result)
            return reject(error ?? new Error("Cloudinary returned no result"));
          resolve({ url: result.secure_url, id: result.public_id });
        }
      )
      .end(buffer);
  });

export const deleteImage = async (id: string) => {
  await cloudinary.uploader.destroy(id);
};
