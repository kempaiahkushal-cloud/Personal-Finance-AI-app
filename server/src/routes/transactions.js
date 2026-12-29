import { Router } from "express";
import {
  listTransactions,
  getTransaction,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  transactionSummary,
  runRecurring,
  listAnomalies,
} from "../controllers/transactionController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth); // every transaction route is user-scoped

router.get("/summary", transactionSummary); // must precede "/:id"
router.get("/anomalies", listAnomalies);
router.post("/run-recurring", runRecurring);
router.get("/", listTransactions);
router.post("/", createTransaction);
router.get("/:id", getTransaction);
router.put("/:id", updateTransaction);
router.delete("/:id", deleteTransaction);

export default router;
