import { Router } from "express";
import Insight from "../models/Insight.js";
import { generateForecast, latestInsight, mlModelInfo } from "../controllers/insightController.js";
import { requireAuth } from "../middleware/auth.js";

/**
 * Insights API (all user-scoped except the FL model info, which is public).
 *   POST /api/insights/forecast  -> Node -> FastAPI -> Mongo -> Node (Phase 3)
 *   GET  /api/insights/latest    -> most recent stored insight for the user
 *   GET  /api/insights/model     -> global FL model + client report (public)
 *   GET  /api/insights           -> list the user's stored insights
 */
const router = Router();

// /model exposes only aggregate FL weights (no user data) — leave it public so
// the dashboard's federated diagram loads even pre-forecast.
router.get("/model", mlModelInfo);

router.use(requireAuth);
router.post("/forecast", generateForecast);
router.get("/latest", latestInsight);

router.get("/", async (req, res, next) => {
  try {
    const { kind } = req.query;
    const q = { userId: req.userId };
    if (kind) q.kind = kind;
    const insights = await Insight.find(q).sort("-createdAt").limit(100);
    res.json({ count: insights.length, data: insights });
  } catch (err) {
    next(err);
  }
});

export default router;
