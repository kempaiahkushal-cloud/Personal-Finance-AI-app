import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";

import User from "../models/User.js";
import Transaction from "../models/Transaction.js";
import Budget from "../models/Budget.js";
import Category from "../models/Category.js";
import Account from "../models/Account.js";
import Insight from "../models/Insight.js";
import { seedDefaultCategories } from "../controllers/categoryController.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../../../data");
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/finance_ai";

// The single real demo account (populated from the Kaggle dataset). Currency is
// INR because the source data is INR.
const DEMO = {
  name: "Aarav Sharma",
  email: "demo@finance.app",
  password: "demo1234",
  currency: "INR",
};

// Sensible monthly budgets (INR) so the Budgets page has data to track.
const DEMO_BUDGETS = {
  rent: 12000, groceries: 8000, dining: 3000, utilities: 12000,
  subscriptions: 10000, transport: 12000, health: 6000, shopping: 5000, other: 20000,
};

// Accounts matching the dataset's payment modes, with opening balances so the
// Accounts page shows realistic current balances.
// Opening balances are set so that (opening + net flow) lands on a plausible
// current balance — cash/credit need a higher opening because inter-account
// transfers (which would replenish them) aren't in the source data.
const DEMO_ACCOUNTS = [
  { name: "Bank", type: "bank", openingBalance: 250000, color: "#38BDF8" },
  { name: "Cash", type: "cash", openingBalance: 200000, color: "#34D399" },
  { name: "Credit Card", type: "credit", openingBalance: 210000, color: "#F472B6" },
  { name: "Investments", type: "investment", openingBalance: 100000, color: "#8B5CF6" },
  { name: "Debit Card", type: "bank", openingBalance: 20000, color: "#FB923C" },
];

function loadDemoTransactions() {
  const jsonPath = path.join(DATA_DIR, "demo_user_transactions.json");
  if (!fs.existsSync(jsonPath)) {
    throw new Error(
      `Missing ${jsonPath}. Run:  cd data && python3 ingest_kaggle.py  first.`
    );
  }
  return JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
}

async function seed() {
  await connectDB(MONGODB_URI);

  console.log("[seed] clearing collections...");
  await Promise.all([
    User.deleteMany({}),
    Transaction.deleteMany({}),
    Budget.deleteMany({}),
    Category.deleteMany({}),
    Account.deleteMany({}),
    Insight.deleteMany({}),
  ]);

  console.log("[seed] creating demo user...");
  const user = new User({ name: DEMO.name, email: DEMO.email, currency: DEMO.currency });
  await user.setPassword(DEMO.password);
  await user.save();
  const userId = String(user._id);

  console.log("[seed] seeding default categories...");
  await seedDefaultCategories(userId);

  console.log("[seed] inserting transactions...");
  const rows = loadDemoTransactions().map((r) => ({
    userId,
    date: new Date(r.date),
    category: r.category,
    amount: r.amount,
    type: r.type,
    description: r.description || "",
    accountId: r.account || null,
  }));
  await Transaction.insertMany(rows);

  console.log("[seed] inserting budgets...");
  await Budget.insertMany(
    Object.entries(DEMO_BUDGETS).map(([category, monthlyLimit]) => ({
      userId, category, monthlyLimit,
    }))
  );

  console.log("[seed] inserting accounts...");
  await Account.insertMany(DEMO_ACCOUNTS.map((a) => ({ ...a, userId })));

  const counts = {
    transactions: await Transaction.countDocuments(),
    categories: await Category.countDocuments(),
    budgets: await Budget.countDocuments(),
    accounts: await Account.countDocuments(),
  };
  console.log("[seed] done:", counts);
  console.log(`[seed] demo login →  ${DEMO.email}  /  ${DEMO.password}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("[seed] failed:", err.message);
  process.exit(1);
});
