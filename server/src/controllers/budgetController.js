import Budget from "../models/Budget.js";
import Transaction from "../models/Transaction.js";

// Resolve a "YYYY-MM" string (or now) to [start, end) Date bounds.
function monthBounds(month) {
  const now = new Date();
  let year = now.getFullYear();
  let m = now.getMonth(); // 0-indexed
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, mm] = month.split("-").map(Number);
    year = y;
    m = mm - 1;
  }
  return { start: new Date(year, m, 1), end: new Date(year, m + 1, 1) };
}

/**
 * GET /api/budgets?month=YYYY-MM
 * Returns each budget with the amount spent in that category for the month,
 * plus rollup totals. `month` defaults to the current month.
 */
export async function listBudgets(req, res, next) {
  try {
    const { start, end } = monthBounds(req.query.month);

    const [budgets, spentRows] = await Promise.all([
      Budget.find({ userId: req.userId }).sort("category"),
      Transaction.aggregate([
        { $match: { userId: req.userId, type: "expense", date: { $gte: start, $lt: end } } },
        { $group: { _id: "$category", spent: { $sum: "$amount" } } },
      ]),
    ]);

    const spentByCat = Object.fromEntries(spentRows.map((r) => [r._id, r.spent]));

    const data = budgets.map((b) => {
      const spent = Math.round((spentByCat[b.category] || 0) * 100) / 100;
      const remaining = Math.round((b.monthlyLimit - spent) * 100) / 100;
      const pct = b.monthlyLimit > 0 ? Math.round((spent / b.monthlyLimit) * 100) : 0;
      return {
        _id: b._id,
        category: b.category,
        monthlyLimit: b.monthlyLimit,
        spent,
        remaining,
        pct,
        over: spent > b.monthlyLimit,
      };
    });

    const totalLimit = data.reduce((s, b) => s + b.monthlyLimit, 0);
    const totalSpent = Math.round(data.reduce((s, b) => s + b.spent, 0) * 100) / 100;

    res.json({
      month: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`,
      totals: { limit: totalLimit, spent: totalSpent, remaining: Math.round((totalLimit - totalSpent) * 100) / 100 },
      data,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/budgets  { category, monthlyLimit }
 * Upsert: one budget per (user, category). Re-posting a category updates it.
 */
export async function upsertBudget(req, res, next) {
  try {
    const { category, monthlyLimit } = req.body;
    if (!category) return res.status(400).json({ error: "category is required" });
    if (monthlyLimit == null || Number(monthlyLimit) < 0) {
      return res.status(400).json({ error: "monthlyLimit must be 0 or more" });
    }
    const budget = await Budget.findOneAndUpdate(
      { userId: req.userId, category },
      { $set: { monthlyLimit: Number(monthlyLimit) } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.status(201).json(budget);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "Budget already exists" });
    next(err);
  }
}

/** PUT /api/budgets/:id  { monthlyLimit } */
export async function updateBudget(req, res, next) {
  try {
    const budget = await Budget.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: { monthlyLimit: Number(req.body.monthlyLimit) } },
      { new: true, runValidators: true }
    );
    if (!budget) return res.status(404).json({ error: "Budget not found" });
    res.json(budget);
  } catch (err) {
    next(err);
  }
}

/** DELETE /api/budgets/:id */
export async function deleteBudget(req, res, next) {
  try {
    const budget = await Budget.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!budget) return res.status(404).json({ error: "Budget not found" });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
}
