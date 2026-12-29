import Transaction from "../models/Transaction.js";

/**
 * Transaction CRUD, scoped to the authenticated user (req.userId set by the
 * auth middleware). The client never supplies userId — ownership is taken from
 * the token, and every query is filtered by it. Validation via the Mongoose
 * schema; errors bubble to the central handler in index.js.
 */

export async function listTransactions(req, res, next) {
  try {
    const { category, type, accountId, from, to, limit = 500, sort = "-date" } = req.query;
    const q = { userId: req.userId };
    if (category) q.category = category;
    if (type) q.type = type;
    if (accountId) q.accountId = accountId;
    if (from || to) {
      q.date = {};
      if (from) q.date.$gte = new Date(from);
      if (to) q.date.$lte = new Date(to);
    }
    const txns = await Transaction.find(q)
      .sort(sort)
      .limit(Math.min(Number(limit), 2000));
    res.json({ count: txns.length, data: txns });
  } catch (err) {
    next(err);
  }
}

export async function getTransaction(req, res, next) {
  try {
    const txn = await Transaction.findOne({ _id: req.params.id, userId: req.userId });
    if (!txn) return res.status(404).json({ error: "Transaction not found" });
    res.json(txn);
  } catch (err) {
    next(err);
  }
}

export async function createTransaction(req, res, next) {
  try {
    // Ownership comes from the token, not the request body.
    const { userId: _ignored, ...body } = req.body;

    // If flagged recurring, schedule the next occurrence from this date.
    if (body.recurring?.isRecurring && body.date && !body.recurring.nextDate) {
      body.recurring.nextDate = advance(new Date(body.date), body.recurring.frequency);
    }

    const txn = await Transaction.create({ ...body, userId: req.userId });
    res.status(201).json(txn);
  } catch (err) {
    next(err);
  }
}

export async function updateTransaction(req, res, next) {
  try {
    const { userId: _ignored, ...body } = req.body;
    const txn = await Transaction.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      body,
      { new: true, runValidators: true }
    );
    if (!txn) return res.status(404).json({ error: "Transaction not found" });
    res.json(txn);
  } catch (err) {
    next(err);
  }
}

export async function deleteTransaction(req, res, next) {
  try {
    const txn = await Transaction.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!txn) return res.status(404).json({ error: "Transaction not found" });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
}

// Advance a date by one recurrence step (returns a new Date).
function advance(date, frequency) {
  const d = new Date(date);
  if (frequency === "weekly") d.setDate(d.getDate() + 7);
  else if (frequency === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1); // monthly (default)
  return d;
}

/**
 * POST /api/transactions/run-recurring
 * Materializes any due occurrences of the user's recurring templates: for each
 * template whose `recurring.nextDate` is on/before today, create a concrete
 * transaction and advance the template's nextDate, until it is in the future.
 * Idempotent w.r.t. time — running it twice in a day generates nothing extra.
 */
export async function runRecurring(req, res, next) {
  try {
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const templates = await Transaction.find({
      userId: req.userId,
      "recurring.isRecurring": true,
      "recurring.nextDate": { $ne: null, $lte: today },
    });

    const toCreate = [];
    for (const t of templates) {
      let next = new Date(t.recurring.nextDate);
      let guard = 0; // safety against pathological loops
      while (next <= today && guard < 240) {
        toCreate.push({
          userId: req.userId,
          date: new Date(next),
          category: t.category,
          amount: t.amount,
          type: t.type,
          description: t.description,
          accountId: t.accountId,
          recurringSourceId: String(t._id),
        });
        next = advance(next, t.recurring.frequency);
        guard += 1;
      }
      t.recurring.nextDate = next;
      await t.save();
    }

    if (toCreate.length) await Transaction.insertMany(toCreate);
    res.json({ generated: toCreate.length });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/transactions/anomalies
 * Flags recent expenses that are unusually large for their category, using a
 * simple, explainable rule: amount above (category mean + 2.5·std). Only
 * categories with enough history (>= 5 expenses) are considered. Returns the
 * flagged transactions with the category average for context.
 */
export async function listAnomalies(req, res, next) {
  try {
    const stats = await Transaction.aggregate([
      { $match: { userId: req.userId, type: "expense" } },
      {
        $group: {
          _id: "$category",
          avg: { $avg: "$amount" },
          std: { $stdDevPop: "$amount" },
          count: { $sum: 1 },
        },
      },
    ]);

    const threshold = {};
    const avgByCat = {};
    for (const s of stats) {
      avgByCat[s._id] = s.avg;
      if (s.count >= 5) threshold[s._id] = s.avg + 2.5 * (s.std || 0);
    }

    // Look back 120 days for recent unusual spend.
    const since = new Date();
    since.setDate(since.getDate() - 120);
    const recent = await Transaction.find({
      userId: req.userId,
      type: "expense",
      date: { $gte: since },
    }).sort("-date");

    const data = recent
      .filter((t) => threshold[t.category] && t.amount > threshold[t.category])
      .slice(0, 25)
      .map((t) => ({
        _id: t._id,
        date: t.date,
        category: t.category,
        amount: t.amount,
        description: t.description,
        accountId: t.accountId,
        categoryAvg: Math.round((avgByCat[t.category] || 0) * 100) / 100,
        timesAvg: Math.round((t.amount / (avgByCat[t.category] || 1)) * 10) / 10,
      }));

    res.json({ count: data.length, data });
  } catch (err) {
    next(err);
  }
}

/**
 * Category + monthly aggregates for the current user -- powers the dashboard
 * charts without making the frontend crunch raw transactions.
 */
export async function transactionSummary(req, res, next) {
  try {
    const userId = req.userId;

    const byCategory = await Transaction.aggregate([
      { $match: { userId, type: "expense" } },
      { $group: { _id: "$category", total: { $sum: "$amount" }, count: { $sum: 1 } } },
      { $sort: { total: -1 } },
    ]);

    const byMonth = await Transaction.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: { month: { $dateToString: { format: "%Y-%m", date: "$date" } }, type: "$type" },
          total: { $sum: "$amount" },
        },
      },
      { $sort: { "_id.month": 1 } },
    ]);

    // Reshape monthly into { month, income, expense } rows for recharts.
    const monthMap = {};
    for (const row of byMonth) {
      const m = row._id.month;
      monthMap[m] = monthMap[m] || { month: m, income: 0, expense: 0 };
      monthMap[m][row._id.type] = Math.round(row.total * 100) / 100;
    }

    res.json({
      byCategory: byCategory.map((c) => ({
        category: c._id,
        total: Math.round(c.total * 100) / 100,
        count: c.count,
      })),
      byMonth: Object.values(monthMap).sort((a, b) => a.month.localeCompare(b.month)),
    });
  } catch (err) {
    next(err);
  }
}
