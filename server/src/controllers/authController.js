import User from "../models/User.js";
import { seedDefaultCategories } from "./categoryController.js";
import { signToken } from "../middleware/auth.js";

/** POST /api/auth/signup  body: { name, email, password } */
export async function signup(req, res, next) {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: "name, email and password are required" });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    const existing = await User.findOne({ email: String(email).toLowerCase() });
    if (existing) return res.status(409).json({ error: "Email already registered" });

    const user = new User({ name, email });
    await user.setPassword(password);
    await user.save();

    // Give the new account the default category set to start from.
    await seedDefaultCategories(String(user._id));

    const token = signToken(user);
    res.status(201).json({ token, user: user.toJSON() });
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/login  body: { email, password } */
export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }
    const user = await User.findOne({ email: String(email).toLowerCase() });
    if (!user || !(await user.verifyPassword(password))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const token = signToken(user);
    res.json({ token, user: user.toJSON() });
  } catch (err) {
    next(err);
  }
}

/** GET /api/auth/me  (requires auth) — the current user's profile. */
export async function me(req, res, next) {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user.toJSON());
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/auth/me  (requires auth) — update profile (name, currency). */
export async function updateMe(req, res, next) {
  try {
    const { name, currency } = req.body;
    const update = {};
    if (name !== undefined) update.name = name;
    if (currency !== undefined) update.currency = currency;
    const user = await User.findByIdAndUpdate(req.userId, update, {
      new: true,
      runValidators: true,
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user.toJSON());
  } catch (err) {
    next(err);
  }
}
