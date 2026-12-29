import mongoose from "mongoose";

/**
 * A spending/income category owned by a user. Seeded with the default set on
 * signup; users can add custom ones. `type` lets the UI separate income vs
 * expense categories. Colors drive the charts.
 */
const categorySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ["income", "expense"], default: "expense" },
    color: { type: String, default: "#94A3B8" },
    // Defaults can't be deleted (only hidden), custom ones can.
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// One category name per user.
categorySchema.index({ userId: 1, name: 1 }, { unique: true });

export default mongoose.model("Category", categorySchema);
