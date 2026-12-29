"""
Synthetic personal-finance transaction generator.

Produces a realistic, *non-IID* dataset for 3 simulated users ("clients") over
~9 months. Non-IID is the whole point for the federated-learning demo: each
client has a deliberately different spending "personality" (income level,
category mix, volatility), so a single global model has to reconcile genuinely
different local distributions -- exactly the setting FedAvg is designed for.

Outputs (all written next to this script):
    transactions_all.csv / .json   -> every transaction, all users (for Mongo seed)
    clients/client_1.csv ..3.csv   -> per-client partitions (for the FL step)

Each transaction row:
    userId, date, category, amount, type, description
      - type = "income" (positive inflow) or "expense" (outflow, amount > 0)
      - amount is always stored positive; `type` carries the sign meaning.

Run:  python generate_data.py
No third-party deps -- stdlib only, so it runs on any Python (3.8+).
"""

import csv
import json
import os
import random
from datetime import date, timedelta

# Deterministic output so the demo is reproducible across runs / machines.
random.seed(42)

HERE = os.path.dirname(os.path.abspath(__file__))
CLIENTS_DIR = os.path.join(HERE, "clients")

# ~12 months ending "today-ish". Fixed end date keeps output stable.
# 12 months gives each client enough monthly rows to train a stable forecaster
# (the model needs several as-of months; see ml-service/app/features.py).
END_DATE = date(2026, 8, 31)
MONTHS = 12
START_DATE = END_DATE - timedelta(days=MONTHS * 30)

# ---------------------------------------------------------------------------
# Client "personalities". Each is a different spending distribution => non-IID.
# amounts are (mean, stddev) in local currency units.
# `freq_per_month` is the expected number of transactions/month for a category.
# ---------------------------------------------------------------------------
CLIENT_PROFILES = {
    "user_1": {
        "label": "Young urban renter (high rent, lots of dining/subscriptions)",
        "monthly_income": (4200, 150),
        "income_desc": "Salary - TechCorp",
        "categories": {
            "rent":          {"amount": (1500, 0),   "freq_per_month": 1, "recurring": True,  "desc": "Apartment rent"},
            "groceries":     {"amount": (55, 20),    "freq_per_month": 8,  "desc": "Grocery store"},
            "dining":        {"amount": (35, 18),    "freq_per_month": 12, "desc": "Restaurant / takeout"},
            "utilities":     {"amount": (110, 25),   "freq_per_month": 2,  "desc": "Electric / water / internet"},
            "subscriptions": {"amount": (14, 6),     "freq_per_month": 5,  "desc": "Streaming / SaaS"},
            "transport":     {"amount": (40, 15),    "freq_per_month": 6,  "desc": "Rideshare / transit"},
        },
    },
    "user_2": {
        "label": "Family / homeowner (mortgage, heavy groceries, low dining)",
        "monthly_income": (6800, 300),
        "income_desc": "Salary - Regional Health",
        "categories": {
            "rent":          {"amount": (2100, 0),   "freq_per_month": 1, "recurring": True,  "desc": "Mortgage payment"},
            "groceries":     {"amount": (120, 40),   "freq_per_month": 14, "desc": "Family groceries"},
            "dining":        {"amount": (60, 25),    "freq_per_month": 3,  "desc": "Family dinner out"},
            "utilities":     {"amount": (240, 50),   "freq_per_month": 3,  "desc": "Home utilities"},
            "subscriptions": {"amount": (18, 8),     "freq_per_month": 3,  "desc": "Streaming / apps"},
            "transport":     {"amount": (65, 30),    "freq_per_month": 8,  "desc": "Fuel / car"},
        },
    },
    "user_3": {
        "label": "Student (low irregular income, tight budget, spiky transport)",
        "monthly_income": (1400, 400),   # high variance: part-time + stipend
        "income_desc": "Part-time + stipend",
        "categories": {
            "rent":          {"amount": (650, 0),    "freq_per_month": 1, "recurring": True,  "desc": "Shared room rent"},
            "groceries":     {"amount": (30, 12),    "freq_per_month": 6,  "desc": "Groceries"},
            "dining":        {"amount": (16, 9),     "freq_per_month": 9,  "desc": "Campus food / takeout"},
            "utilities":     {"amount": (45, 15),    "freq_per_month": 1,  "desc": "Utilities share"},
            "subscriptions": {"amount": (10, 3),     "freq_per_month": 2,  "desc": "Student subscriptions"},
            "transport":     {"amount": (25, 20),    "freq_per_month": 10, "desc": "Bus / bike / occasional trip"},
        },
    },
}


def _clamp_amount(mean, sd, floor=1.0):
    """Gaussian draw, clamped positive and rounded to cents."""
    val = random.gauss(mean, sd)
    return round(max(floor, val), 2)


