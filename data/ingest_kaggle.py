"""
Ingest the real Kaggle "Daily Household Transactions" dataset into:

  1. data/clients/client_1..3.csv   -> 3 NON-IID partitions (disjoint time
     windows) that the federated-learning layer trains the global model on.
  2. data/demo_user_transactions.json -> ONE real user's full transaction
     history, seeded into Mongo (server/src/seed/seed.js) and used for that
     user's personal forecast.

Transformations
---------------
* Category  -> canonical set (features.py EXPENSE_CATEGORIES): the dataset's
  messy real categories are mapped down; the long tail falls into "other".
* Income/Expense -> type. "Transfer-Out" rows (internal transfers to savings /
  investments, not consumption) are DROPPED.
* Mode -> account (Cash / Bank / Credit Card / ...).
* Dates are SHIFTED forward so the history ends at TARGET_END (near "today"),
  preserving every interval -- makes a "next 30 days" forecast current while
  keeping the data real. Currency stays INR (the demo user's currency).

Stdlib only (no pandas) so it runs on any Python 3.8+.
Run:  python3 ingest_kaggle.py
"""

import csv
import json
import os
from collections import defaultdict
from datetime import date, datetime, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "Daily Household Transactions.csv")
CLIENTS_DIR = os.path.join(HERE, "clients")
DEMO_JSON = os.path.join(HERE, "demo_user_transactions.json")

# The most recent transaction is shifted to land on TODAY, so the history is
# current (month-to-date data in the current month for the Budgets page, and a
# meaningful "next 30 days" forecast) with no future-dated rows.
TARGET_END = date.today()

N_CLIENTS = 3
DEMO_USER_ID = "demo_user"

# ---- category mapping: real dataset category (lowercased) -> canonical -------
CATEGORY_MAP = {
    "food": "groceries",
    "transportation": "transport",
    "household": "utilities",
    "subscription": "subscriptions",
    "health": "health",
    "rent": "rent",
    "apparel": "shopping",
    "beauty": "shopping",
    "grooming": "shopping",
}
# Anything expense that isn't in the map falls here.
FALLBACK_EXPENSE = "other"

# Real categories that are savings / investments / internal transfers, NOT
# consumption -- dropped so they don't distort the spending forecast + budgets
# (same treatment as the "Transfer-Out" type). Matched case-insensitively; any
# category containing one of these tokens is dropped.
DROP_TOKENS = (
    "money transfer", "investment", "provident fund", "recurring deposit",
    "fixed deposit", "mutual fund", "cap fund", "share market", "equity",
    "dividend", "maturity", "life insurance", "interest",
)


def parse_date(raw: str):
    raw = (raw or "").strip().split(" ")[0]
    try:
        return datetime.strptime(raw, "%d/%m/%Y").date()
    except ValueError:
        return None


def parse_amount(raw: str):
    try:
        return round(abs(float(str(raw).replace(",", "").strip())), 2)
    except (ValueError, TypeError):
        return None


def load_rows():
    """Parse + clean the source CSV into normalized transaction dicts."""
    rows = []
    max_date = None
    with open(SRC, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            kind = (r.get("Income/Expense") or "").strip().lower()
            if kind not in ("expense", "income"):
                continue  # drop Transfer-Out + malformed
            d = parse_date(r.get("Date"))
            amt = parse_amount(r.get("Amount"))
            if d is None or amt is None or amt <= 0:
                continue

            raw_cat = (r.get("Category") or "").strip().lower()
            if kind == "income":
                category, typ = "income", "income"
            else:
                # Skip savings / investment / transfer categories (not spending).
                if any(tok in raw_cat for tok in DROP_TOKENS):
                    continue
                category = CATEGORY_MAP.get(raw_cat, FALLBACK_EXPENSE)
                typ = "expense"

            note = (r.get("Note") or "").strip() or (r.get("Subcategory") or "").strip()
            account = normalize_account(r.get("Mode"))

            rows.append({
                "date": d,
                "category": category,
                "amount": amt,
                "type": typ,
                "description": note,
                "account": account,
            })
            if max_date is None or d > max_date:
                max_date = d
    return rows, max_date


def normalize_account(mode: str):
    m = (mode or "").strip().lower()
    if "cash" in m:
        return "Cash"
    if "credit" in m:
        return "Credit Card"
    if "debit" in m:
        return "Debit Card"
    if "saving" in m or "bank" in m:
        return "Bank"
    return "Investments"


def month_key(d: date):
    return d.year * 12 + d.month


def main():
    rows, max_date = load_rows()
    if not rows:
        raise SystemExit(f"No usable rows parsed from {SRC}")

    # ---- shift all dates forward so max_date -> TARGET_END ----
    shift = (TARGET_END - max_date).days
    for r in rows:
        r["date"] = r["date"] + timedelta(days=shift)
    rows.sort(key=lambda r: r["date"])

    months = sorted({month_key(r["date"]) for r in rows})
    print(f"parsed {len(rows)} rows | {len(months)} months | "
          f"{rows[0]['date']} -> {rows[-1]['date']} (shifted {shift:+} days)")

    # ---- partition into N_CLIENTS non-IID windows by disjoint month ranges ----
    size = len(months) // N_CLIENTS
    window_of = {}
    for i, m in enumerate(months):
        window_of[m] = min(i // size, N_CLIENTS - 1) if size else 0

    os.makedirs(CLIENTS_DIR, exist_ok=True)
    client_rows = defaultdict(list)
    for r in rows:
        c = window_of[month_key(r["date"])] + 1  # 1-indexed
        client_rows[c].append(r)

    for c in range(1, N_CLIENTS + 1):
        path = os.path.join(CLIENTS_DIR, f"client_{c}.csv")
        with open(path, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["userId", "date", "category", "amount", "type", "description"])
            for r in client_rows[c]:
                w.writerow([f"client_{c}", r["date"].isoformat(), r["category"],
                            r["amount"], r["type"], r["description"]])
        cats = defaultdict(float)
        for r in client_rows[c]:
            if r["type"] == "expense":
                cats[r["category"]] += r["amount"]
        top = sorted(cats.items(), key=lambda kv: -kv[1])[:3]
        print(f"  client_{c}: {len(client_rows[c])} txns, top spend: "
              + ", ".join(f"{k} ₹{v:,.0f}" for k, v in top))

    # ---- demo user: the FULL history (JSON for the Node seed) ----
    demo = [{
        "userId": DEMO_USER_ID,
        "date": r["date"].isoformat(),
        "category": r["category"],
        "amount": r["amount"],
        "type": r["type"],
        "description": r["description"],
        "account": r["account"],
    } for r in rows]
    with open(DEMO_JSON, "w", encoding="utf-8") as f:
        json.dump(demo, f, indent=2)
    print(f"wrote {len(demo)} demo-user transactions -> {DEMO_JSON}")


if __name__ == "__main__":
    main()
