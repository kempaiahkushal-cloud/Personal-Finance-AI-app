import mongoose from "mongoose";

/**
 * A forecast + explanation produced by the ML service and stored for a user.
 * Populated in Phase 3 (Node -> FastAPI -> Mongo). Kept flexible via `Mixed`
 * fields because the ML payload (feature importances, per-category forecast)
 * evolves across phases.
 */
const insightSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    // "forecast" | "anomaly" | "whatif" -- lets the dashboard group insights.
    kind: { type: String, default: "forecast" },
    horizonDays: { type: Number, default: 30 },

    // Core numeric prediction (e.g. predicted next-30-day total spend / balance).
    prediction: { type: Number },
    // Optional richer breakdown, e.g. { groceries: 460, dining: 380, ... }.
    breakdown: { type: mongoose.Schema.Types.Mixed },

    // Plain-language, SHAP-derived explanation shown to the user.
    explanation: { type: String },
    // Raw feature importances behind the explanation (for the XAI panel).
    featureImportances: { type: mongoose.Schema.Types.Mixed },

    // Which model produced this (e.g. "federated-global-v1") -- for the demo.
    modelVersion: { type: String, default: "federated-global-v1" },
  },
  { timestamps: true }
);

export default mongoose.model("Insight", insightSchema);
