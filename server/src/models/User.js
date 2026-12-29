import mongoose from "mongoose";
import bcrypt from "bcryptjs";

/**
 * A real application user (JWT auth). Every other document (Transaction,
 * Budget, Goal, Account, Insight) is scoped to `_id` via a `userId` field.
 *
 * Historical note: earlier phases modelled `User` as a *simulated* federated
 * client (externalId/clientId). Federated learning now trains on a separate
 * public dataset (data/kaggle -> data/clients partitions), so those fields are
 * gone; the FL layer no longer depends on app users at all.
 */
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true },
    // Optional per-user preferences (currency, etc.) for the Settings page.
    currency: { type: String, default: "USD" },
  },
  { timestamps: true }
);

// --- password helpers -------------------------------------------------------
userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 10);
};

userSchema.methods.verifyPassword = function verifyPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

// Never leak the hash when serialising to JSON.
userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    return ret;
  },
});

export default mongoose.model("User", userSchema);
