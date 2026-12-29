"""
Feature engineering for next-30-day spending forecasting.

Forecast decomposition (personalized federated model)
-----------------------------------------------------
    forecast = local_baseline  +  global_delta(trends)

  * local_baseline  = the client's own trailing-3-month average TOTAL expense.
    Computed from the client's own data only -> never leaves the device, and it
    carries the client's spending SCALE (a family's baseline is naturally large,
    a student's small). This is the "personalization layer".

  * global_delta    = output of the shared FedAvg model. It learns the pattern
    common to all clients: given how each category is TRENDING (this month vs.
    its recent average), how much will next month deviate from the baseline.

Why this split: within one client monthly spend is fairly stable, so a naive
global model just averages everyone's baseline into the grand mean and loses
per-client scale. Keeping the baseline local and federating only the *deltas*
fixes that -- and the deltas are what SHAP explains ("dining is trending up").

Feature set (per as-of month) -- the model's inputs, all human-meaningful:
    trend_<cat>  = this month's spend in <cat>  minus  its trailing-3-mo average
                   ( +ve => rising, -ve => falling )
"""

from __future__ import annotations

import numpy as np
import pandas as pd

EXPENSE_CATEGORIES = [
    "rent",
    "groceries",
    "dining",
    "utilities",
    "subscriptions",
    "transport",
    "health",
    "shopping",
    "other",
]

# The global model's inputs. SHAP reports back against these exact names.
FEATURE_COLUMNS = [f"trend_{c}" for c in EXPENSE_CATEGORIES]

CATEGORY_LABELS = {
    "rent": "rent/housing",
    "groceries": "groceries",
    "dining": "dining out",
    "utilities": "utilities",
    "subscriptions": "subscriptions",
    "transport": "transport",
    "health": "health",
    "shopping": "shopping",
    "other": "other spending",
}

TARGET_COLUMN = "target_delta"  # next-month total MINUS baseline-at-that-month


# --------------------------------------------------------------------------
# monthly tables
# --------------------------------------------------------------------------
def _to_frame(transactions: list[dict]) -> pd.DataFrame:
    df = pd.DataFrame(transactions)
    if df.empty:
        return df
    df["date"] = pd.to_datetime(df["date"])
    df["amount"] = pd.to_numeric(df["amount"])
    df["month"] = df["date"].dt.to_period("M")
    return df


def monthly_pivot(df: pd.DataFrame) -> pd.DataFrame:
    """Per-month spend per category, gap-filled, one row per month."""
    expenses = df[df["type"] == "expense"]
    pivot = expenses.pivot_table(
        index="month", columns="category", values="amount", aggfunc="sum", fill_value=0.0
    ).reindex(columns=EXPENSE_CATEGORIES, fill_value=0.0)
    if len(pivot):
        full_idx = pd.period_range(pivot.index.min(), pivot.index.max(), freq="M")
        pivot = pivot.reindex(full_idx, fill_value=0.0)
    return pivot.sort_index()


def _avg3(monthly: pd.DataFrame, i: int) -> pd.Series:
    """Trailing up-to-3-month average per category, ending at month i (incl)."""
    window = monthly.iloc[max(0, i - 2): i + 1]
    return window.mean()


def _trend_features(monthly: pd.DataFrame, i: int) -> dict:
    """trend_<cat> = current month minus its trailing-3-month average."""
    cur = monthly.iloc[i]
    avg = _avg3(monthly, i)
    return {f"trend_{c}": float(cur[c] - avg[c]) for c in EXPENSE_CATEGORIES}


def _baseline_at(monthly: pd.DataFrame, i: int) -> float:
    """Trailing-3-month average TOTAL expense ending at month i (the local
    personalization baseline)."""
    return float(_avg3(monthly, i).reindex(EXPENSE_CATEGORIES).sum())


# --------------------------------------------------------------------------
# public API
# --------------------------------------------------------------------------
def build_training_table(transactions: list[dict]) -> pd.DataFrame:
    """(trend features -> next-month delta-from-baseline) table for ONE user."""
    df = _to_frame(transactions)
    if df.empty:
        return pd.DataFrame(columns=FEATURE_COLUMNS + [TARGET_COLUMN])

    monthly = monthly_pivot(df)
    months = list(monthly.index)
    rows = []
    for i in range(len(months)):
        if i == 0:
            continue
        feat = _trend_features(monthly, i)
        baseline = _baseline_at(monthly, i)
        if i + 1 < len(months):
            nxt_total = float(monthly.iloc[i + 1].reindex(EXPENSE_CATEGORIES).sum())
            feat[TARGET_COLUMN] = nxt_total - baseline
        else:
            feat[TARGET_COLUMN] = np.nan
        rows.append(feat)

    table = pd.DataFrame(rows)
    return table[FEATURE_COLUMNS + [TARGET_COLUMN]]


def latest_feature_row(transactions: list[dict]) -> pd.DataFrame:
    """Trend features for the most recent month (model input for forecasting)."""
    df = _to_frame(transactions)
    if df.empty:
        return pd.DataFrame([{c: 0.0 for c in FEATURE_COLUMNS}])[list(FEATURE_COLUMNS)]
    monthly = monthly_pivot(df)
    feat = _trend_features(monthly, len(monthly) - 1)
    return pd.DataFrame([feat])[list(FEATURE_COLUMNS)]


def baseline_total(transactions: list[dict]) -> float:
    """The client's local baseline forecast (trailing-3-month avg total)."""
    df = _to_frame(transactions)
    if df.empty:
        return 0.0
    monthly = monthly_pivot(df)
    return _baseline_at(monthly, len(monthly) - 1)


def category_levels(transactions: list[dict]) -> dict:
    """Latest trailing-3-month average spend per category (recent LEVEL)."""
    df = _to_frame(transactions)
    if df.empty:
        return {c: 0.0 for c in EXPENSE_CATEGORIES}
    monthly = monthly_pivot(df)
    avg = _avg3(monthly, len(monthly) - 1)
    return {c: max(0.0, float(avg[c])) for c in EXPENSE_CATEGORIES}


def category_trends(transactions: list[dict]) -> dict:
    """Latest per-category trend ($ vs recent avg) -- for the explanation layer."""
    row = latest_feature_row(transactions).iloc[0]
    return {c: float(row[f"trend_{c}"]) for c in EXPENSE_CATEGORIES}


def category_share(transactions: list[dict]) -> dict:
    """Per-category share of recent spend -> split a total forecast per category."""
    levels = category_levels(transactions)
    grand = sum(levels.values()) or 1.0
    return {c: levels[c] / grand for c in EXPENSE_CATEGORIES}
