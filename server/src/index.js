import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";

import authRoutes from "./routes/auth.js";
import transactionRoutes from "./routes/transactions.js";
import categoryRoutes from "./routes/categories.js";
import accountRoutes from "./routes/accounts.js";
import budgetRoutes from "./routes/budgets.js";
import goalRoutes from "./routes/goals.js";
import insightRoutes from "./routes/insights.js";

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/finance_ai";

const app = express();
app.use(cors());
app.use(express.json());

// Lightweight request log so you can see the flow during the demo.
app.use((req, _res, next) => {
  console.log(`[api] ${req.method} ${req.url}`);
  next();
});

app.get("/health", (_req, res) =>
  res.json({ status: "ok", service: "finance-server", time: new Date().toISOString() })
);

app.use("/api/auth", authRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/accounts", accountRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/goals", goalRoutes);
app.use("/api/insights", insightRoutes);

// 404 + central error handler.
app.use((req, res) => res.status(404).json({ error: `Not found: ${req.method} ${req.url}` }));
app.use((err, _req, res, _next) => {
  console.error("[error]", err.message);
  const status = err.name === "ValidationError" ? 400 : 500;
  res.status(status).json({ error: err.message });
});

async function start() {
  try {
    await connectDB(MONGODB_URI);
    app.listen(PORT, () => console.log(`[api] listening on http://127.0.0.1:${PORT}`));
  } catch (err) {
    console.error("[fatal] failed to start:", err.message);
    process.exit(1);
  }
}

start();
