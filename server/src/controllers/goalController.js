import Goal from "../models/Goal.js";
import Transaction from "../models/Transaction.js";

/**
 * GET /api/goals
 * Returns the user's goals plus a `suggestedMonthly` figure = their average
 * monthly net cash flow (income − expense) over the last 3 months, which the
 * what-if simulator uses as a sensible default saving rate.
 */
export async function listGoals(req, res, next) {
  try {
    const goals = await Goal.find({ userId: req.userId }).sort("-createdAt");

    // Average monthly net over the last 3 months for the what-if baseline.
    const since = new Date();
    since.setMonth(since.getMonth() - 3);
    const flow = await Transaction.aggregate([
      { $match: { userId: req.userId, date: { $gte: since } } },
      { $group: { _id: "$type", total: { $sum: "$amount" } } },
    ]);
    const byType = Object.fromEntries(flow.map((f) => [f._id, f.total]));
    const net = (byType.income || 0) - (byType.expense || 0);
    const suggestedMonthly = Math.max(0, Math.round((net / 3) * 100) / 100);

    res.json({ count: goals.length, suggestedMonthly, data: goals });
  } catch (err) {
    next(err);
  }
}

/** POST /api/goals  { name, targetAmount, deadline?, monthlyContribution?, currentAmount? } */
export async function createGoal(req, res, next) {
  try {
    const { name, targetAmount, deadline, monthlyContribution, currentAmount } = req.body;
    if (!name || targetAmount == null) {
      return res.status(400).json({ error: "name and targetAmount are required" });
    }
    const goal = await Goal.create({
      userId: req.userId,
      name,
      targetAmount: Number(targetAmount),
      currentAmount: Number(currentAmount) || 0,
      deadline: deadline || null,
      monthlyContribution: Number(monthlyContribution) || 0,
    });
    res.status(201).json(goal);
  } catch (err) {
    next(err);
  }
}

/** PUT /api/goals/:id — update any goal fields (incl. adding to savings). */
export async function updateGoal(req, res, next) {
  try {
    const { userId: _ignored, ...body } = req.body;
    const goal = await Goal.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      body,
      { new: true, runValidators: true }
    );
    if (!goal) return res.status(404).json({ error: "Goal not found" });
    res.json(goal);
  } catch (err) {
    next(err);
  }
}

/** DELETE /api/goals/:id */
export async function deleteGoal(req, res, next) {
  try {
    const goal = await Goal.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!goal) return res.status(404).json({ error: "Goal not found" });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
}
