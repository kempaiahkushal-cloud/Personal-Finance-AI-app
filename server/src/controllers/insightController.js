import axios from "axios";
import Transaction from "../models/Transaction.js";
import Insight from "../models/Insight.js";
import User from "../models/User.js";

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

/**
 * POST /api/insights/forecast   body: { userId, horizonDays? }
 *
 * The full Phase-3 flow, in one place:
 *   1. Load the user's transactions from Mongo (Node owns the data).
 *   2. POST them to the FastAPI ML service /predict (Python owns the model).
 *   3. Persist the returned forecast + SHAP explanation as an Insight (Mongo).
 *   4. Return the stored insight to the caller.
 *
 * Note the privacy shape: the ML service is stateless w.r.t. user data -- it
 * receives transactions for inference and keeps nothing. Only the derived
 * insight is stored, back on our side.
 */
export async function generateForecast(req, res, next) {
  try {
    const userId = req.userId; // from auth token
    const { horizonDays = 30 } = req.body;

    // 1) Load this user's transactions.
    const txns = await Transaction.find({ userId }).sort("date").lean();
    if (!txns.length) {
      return res.status(404).json({ error: `No transactions for ${userId}` });
    }

    // The user's display currency (for the plain-language explanation).
    const user = await User.findById(userId).lean();

    // Shape them for the ML service contract (dates as ISO day strings).
    const payload = {
      userId,
      horizonDays,
      currency: user?.currency || "USD",
      transactions: txns.map((t) => ({
        userId: t.userId,
        date: new Date(t.date).toISOString().slice(0, 10),
        category: t.category,
        amount: t.amount,
        type: t.type,
        description: t.description || "",
      })),
    };

    // 2) Call the FastAPI ML service.
    let ml;
    try {
      const resp = await axios.post(`${ML_SERVICE_URL}/predict`, payload, {
        timeout: 15000,
      });
      ml = resp.data;
    } catch (err) {
      // Surface a clear, actionable error if the ML service is down.
      const detail = err.response?.data || err.message;
      return res.status(502).json({
        error: "ML service call failed",
        mlServiceUrl: ML_SERVICE_URL,
        detail,
      });
    }

    // 3) Persist as an Insight.
    const insight = await Insight.create({
      userId,
      kind: "forecast",
      horizonDays: ml.horizonDays ?? horizonDays,
      prediction: ml.prediction,
      breakdown: ml.breakdown,
      explanation: ml.explanation,
      featureImportances: ml.featureImportances,
      modelVersion: ml.modelVersion,
    });

    // 4) Return it (include baseValue for the UI even though it's not persisted).
    res.status(201).json({ ...insight.toObject(), baseValue: ml.baseValue });
  } catch (err) {
    next(err);
  }
}

/** GET /api/insights/model — proxy the ML service's global model + FL client
 * report (powers the federated-learning diagram on the dashboard). */
export async function mlModelInfo(req, res, next) {
  try {
    const resp = await axios.get(`${ML_SERVICE_URL}/model`, { timeout: 10000 });
    res.json(resp.data);
  } catch (err) {
    res.status(502).json({
      error: "ML service call failed",
      mlServiceUrl: ML_SERVICE_URL,
      detail: err.response?.data || err.message,
    });
  }
}

/** GET /api/insights/latest?userId=...&kind=forecast — most recent insight. */
export async function latestInsight(req, res, next) {
  try {
    const userId = req.userId; // from auth token
    const { kind = "forecast" } = req.query;
    const insight = await Insight.findOne({ userId, kind }).sort("-createdAt");
    if (!insight) return res.status(404).json({ error: "No insight yet" });
    res.json(insight);
  } catch (err) {
    next(err);
  }
}
