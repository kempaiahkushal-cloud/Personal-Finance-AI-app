import mongoose from "mongoose";

/**
 * A monthly spending limit a user sets per category. Used by the Budgets page
 * for "spent vs. limit" progress + overspend warnings. `category` is a free
 * string (defaults + custom categories), matching the Transaction model.
 */
const budgetSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    category: { type: String, required: true, trim: true },
    monthlyLimit: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

// One budget per (user, category).
budgetSchema.index({ userId: 1, category: 1 }, { unique: true });

export default mongoose.model("Budget", budgetSchema);
