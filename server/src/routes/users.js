import { Router } from "express";
import { listUsers, getUser, createUser } from "../controllers/userController.js";

const router = Router();

router.get("/", listUsers);
router.post("/", createUser);
router.get("/:id", getUser);

export default router;
