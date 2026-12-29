/**
 * Additive demo-account seeder.
 *
 * Unlike seed.js (which WIPES every collection and rebuilds the single Kaggle
 * demo user), this script only ADDS extra demo personas. The existing
 * demo@finance.app account and its data are left untouched.
 *
 * Each persona gets 24 months of synthetic-but-plausible history ending at the
 * CURRENT month, so the dashboard, forecast, budgets, goals and anomaly alerts
 * all have up-to-date data to work with. The personas are deliberately
 * different in scale and in their recent trend direction, so the federated
 * forecast and its SHAP explanation come out genuinely different for each one
 * -- which is the point when demoing the XAI panel.
 *
 * Re-running is safe: a persona that already exists is removed and rebuilt.
 *
 *   node src/seed/seedDemoUsers.js
 */
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";

import User from "../models/User.js";
import Transaction from "../models/Transaction.js";
import Budget from "../models/Budget.js";
import Category from "../models/Category.js";
import Account from "../models/Account.js";
import Goal from "../models/Goal.js";
import Insight from "../models/Insight.js";
import { seedDefaultCategories } from "../controllers/categoryController.js";

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/finance_ai";

const MONTHS_OF_HISTORY = 24;

// --------------------------------------------------------------------------
// Deterministic RNG -- same data every run, so the demo is reproducible.
// --------------------------------------------------------------------------
function makeRng(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

// Build dates at UTC midday. A date built with `new Date(y, m, 1)` in a +05:30
// timezone is stored as the PREVIOUS month at 18:30 UTC, which pushes the 1st
// of the month into the wrong month for any UTC-based aggregation (the
// dashboard's monthly rollup does exactly that). Midday UTC is safe in every
// timezone.
const utcDay = (y, m, d) => new Date(Date.UTC(y, m, d, 12, 0, 0));

/** Pick an account name from a {name: weight} map. */
function pickAccount(rng, mix) {
  const entries = Object.entries(mix);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [name, w] of entries) {
    r -= w;
    if (r <= 0) return name;
  }
  return entries[entries.length - 1][0];
}
const jitter = (rng, base, spread) => Math.max(1, Math.round(base * (1 + (rng() * 2 - 1) * spread)));

