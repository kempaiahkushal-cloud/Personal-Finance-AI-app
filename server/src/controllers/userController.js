import User from "../models/User.js";

export async function listUsers(req, res, next) {
  try {
    const users = await User.find().sort("externalId");
    res.json({ count: users.length, data: users });
  } catch (err) {
    next(err);
  }
}

export async function getUser(req, res, next) {
  try {
    // Accept either Mongo _id or the externalId (user_1).
    const { id } = req.params;
    const user =
      (await User.findOne({ externalId: id })) ||
      (await User.findById(id).catch(() => null));
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (err) {
    next(err);
  }
}

export async function createUser(req, res, next) {
  try {
    const user = await User.create(req.body);
    res.status(201).json(user);
  } catch (err) {
    next(err);
  }
}
