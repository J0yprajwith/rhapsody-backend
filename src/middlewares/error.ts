import type { ErrorRequestHandler, Request, RequestHandler, Response } from "express";
import multer from "multer";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { HttpError } from "../utils/http-error.js";

/** Lets async handlers throw instead of calling next(error) by hand. */
export const handler =
  (run: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    run(req, res).catch(next);
  };

const describe = (error: unknown): { status: number; message: string; details?: unknown } => {
  if (error instanceof HttpError)
    return { status: error.statusCode, message: error.message, details: error.details };

  if (error instanceof ZodError)
    return { status: 400, message: error.issues[0]?.message ?? "Please check the form" };

  if (error instanceof mongoose.Error.ValidationError)
    return {
      status: 400,
      message: Object.values(error.errors)[0]?.message ?? "Please check the form",
    };

  if (error instanceof mongoose.Error.CastError)
    return { status: 400, message: "That id is not valid" };

  if (error instanceof multer.MulterError)
    return {
      status: 400,
      message:
        error.code === "LIMIT_FILE_SIZE"
          ? "Photos can be up to 5 MB"
          : "That photo could not be uploaded",
    };

  const code = (error as { code?: unknown })?.code;
  if (code === 11000) return { status: 409, message: "That already exists" };

  const type = (error as { type?: unknown })?.type;
  if (type === "entity.parse.failed" || type === "entity.too.large")
    return { status: 400, message: "The request could not be read" };

  return { status: 500, message: "Something went wrong on our side. Please try again." };
};

// Express recognises an error handler by its four arguments.
export const errorMiddleware: ErrorRequestHandler = (error, _req, res, _next) => {
  const { status, message, details } = describe(error);
  if (status >= 500) console.error(error);
  res.status(status).json({ success: false, message, ...(details ? { details } : {}) });
};
