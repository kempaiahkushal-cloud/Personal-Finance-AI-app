import Category from "../models/Category.js";

// Default categories + their colors (mirrors the frontend design tokens).
export const DEFAULT_CATEGORY_DEFS = [
  { name: "income", type: "income", color: "#34D399" },
  { name: "rent", type: "expense", color: "#8B5CF6" },
  { name: "groceries", type: "expense", color: "#34D399" },
  { name: "dining", type: "expense", color: "#F59E0B" },
  { name: "utilities", type: "expense", color: "#38BDF8" },
  { name: "subscriptions", type: "expense", color: "#F472B6" },
  { name: "transport", type: "expense", color: "#FB923C" },
  { name: "health", type: "expense", color: "#2DD4BF" },
  { name: "shopping", type: "expense", color: "#A78BFA" },
  { name: "other", type: "expense", color: "#94A3B8" },
];

/** Seed the default category set for a user (idempotent). */
export async function seedDefaultCategories(userId) {
  const docs = DEFAULT_CATEGORY_DEFS.map((c) => ({ ...c, userId, isDefault: true }));
  // insertMany with ordered:false so a re-run doesn't blow up on the unique index.
  try {
    await Category.insertMany(docs, { ordered: false });
  } catch (err) {
    if (err.code !== 11000) throw err; // ignore dup-key on re-seed
  }
}

/** GET /api/categories — the user's categories. */
export async function listCategories(req, res, next) {
  try {
    const cats = await Category.find({ userId: req.userId }).sort("type name");
    res.json({ count: cats.length, data: cats });
  } catch (err) {
    next(err);
  }
}

/** POST /api/categories  body: { name, type?, color? } */
export async function createCategory(req, res, next) {
  try {
    const { name, type = "expense", color } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });
    const cat = await Category.create({
      userId: req.userId,
      name: String(name).trim().toLowerCase(),
      type,
      color: color || "#94A3B8",
      isDefault: false,
    });
    res.status(201).json(cat);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "Category already exists" });
    next(err);
  }
}

/** DELETE /api/categories/:id — custom categories only. */
export async function deleteCategory(req, res, next) {
  try {
    const cat = await Category.findOne({ _id: req.params.id, userId: req.userId });
    if (!cat) return res.status(404).json({ error: "Category not found" });
    if (cat.isDefault) {
      return res.status(400).json({ error: "Default categories cannot be deleted" });
    }
    await cat.deleteOne();
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
}
