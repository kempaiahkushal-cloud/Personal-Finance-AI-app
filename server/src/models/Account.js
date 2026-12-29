import mongoose from "mongoose";

/**
 * A money account owned by a user (cash, bank, credit card, ...). Transactions
 * reference their account by NAME via `Transaction.accountId` (the value comes
 * straight from the dataset's payment "Mode"), so an account's current balance
 * is its opening balance plus the net of transactions carrying its name.
 */
export const ACCOUNT_TYPES = ["cash", "bank", "credit", "investment", "other"];

const accountSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ACCOUNT_TYPES, default: "bank" },
    openingBalance: { type: Number, default: 0 },
    color: { type: String, default: "#38BDF8" },
  },
  { timestamps: true }
);

// One account name per user.
accountSchema.index({ userId: 1, name: 1 }, { unique: true });

export default mongoose.model("Account", accountSchema);