// --------------------------------------------------------------------------
// Personas
// --------------------------------------------------------------------------
// `cats` per category: amt = typical transaction size, n = transactions/month,
// spread = size variability, drift = per-month compounding growth (0.01 = +1%/mo),
// recentShift = multiplier applied to the LAST 1-2 months (this is what drives
// the trend features the federated model reads, and therefore the SHAP story).
const PERSONAS = [
  {
    seed: 20260101,
    name: "Priya Nair",
    email: "priya@finance.app",
    password: "priya1234",
    currency: "INR",
    role: "Senior software engineer, Bengaluru — high earner, lifestyle creep",
    income: { amt: 165000, n: 1, spread: 0.04, drift: 0.004, bonusMonths: [3, 9], bonus: 120000 },
    cats: {
      rent:          { amt: 42000, n: 1, spread: 0.01, drift: 0.004, recentShift: 1.0 },
      groceries:     { amt: 1800,  n: 7, spread: 0.38, drift: 0.004, recentShift: 1.10 },
      dining:        { amt: 1250,  n: 9, spread: 0.55, drift: 0.010, recentShift: 1.70 },
      utilities:     { amt: 3200,  n: 3, spread: 0.30, drift: 0.003, recentShift: 1.10 },
      subscriptions: { amt: 650,   n: 5, spread: 0.18, drift: 0.002, recentShift: 1.00 },
      transport:     { amt: 900,   n: 8, spread: 0.60, drift: 0.004, recentShift: 1.20 },
      health:        { amt: 2400,  n: 1, spread: 0.70, drift: 0.003, recentShift: 0.80 },
      shopping:      { amt: 3800,  n: 4, spread: 0.70, drift: 0.008, recentShift: 1.85 },
      other:         { amt: 2200,  n: 4, spread: 0.65, drift: 0.004, recentShift: 1.10 },
    },
    accounts: [
      { name: "HDFC Salary", type: "bank", openingBalance: 480000, color: "#38BDF8" },
      { name: "Cash", type: "cash", openingBalance: 25000, color: "#34D399" },
      { name: "Amex Credit", type: "credit", openingBalance: 150000, color: "#F472B6" },
      { name: "Zerodha", type: "investment", openingBalance: 850000, color: "#8B5CF6" },
    ],
    // Weighted by how people actually pay: card and bank carry the bulk, cash
    // only small day-to-day spend. Keeps cash plausible without a huge float.
    accountMix: {
      "HDFC Salary": 0.42, "Amex Credit": 0.49, Cash: 0.09,
    },
    // Categories that are always paid from the main account (standing orders).
    fixedAccounts: { rent: "HDFC Salary", utilities: "HDFC Salary", health: "HDFC Salary" },
    budgets: {
      rent: 45000, groceries: 14000, dining: 10000, utilities: 10000,
      subscriptions: 3500, transport: 8000, health: 5000, shopping: 12000, other: 10000,
    },
    goals: [
      { name: "Japan trip", targetAmount: 350000, currentAmount: 182000, monthlyContribution: 25000, inMonths: 7 },
      { name: "Emergency fund (6 mo)", targetAmount: 900000, currentAmount: 615000, monthlyContribution: 40000, inMonths: 8 },
      { name: "MacBook Pro M5", targetAmount: 280000, currentAmount: 95000, monthlyContribution: 18000, inMonths: 11 },
    ],
    anomalies: [
      { category: "shopping", amount: 94500, description: "iPhone 17 Pro Max", daysAgo: 23, account: "Amex Credit" },
      { category: "health", amount: 38000, description: "Dental implant — full payment", daysAgo: 48, account: "HDFC Salary" },
      { category: "dining", amount: 18600, description: "Team farewell dinner", daysAgo: 11, account: "Amex Credit" },
      { category: "other", amount: 52000, description: "Diwali gifting + family", daysAgo: 66, account: "HDFC Salary" },
    ],
    recurring: [
      { category: "rent", amount: 42000, description: "Flat rent — Indiranagar", account: "HDFC Salary", day: 3 },
      { category: "subscriptions", amount: 649, description: "Netflix Premium", account: "Amex Credit", day: 12 },
      { category: "subscriptions", amount: 1499, description: "Gym — Cult.fit Elite", account: "Amex Credit", day: 5 },
    ],
  },

  {
    seed: 77311,
    name: "Rahul Verma",
    email: "rahul@finance.app",
    password: "rahul1234",
    currency: "INR",
    role: "Final-year student on a stipend — small scale, cutting back",
    income: { amt: 18000, n: 1, spread: 0.08, drift: 0.002, bonusMonths: [6], bonus: 25000 },
    cats: {
      rent:          { amt: 6500, n: 1, spread: 0.02, drift: 0.002, recentShift: 1.0 },
      groceries:     { amt: 320,  n: 9, spread: 0.50, drift: 0.002, recentShift: 0.80 },
      dining:        { amt: 210,  n: 11, spread: 0.60, drift: 0.003, recentShift: 0.55 },
      utilities:     { amt: 700,  n: 2, spread: 0.30, drift: 0.002, recentShift: 0.90 },
      subscriptions: { amt: 149,  n: 3, spread: 0.15, drift: 0.001, recentShift: 0.95 },
      transport:     { amt: 85,   n: 14, spread: 0.70, drift: 0.002, recentShift: 0.75 },
      health:        { amt: 450,  n: 1, spread: 0.60, drift: 0.002, recentShift: 1.0 },
      shopping:      { amt: 900,  n: 2, spread: 0.70, drift: 0.003, recentShift: 0.45 },
      other:         { amt: 400,  n: 4, spread: 0.60, drift: 0.002, recentShift: 0.85 },
    },
    accounts: [
      { name: "SBI Savings", type: "bank", openingBalance: 42000, color: "#38BDF8" },
      { name: "Cash", type: "cash", openingBalance: 4000, color: "#34D399" },
      { name: "Paytm Wallet", type: "other", openingBalance: 2500, color: "#FB923C" },
    ],
    accountMix: { "SBI Savings": 0.62, Cash: 0.26, "Paytm Wallet": 0.12 },
    fixedAccounts: { rent: "SBI Savings", utilities: "SBI Savings", health: "SBI Savings" },
    budgets: {
      rent: 7000, groceries: 3500, dining: 2000, utilities: 1800,
      subscriptions: 600, transport: 1500, health: 800, shopping: 1500, other: 2000,
    },
    goals: [
      { name: "Laptop for placements", targetAmount: 65000, currentAmount: 28500, monthlyContribution: 4000, inMonths: 9 },
      { name: "GATE coaching fees", targetAmount: 40000, currentAmount: 31000, monthlyContribution: 3000, inMonths: 3 },
    ],
    anomalies: [
      { category: "health", amount: 8400, description: "Emergency dental — root canal", daysAgo: 19, account: "SBI Savings" },
      { category: "shopping", amount: 6200, description: "Interview formals", daysAgo: 37, account: "SBI Savings" },
      { category: "other", amount: 4500, description: "Hostel security deposit", daysAgo: 52, account: "SBI Savings" },
    ],
    recurring: [
      { category: "rent", amount: 6500, description: "PG rent", account: "SBI Savings", day: 2 },
      { category: "subscriptions", amount: 149, description: "Spotify Student", account: "Paytm Wallet", day: 15 },
    ],
  },

  {
    seed: 5150392,
    name: "Sarah Mitchell",
    email: "sarah@finance.app",
    password: "sarah1234",
    currency: "USD",
    role: "Freelance designer, irregular income — heavy subscriptions, health spike",
    income: { amt: 4200, n: 3, spread: 0.55, drift: 0.003, bonusMonths: [4, 10], bonus: 6500 },
    cats: {
      rent:          { amt: 1850, n: 1, spread: 0.01, drift: 0.004, recentShift: 1.0 },
      groceries:     { amt: 85,   n: 9, spread: 0.40, drift: 0.003, recentShift: 0.95 },
      dining:        { amt: 46,   n: 8, spread: 0.55, drift: 0.004, recentShift: 1.10 },
      utilities:     { amt: 140,  n: 3, spread: 0.30, drift: 0.004, recentShift: 1.35 },
      subscriptions: { amt: 38,   n: 9, spread: 0.22, drift: 0.003, recentShift: 1.15 },
      transport:     { amt: 32,   n: 7, spread: 0.60, drift: 0.003, recentShift: 0.85 },
      health:        { amt: 210,  n: 2, spread: 0.50, drift: 0.005, recentShift: 2.10 },
      shopping:      { amt: 125,  n: 3, spread: 0.70, drift: 0.004, recentShift: 1.05 },
      other:         { amt: 95,   n: 4, spread: 0.60, drift: 0.003, recentShift: 1.15 },
    },
    accounts: [
      { name: "Chase Checking", type: "bank", openingBalance: 9500, color: "#38BDF8" },
      { name: "Ally Savings", type: "bank", openingBalance: 18000, color: "#34D399" },
      { name: "Chase Sapphire", type: "credit", openingBalance: 6000, color: "#F472B6" },
      { name: "Vanguard", type: "investment", openingBalance: 41000, color: "#8B5CF6" },
    ],
    accountMix: { "Chase Checking": 0.38, "Chase Sapphire": 0.54, "Ally Savings": 0.08 },
    fixedAccounts: { rent: "Chase Checking", utilities: "Chase Checking", health: "Chase Checking" },
    budgets: {
      rent: 1900, groceries: 900, dining: 450, utilities: 450,
      subscriptions: 400, transport: 250, health: 500, shopping: 400, other: 400,
    },
    goals: [
      { name: "Tax set-aside (Q1)", targetAmount: 12000, currentAmount: 7400, monthlyContribution: 1500, inMonths: 4 },
      { name: "New iMac + Wacom", targetAmount: 4500, currentAmount: 1250, monthlyContribution: 400, inMonths: 9 },
      { name: "Down payment fund", targetAmount: 60000, currentAmount: 21800, monthlyContribution: 1200, inMonths: 30 },
    ],
    anomalies: [
      { category: "health", amount: 2850, description: "MRI + specialist consult", daysAgo: 14, account: "Chase Checking" },
      { category: "shopping", amount: 1640, description: "Herman Miller chair", daysAgo: 41, account: "Chase Sapphire" },
      { category: "other", amount: 1200, description: "Quarterly estimated tax", daysAgo: 29, account: "Chase Checking" },
      { category: "utilities", amount: 780, description: "Annual domain + hosting renewal", daysAgo: 58, account: "Chase Sapphire" },
    ],
    recurring: [
      { category: "rent", amount: 1850, description: "Apartment rent", account: "Chase Checking", day: 1 },
      { category: "subscriptions", amount: 59.99, description: "Adobe Creative Cloud", account: "Chase Sapphire", day: 8 },
      { category: "subscriptions", amount: 16.99, description: "Figma Professional", account: "Chase Sapphire", day: 20 },
    ],
  },
];

