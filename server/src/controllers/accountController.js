import Account from "../models/Account.js";
import Transaction from "../models/Transaction.js";

/**
 * GET /api/accounts
 * Each account with its current balance (opening + income − expense over the
 * transactions carrying its name), plus a combined total across all accounts.
 */
export async function listAccounts(req, res, next) {
  try {
    const accounts = await Account.find({ userId: req.userId }).sort("name");

    // Net movement per account name, split by type.
    const rows = await Transaction.aggregate([
      { $match: { userId: req.userId, accountId: { $ne: null } } },
      {
        $group: {
          _id: "$accountId",
          income: { $sum: { $cond: [{ $eq: ["$type", "income"] }, "$amount", 0] } },
          expense: { $sum: { $cond: [{ $eq: ["$type", "expense"] }, "$amount", 0] } },
          count: { $sum: 1 },
        },
      },
    ]);
    const byName = Object.fromEntries(rows.map((r) => [r._id, r]));

    const data = accounts.map((a) => {
      const m = byName[a.name] || { income: 0, expense: 0, count: 0 };
      const balance = Math.round((a.openingBalance + m.income - m.expense) * 100) / 100;
      return {
        _id: a._id,
        name: a.name,
        type: a.type,
        color: a.color,
        openingBalance: a.openingBalance,
        income: Math.round(m.income * 100) / 100,
        expense: Math.round(m.expense * 100) / 100,
        txnCount: m.count,
        balance,
      };
    });

    const combined = Math.round(data.reduce((s, a) => s + a.balance, 0) * 100) / 100;
    res.json({ count: data.length, combined, data });
  } catch (err) {
    next(err);
  }
}

/** POST /api/accounts  { name, type?, openingBalance?, color? } */
export async function createAccount(req, res, next) {
  try {
    const { name, type, openingBalance, color } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });
    const account = await Account.create({
      userId: req.userId,
      name: String(name).trim(),
      type: type || "bank",
      openingBalance: Number(openingBalance) || 0,
      color: color || "#38BDF8",
    });
    res.status(201).json(account);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "Account already exists" });
    next(err);
  }
}

/** PUT /api/accounts/:id */
export async function updateAccount(req, res, next) {
  try {
    const { userId: _ignored, ...body } = req.body;
    const account = await Account.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      body,
      { new: true, runValidators: true }
    );
    if (!account) return res.status(404).json({ error: "Account not found" });
    res.json(account);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/accounts/:id — refuses if transactions still reference it, so a
 * user doesn't orphan history by accident.
 */
export async function deleteAccount(req, res, next) {
  try {
    const account = await Account.findOne({ _id: req.params.id, userId: req.userId });
    if (!account) return res.status(404).json({ error: "Account not found" });
    const inUse = await Transaction.countDocuments({ userId: req.userId, accountId: account.name });
    if (inUse > 0) {
      return res.status(409).json({ error: `${inUse} transaction(s) still use this account` });
    }
    await account.deleteOne();
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
}
