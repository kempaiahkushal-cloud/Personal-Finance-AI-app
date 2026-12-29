import { Router } from "express";
import {
  listBudgets,
  upsertBudget,
  updateBudget,
  deleteBudget,
} from "../controllers/budgetController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);
router.get("/", listBudgets);
router.post("/", upsertBudget);
router.put("/:id", updateBudget);
router.delete("/:id", deleteBudget);

export default router;
