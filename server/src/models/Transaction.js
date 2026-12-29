import mongoose from "mongoose";

/**
 * Default categories seeded for every user. Users may add custom categories on
 * top of these (see models/Category.js), so `category` is a free string rather
 * than a hard enum now — the ML feature layer maps arbitrary categories onto
 * its canonical set.
 */
export const DEFAULT_CATEGORIES = [
  "income",
  "rent",
  "groceries",
  "dining",
  "utilities",
  "subscriptions",
  "transport",
  "health",
  "shopping",
  "other",
];

// Kept for backwards-compatible imports (Budget model, older code).
export const CATEGORIES = DEFAULT_CATEGORIES;

/**
 * A single financial transaction, owned by a User. Amounts are always stored
 * *positive*; `type` ("income" | "expense") carries the direction.
 */
const transactionSchema = new mongoose.Schema(
  {
    // Owner — references User._id (as a string for easy filtering/seeding).
    userId: { type: String, required: true, index: true },
    date: { type: Date, required: true, index: true },
    category: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    type: { type: String, enum: ["income", "expense"], required: true },
    description: { type: String, default: "" },
    // Optional account this transaction belongs to (multi-account support).
    accountId: { type: String, default: null, index: true },
    // Recurring support: if this row is a template, `recurring` describes the
    // cadence; generated instances point back via `recurringSourceId`.
    recurring: {
      isRecurring: { type: Boolean, default: false },
      frequency: { type: String, enum: ["weekly", "monthly", "yearly"], default: "monthly" },
      nextDate: { type: Date, default: null },
    },
    recurringSourceId: { type: String, default: null },
    // Set by anomaly detection.
    isAnomaly: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model("Transaction", transactionSchema);