def _month_range(start, end):
    """Yield the first day of each month spanned by [start, end]."""
    y, m = start.year, start.month
    while date(y, m, 1) <= end:
        yield date(y, m, 1)
        m += 1
        if m > 12:
            m = 1
            y += 1


def generate_for_user(user_id, profile):
    """Return a list of transaction dicts for one simulated user."""
    rows = []
    for month_start in _month_range(START_DATE, END_DATE):
        # --- monthly income, paid on the 1st ---
        inc_mean, inc_sd = profile["monthly_income"]
        rows.append({
            "userId": user_id,
            "date": month_start.isoformat(),
            "category": "income",
            "amount": _clamp_amount(inc_mean, inc_sd),
            "type": "income",
            "description": profile["income_desc"],
        })

        # --- expenses per category, spread through the month ---
        for cat, cfg in profile["categories"].items():
            freq = cfg["freq_per_month"]
            if cfg.get("recurring"):
                # Fixed monthly bill (e.g. rent): occurs exactly once, every month.
                n = 1
            else:
                # Variable spending: count varies around the expected frequency,
                # but with tight-enough variance that near-monthly categories
                # (freq ~1) don't randomly drop to zero.
                n = max(0, round(random.gauss(freq, max(0.5, freq * 0.35))))
            for _ in range(n):
                day_offset = random.randint(0, 27)
                txn_date = month_start + timedelta(days=day_offset)
                if txn_date > END_DATE:
                    continue
                mean, sd = cfg["amount"]
                rows.append({
                    "userId": user_id,
                    "date": txn_date.isoformat(),
                    "category": cat,
                    "amount": _clamp_amount(mean, sd),
                    "type": "expense",
                    "description": cfg["desc"],
                })

    # A few injected anomalies (used later in Phase 5 alerting): rare big spikes.
    _inject_anomalies(user_id, profile, rows)

    rows.sort(key=lambda r: r["date"])
    return rows


def _inject_anomalies(user_id, profile, rows):
    """Add 2-3 unusual transactions per user for the anomaly-detection demo."""
    anomalies = [
        {"category": "dining",    "mult": 8,  "desc": "Large group dinner (anomaly)"},
        {"category": "transport", "mult": 12, "desc": "Emergency flight (anomaly)"},
    ]
    for a in anomalies:
        cfg = profile["categories"][a["category"]]
        mean = cfg["amount"][0]
        day = START_DATE + timedelta(days=random.randint(30, MONTHS * 30 - 30))
        if day > END_DATE:
            day = END_DATE
        rows.append({
            "userId": user_id,
            "date": day.isoformat(),
            "category": a["category"],
            "amount": round(mean * a["mult"], 2),
            "type": "expense",
            "description": a["desc"],
        })


def write_csv(path, rows):
    fields = ["userId", "date", "category", "amount", "type", "description"]
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)


def main():
    os.makedirs(CLIENTS_DIR, exist_ok=True)

    all_rows = []
    summary = []
    for i, (user_id, profile) in enumerate(CLIENT_PROFILES.items(), start=1):
        rows = generate_for_user(user_id, profile)
        all_rows.extend(rows)

        # Per-client partition -> this is the federated split.
        client_path = os.path.join(CLIENTS_DIR, f"client_{i}.csv")
        write_csv(client_path, rows)

        income = sum(r["amount"] for r in rows if r["type"] == "income")
        expense = sum(r["amount"] for r in rows if r["type"] == "expense")
        summary.append({
            "client": f"client_{i}",
            "userId": user_id,
            "label": profile["label"],
            "transactions": len(rows),
            "total_income": round(income, 2),
            "total_expense": round(expense, 2),
            "net": round(income - expense, 2),
        })

    # Combined dataset for the Mongo seed step.
    write_csv(os.path.join(HERE, "transactions_all.csv"), all_rows)
    with open(os.path.join(HERE, "transactions_all.json"), "w") as f:
        json.dump(all_rows, f, indent=2)

    # Human-readable summary so you can eyeball the non-IID split.
    with open(os.path.join(HERE, "summary.json"), "w") as f:
        json.dump(summary, f, indent=2)

    print(f"Generated {len(all_rows)} transactions across {len(CLIENT_PROFILES)} clients.\n")
    for s in summary:
        print(f"  {s['client']} ({s['userId']}): {s['transactions']} txns | "
              f"income {s['total_income']:>9.2f} | expense {s['total_expense']:>9.2f} | "
              f"net {s['net']:>9.2f}")
        print(f"      profile: {s['label']}")
    print(f"\nWrote: transactions_all.csv/json, summary.json, clients/client_1..3.csv")


if __name__ == "__main__":
    main()
