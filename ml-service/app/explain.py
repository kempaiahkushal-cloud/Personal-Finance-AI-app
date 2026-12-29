"""
Explainability (XAI) layer -- exact SHAP for the linear delta model.

For a linear model  f(x) = intercept + sum_j coef_j * x_std_j  (x_std = the
standardized feature), the Shapley value of feature j under interventional
feature perturbation has an exact closed form:

        phi_j = coef_j * ( x_std_j  -  E[x_std_j] )

Because our features are standardized using the training mean, E[x_std_j] = 0,
so phi_j = coef_j * x_std_j and:

        f(x) = base_value + sum_j phi_j          (base_value = intercept)

This is exactly what shap.LinearExplainer(model, masker=Independent) returns --
we compute it directly, so there is no numba/LLVM dependency (see requirements
note). Each phi_j is in DOLLARS: the contribution of category j's *trend* to how
far next month's spending deviates from the client's baseline.

The plain-language layer turns the largest contributions into a sentence a
non-technical user can act on -- the "transparency" pillar from the paper.
"""

from __future__ import annotations

import numpy as np

from .features import (
    CATEGORY_LABELS,
    EXPENSE_CATEGORIES,
    FEATURE_COLUMNS,
    category_levels,
    category_trends,
    latest_feature_row,
)
from .model import ForecastModel

# Dollar threshold below which a trend/deviation is treated as "flat" (noise).
FLAT_THRESHOLD = 25.0

# Currency symbols for the plain-language explanation (the numeric contributions
# are currency-agnostic; only the display symbol changes).
CURRENCY_SYMBOLS = {
    "USD": "$", "INR": "₹", "EUR": "€", "GBP": "£",
    "JPY": "¥", "AUD": "A$", "CAD": "C$",
}


def linear_shap(model: ForecastModel, x_row: np.ndarray):
    """
    Exact SHAP for one prediction (interventional, background = training mean):
        phi_j     = coef_j * (x_j - bg_j)
        base_value = intercept + coef . bg          (= E[f(x)] over training)
    so that  f(x) = base_value + sum_j phi_j  holds exactly.

    Returns (base_value, contributions); contributions is a list of dicts:
    {feature, category, value (raw $ trend), shap ($), direction}.
    """
    x = np.asarray(x_row, float).ravel()
    bg = model.background_mean
    phi = model.coef * (x - bg)                 # dollar contribution per feature
    base_value = float(model.intercept + model.coef @ bg)

    contribs = []
    for j, feat in enumerate(FEATURE_COLUMNS):
        category = feat.replace("trend_", "")
        contribs.append(
            {
                "feature": feat,
                "category": category,
                "value": float(x[j]),           # raw $ trend (interpretable)
                "shap": float(phi[j]),          # signed $ contribution
                "direction": "increases" if phi[j] >= 0 else "decreases",
            }
        )
    # Most influential first.
    contribs.sort(key=lambda c: abs(c["shap"]), reverse=True)
    return base_value, contribs


def _fmt(amount: float, symbol: str = "$") -> str:
    return f"{symbol}{abs(amount):,.0f}"


def build_explanation(model: ForecastModel, transactions: list[dict], currency: str = "USD"):
    """
    Produce (explanation_text, feature_importances, base_value) for a user.

    feature_importances is the SHAP list (already sorted, most influential first)
    suitable for the frontend XAI panel. `currency` only sets the display symbol.
    """
    sym = CURRENCY_SYMBOLS.get((currency or "USD").upper(), "$")
    x_row = latest_feature_row(transactions).to_numpy(float)
    base_value, contribs = linear_shap(model, x_row)

    # Total delta = how far next month is expected to deviate from the baseline
    # (= model.predict for this row). base_value folds in the average deviation.
    delta = sum(c["shap"] for c in contribs) + base_value
    going_up = delta >= 0
    levels = category_levels(transactions)
    trends = category_trends(transactions)

    # Only narrate drivers whose contribution AGREES with the net direction, so
    # the sentence never says "higher... because X eased off". (coef >= 0, so a
    # driver's SHAP sign matches whether that category is above/below its usual.)
    agreeing = [
        c for c in contribs
        if abs(c["shap"]) >= FLAT_THRESHOLD and (c["shap"] >= 0) == going_up
    ]
    top = agreeing[:2]

    def driver_phrase(c):
        cat = c["category"]
        label = CATEGORY_LABELS.get(cat, cat)
        raw = trends.get(cat, 0.0)          # this month's $ move vs its 3-mo avg
        avg = levels.get(cat, 0.0)
        pct = (raw / avg * 100.0) if avg > 1 else 0.0
        verb = "running higher than usual" if c["shap"] >= 0 else "running lower than usual"
        if abs(pct) >= 5:
            return f"{label} is {verb} ({'+' if raw >= 0 else '-'}{_fmt(raw, sym)}, {abs(pct):.0f}%)"
        return f"{label} is {verb} ({'+' if raw >= 0 else '-'}{_fmt(raw, sym)})"

    # --- assemble the sentence ---
    if not top or abs(delta) < FLAT_THRESHOLD:
        text = (
            "Next month looks steady — your spending is tracking close to your "
            "recent 3-month average, with no category moving sharply."
        )
    else:
        lead = (
            f"We expect next month to run about {_fmt(delta, sym)} "
            f"{'above' if going_up else 'below'} your recent average"
        )
        drivers = ", and ".join(driver_phrase(c) for c in top)
        text = f"{lead}, mainly because {drivers}."

    return text, contribs, base_value