// --------------------------------------------------------------------------
// Transaction descriptions, so the ledger reads like a real one
// --------------------------------------------------------------------------
const DESCRIPTIONS = {
  INR: {
    income: ["Monthly salary credit", "Salary — payroll", "Stipend credit"],
    rent: ["Monthly rent", "House rent transfer"],
    groceries: ["BigBasket order", "Milk and eggs", "Fruits and vegetables", "DMart groceries", "Atta, rice, dal", "Zepto order", "Local kirana store"],
    dining: ["Swiggy order", "Zomato — dinner", "Cafe coffee", "Lunch with team", "Biryani takeaway", "Dosa breakfast", "Bakery snacks"],
    utilities: ["Electricity bill", "Water bill", "Broadband — ACT Fibernet", "Mobile recharge", "Piped gas bill"],
    subscriptions: ["Netflix", "Spotify Premium", "Amazon Prime", "YouTube Premium", "Gym membership", "iCloud storage"],
    transport: ["Uber ride", "Ola auto", "Metro card recharge", "Petrol", "Rapido bike", "Parking fee"],
    health: ["Pharmacy — Apollo", "Doctor consultation", "Lab tests", "Dental checkup"],
    shopping: ["Amazon order", "Myntra — clothing", "Flipkart purchase", "Decathlon", "Home essentials"],
    other: ["Gift", "Donation", "Haircut", "Stationery", "Repair charges", "Courier"],
  },
  USD: {
    income: ["Client invoice — paid", "Project payment", "Retainer deposit", "Freelance invoice"],
    rent: ["Apartment rent", "Monthly rent — ACH"],
    groceries: ["Trader Joe's", "Whole Foods", "Safeway run", "Costco haul", "Farmers market"],
    dining: ["Chipotle", "Coffee — Blue Bottle", "Dinner out", "DoorDash order", "Brunch", "Sandwich shop"],
    utilities: ["Electric bill", "Internet — Xfinity", "Phone bill", "Water and sewer"],
    subscriptions: ["Adobe CC", "Figma Pro", "Notion Plus", "Spotify", "iCloud+", "Dropbox", "Framer", "ChatGPT Plus"],
    transport: ["Lyft ride", "Gas fill-up", "Transit pass", "Parking", "Bike repair"],
    health: ["Pharmacy — CVS", "Copay — primary care", "Dental cleaning", "Therapy session"],
    shopping: ["Amazon order", "Uniqlo", "Target run", "Office supplies"],
    other: ["Gift", "Haircut", "Donation", "Shipping", "Misc. fee"],
  },
};

