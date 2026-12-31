import { handler } from "../middlewares/error.js";
import { User } from "../models/user.js";
import { statsChanged } from "../utils/cache.js";
import { HttpError } from "../utils/http-error.js";
import { profileInput } from "../utils/validate.js";

/**
 * Called after every Google sign-in. Creates the account the first time. Who
 * the caller is comes only from the verified token, never from the body.
 */
export const signIn = handler(async (req, res) => {
  const { uid, email, name, photo } = req.identity!;
  const existing = await User.findById(uid);
  if (existing)
    return res.json({ success: true, message: `Welcome back, ${existing.name}`, user: existing });

  if (!email) throw new HttpError(400, "Your Google account has no email address");

  const { gender, dob } = profileInput.parse(req.body ?? {});
  try {
    const user = await User.create({
      _id: uid,
      name: name || email.split("@")[0],
      email,
      photo,
      gender,
      dob,
    });
    statsChanged();
    return res.status(201).json({ success: true, message: `Welcome, ${user.name}`, user });
  } catch (error) {
    // Two tabs signing in at the same moment: the other one won.
    const user = await User.findById(uid);
    if (user) return res.json({ success: true, message: `Welcome, ${user.name}`, user });
    throw error;
  }
});

export const allUsers = handler(async (_req, res) => {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ success: true, users });
});

export const deleteUser = handler(async (req, res) => {
  const id = String(req.params.id);
  if (id === req.user!._id)
    throw new HttpError(409, "You cannot delete your own account from here");

  const user = await User.findByIdAndDelete(id);
  if (!user) throw new HttpError(404, "Customer not found");

  statsChanged();
  res.json({ success: true, message: `${user.name} was removed` });
});
