import type { Request, RequestHandler } from "express";
import { User, type UserDocument } from "../models/user.js";
import { services } from "../services/index.js";
import type { Identity } from "../services/tokens.js";
import { HttpError } from "../utils/http-error.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      identity?: Identity;
      user?: UserDocument;
    }
  }
}

const readIdentity = async (req: Request) => {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  if (scheme !== "Bearer" || !token)
    throw new HttpError(401, "Please sign in to continue");

  try {
    return await services.verifyToken(token);
  } catch {
    throw new HttpError(401, "Your session has ended. Please sign in again.");
  }
};

const loadUser = async (req: Request) => {
  req.identity = await readIdentity(req);
  const user = await User.findById(req.identity.uid);
  if (!user) throw new HttpError(401, "Please sign in to continue");
  req.user = user;
  return user;
};

/** The caller proved who they are, but may not have an account here yet. */
export const signedIn: RequestHandler = (req, _res, next) => {
  readIdentity(req).then((identity) => {
    req.identity = identity;
    next();
  }, next);
};

export const customerOnly: RequestHandler = (req, _res, next) => {
  loadUser(req).then(() => next(), next);
};

export const adminOnly: RequestHandler = (req, _res, next) => {
  loadUser(req).then((user) => {
    if (user.role !== "admin")
      return next(new HttpError(403, "Only store admins can do that"));
    next();
  }, next);
};