// --------------------------------------------------------------------------
// Generation
// --------------------------------------------------------------------------
function monthStart(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function generateTransactions(persona, userId) {
  const rng = makeRng(persona.seed);
  const words = DESCRIPTIONS[persona.currency] || DESCRIPTIONS.INR;
  const rows = [];

  const today = new Date();
  const thisMonth = monthStart(today);

  // Recurring entries are emitted separately for the CURRENT month (below), so
  // the regular generator must not also produce them -- otherwise a standing
  // order like rent is charged twice this month, which reads as a spending
  // spike to the trend features and shows up in the SHAP explanation as a real
  // signal. Count them per category and withhold that many this month.
  const recurringPerCategory = {};
  for (const r of persona.recurring || []) {
    recurringPerCategory[r.category] = (recurringPerCategory[r.category] || 0) + 1;
  }

  for (let back = MONTHS_OF_HISTORY - 1; back >= 0; back--) {
    const m = new Date(thisMonth.getFullYear(), thisMonth.getMonth() - back, 1);
    const monthIndex = MONTHS_OF_HISTORY - 1 - back; // 0 = oldest
    const daysInMonth = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const isCurrentMonth = back === 0;
    // Only emit days that have already happened in the current month.
    const lastDay = isCurrentMonth ? today.getDate() : daysInMonth;
    const monthFraction = lastDay / daysInMonth;

    // The recent-trend shift ramps in over the final two months -- this is what
    // the federated model's trend features pick up.
    let shiftWeight = 0;
    if (back === 0) shiftWeight = 1;
    else if (back === 1) shiftWeight = 0.55;

    const growth = Math.pow(1 + (persona.income.drift || 0), monthIndex);

    // ---- income ----
    const inc = persona.income;
    const nInc = Math.max(1, Math.round(inc.n * (isCurrentMonth ? Math.max(0.4, monthFraction) : 1)));
    for (let i = 0; i < nInc; i++) {
      const day = Math.min(lastDay, inc.n === 1 ? 1 : 1 + Math.floor((i * daysInMonth) / inc.n) + Math.floor(rng() * 4));
      rows.push({
        userId,
        date: utcDay(m.getFullYear(), m.getMonth(), Math.max(1, day)),
        category: "income",
        amount: jitter(rng, (inc.amt * growth) / inc.n, inc.spread),
        type: "income",
        description: pick(rng, words.income),
        accountId: persona.accounts[0].name,
      });
    }
    if ((inc.bonusMonths || []).includes(m.getMonth() + 1) && lastDay > 15) {
      rows.push({
        userId,
        date: utcDay(m.getFullYear(), m.getMonth(), 15),
        category: "income",
        amount: jitter(rng, inc.bonus * growth, 0.12),
        type: "income",
        description: persona.currency === "USD" ? "Project milestone bonus" : "Performance bonus",
        accountId: persona.accounts[0].name,
      });
    }

    // ---- expenses ----
    for (const [cat, spec] of Object.entries(persona.cats)) {
      const catGrowth = Math.pow(1 + (spec.drift || 0), monthIndex);
      const shift = 1 + (spec.recentShift - 1) * shiftWeight;
      // Scale the count down in a partial (current) month so the month-to-date
      // total is proportionate rather than a full month crammed into 29 days.
      let n = Math.max(1, Math.round(spec.n * (isCurrentMonth ? monthFraction : 1)));
      if (isCurrentMonth) n = Math.max(0, n - (recurringPerCategory[cat] || 0));
      for (let i = 0; i < n; i++) {
        const day = Math.max(1, Math.min(lastDay, 1 + Math.floor(rng() * lastDay)));
        rows.push({
          userId,
          date: utcDay(m.getFullYear(), m.getMonth(), day),
          category: cat,
          amount: jitter(rng, spec.amt * catGrowth * shift, spec.spread),
          type: "expense",
          description: pick(rng, words[cat] || words.other),
          accountId: (persona.fixedAccounts || {})[cat] || pickAccount(rng, persona.accountMix),
        });
      }
    }
  }

  // ---- deliberate anomalies, so the alert panel has something to show ----
  for (const a of persona.anomalies) {
    const d = new Date(today);
    d.setDate(d.getDate() - a.daysAgo);
    const ad = utcDay(d.getFullYear(), d.getMonth(), d.getDate());
    rows.push({
      userId,
      date: ad,
      category: a.category,
      amount: a.amount,
      type: "expense",
      description: a.description,
      accountId: a.account,
    });
  }

  // ---- recurring entries, flagged so the recurring feature has data ----
  for (const r of persona.recurring) {
    const next = new Date(today.getFullYear(), today.getMonth() + 1, r.day);
    rows.push({
      userId,
      date: utcDay(today.getFullYear(), today.getMonth(), Math.min(r.day, today.getDate())),
      category: r.category,
      amount: r.amount,
      type: "expense",
      description: r.description,
      accountId: r.account,
      recurring: { isRecurring: true, frequency: "monthly", nextDate: next },
    });
  }

  return rows;
}

/**
 * Opening balances that keep every account non-negative for its whole history.
 *
 * An account cannot show a negative balance: you cannot hold less than no cash,
 * a wallet cannot be overdrawn, and a card's remaining credit cannot drop below
 * zero. Real accounts stay solvent because money moves INTO them -- ATM
 * withdrawals fund cash, bank transfers top up wallets, and the bank pays off
 * the card each month. This dataset has no transfer type to model that with
 * (Transaction.type is income|expense only, and inventing transfers would
 * double-count into the dashboard totals and skew the forecast).
 *
 * So instead of guessing a float, we derive it: walk each account's own
 * transactions in date order from zero, take the LOWEST point the running
 * balance reaches, and open the account with at least that much. Checking the
 * running minimum rather than just the final total matters -- an account can
 * finish in credit having dipped below zero midway, and that dip is just as
 * impossible as a negative closing balance.
 *
 * A headroom factor leaves a plausible balance on screen rather than a bare
 * zero, and the result is rounded up to a round figure.
 */
function deriveOpeningBalances(persona, rows) {
  const sorted = [...rows].sort((a, b) => a.date - b.date);

  const minByAccount = {};
  const running = {};
  for (const r of sorted) {
    if (!r.accountId) continue;
    const delta = r.type === "income" ? r.amount : -r.amount;
    running[r.accountId] = (running[r.accountId] || 0) + delta;
    const cur = running[r.accountId];
    if (minByAccount[r.accountId] === undefined || cur < minByAccount[r.accountId]) {
      minByAccount[r.accountId] = cur;
    }
  }

  const roundUpTo = (v, step) => Math.ceil(v / step) * step;

  return persona.accounts.map((a) => {
    const lowest = minByAccount[a.name];
    if (lowest === undefined) return { ...a }; // no activity — keep as authored

    // Shortfall that must have been funded before the account could spend it.
    const shortfall = Math.max(0, -lowest);
    if (shortfall === 0) return { ...a }; // never dipped — authored value stands

    // Headroom so the account reads as "has money", not "scraped zero".
    const headroom = a.type === "credit" ? 1.25 : 1.4;
    const step = persona.currency === "USD" ? 500 : 5000;
    const needed = roundUpTo(shortfall * headroom, step);

    return { ...a, openingBalance: Math.max(a.openingBalance, needed) };
  });
}

// --------------------------------------------------------------------------
// Seed
// --------------------------------------------------------------------------
async function seedPersona(persona) {
  const existing = await User.findOne({ email: persona.email });
  if (existing) {
    const oldId = String(existing._id);
    await Promise.all([
      Transaction.deleteMany({ userId: oldId }),
      Budget.deleteMany({ userId: oldId }),
      Category.deleteMany({ userId: oldId }),
      Account.deleteMany({ userId: oldId }),
      Goal.deleteMany({ userId: oldId }),
      Insight.deleteMany({ userId: oldId }),
      User.deleteOne({ _id: existing._id }),
    ]);
    console.log(`[seed]   (rebuilding existing ${persona.email})`);
  }

  const user = new User({ name: persona.name, email: persona.email, currency: persona.currency });
  await user.setPassword(persona.password);
  await user.save();
  const userId = String(user._id);

  await seedDefaultCategories(userId);

  // Transactions first: the opening balances are derived from them.
  const rows = generateTransactions(persona, userId);
  await Account.insertMany(
    deriveOpeningBalances(persona, rows).map((a) => ({ ...a, userId }))
  );
  await Budget.insertMany(
    Object.entries(persona.budgets).map(([category, monthlyLimit]) => ({ userId, category, monthlyLimit }))
  );

  const today = new Date();
  await Goal.insertMany(
    persona.goals.map((g) => ({
      userId,
      name: g.name,
      targetAmount: g.targetAmount,
      currentAmount: g.currentAmount,
      monthlyContribution: g.monthlyContribution,
      deadline: new Date(today.getFullYear(), today.getMonth() + g.inMonths, 15),
    }))
  );

  await Transaction.insertMany(rows);

  const income = rows.filter((r) => r.type === "income").reduce((s, r) => s + r.amount, 0);
  const expense = rows.filter((r) => r.type === "expense").reduce((s, r) => s + r.amount, 0);

  console.log(
    `[seed] ${persona.email.padEnd(20)} ${String(rows.length).padStart(5)} txns  ` +
      `income ${Math.round(income).toLocaleString()}  expense ${Math.round(expense).toLocaleString()}  ` +
      `(${persona.currency})`
  );
  return { email: persona.email, password: persona.password, txns: rows.length };
}

async function run() {
  await connectDB(MONGODB_URI);
  console.log(`[seed] adding ${PERSONAS.length} demo personas (existing accounts untouched)\n`);

  const made = [];
  for (const p of PERSONAS) made.push(await seedPersona(p));

  console.log("\n[seed] logins:");
  for (const m of made) console.log(`         ${m.email}  /  ${m.password}`);
  console.log(`\n[seed] total users now: ${await User.countDocuments()}`);
  console.log(`[seed] total transactions now: ${await Transaction.countDocuments()}`);

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("[seed] failed:", err);
  process.exit(1);
});
