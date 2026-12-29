import { Router } from "express";
import {
  listCategories,
  createCategory,
  deleteCategory,
} from "../controllers/categoryController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);
router.get("/", listCategories);
router.post("/", createCategory);
router.delete("/:id", deleteCategory);

export default router;
