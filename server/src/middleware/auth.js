import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "dev-finance-jwt-secret-change-me";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

/** Sign a JWT carrying the user's id (the canonical owner key everywhere). */
export function signToken(user) {
  return jwt.sign({ sub: String(user._id), email: user.email }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

/**
 * Express middleware: require a valid Bearer token. On success sets
 * `req.userId` (string user _id) and `req.userEmail`, which every scoped
 * controller reads instead of trusting a client-supplied userId.
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.sub;
    req.userEmail = payload.email;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
