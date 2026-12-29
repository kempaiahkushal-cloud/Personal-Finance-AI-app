import mongoose from "mongoose";

/**
 * A savings goal owned by a user: a target amount, optional deadline, and the
 * amount saved so far. `monthlyContribution` is the user's planned monthly
 * saving toward it — the what-if simulator on the Goals page uses it to show
 * how trimming spending (e.g. cancelling a subscription) moves the finish date.
 */
const goalSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    targetAmount: { type: Number, required: true, min: 0 },
    currentAmount: { type: Number, default: 0, min: 0 },
    deadline: { type: Date, default: null },
    monthlyContribution: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Goal", goalSchema);
