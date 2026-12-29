"""
Per-client forecasting model + the pieces FedAvg averages.

The model predicts the DELTA from a client's local baseline (see features.py):

        delta = X @ coef + intercept

where X are the per-category *dollar* trends. Two deliberate choices make the
SHAP explanations trustworthy and intuitive:

  * NO standardization -- we fit on raw dollar trends, so each coefficient is a
    pure "$ of next-month change per $ of this-month trend" ratio. That ratio is
    comparable across clients (renter/family/student), which is exactly what
    lets FedAvg average the coefficients meaningfully. It also makes SHAP
    contributions dollar-proportional: a big-dollar category move outweighs a
    tiny one, instead of a volatile-but-trivial category dominating.

  * NON-NEGATIVE coefficients (Ridge(positive=True)) -- a category spending MORE
    this month can only push next month's forecast up or leave it flat, never
    down. This guarantees the SHAP sign matches the category's actual movement,
    so "dining is up" never explains a downward forecast.

For SHAP we also carry `background_mean` = the training-set mean of each feature.
Linear SHAP is exact against that background:  phi_j = coef_j*(x_j - bg_j).
"""

from __future__ import annotations

import numpy as np
from sklearn.linear_model import Ridge

from .features import FEATURE_COLUMNS, TARGET_COLUMN, build_training_table

N_FEATURES = len(FEATURE_COLUMNS)


class ForecastModel:
    """Linear delta-forecaster with an explicit, averageable weight vector."""

    def __init__(self, coef=None, intercept=0.0, background_mean=None):
        self.coef = np.zeros(N_FEATURES) if coef is None else np.asarray(coef, float)
        self.intercept = float(intercept)
        # Training-set feature means -> SHAP background (E[x]).
        self.background_mean = (
            np.zeros(N_FEATURES) if background_mean is None else np.asarray(background_mean, float)
        )

    def predict(self, X):
        return np.asarray(X, float) @ self.coef + self.intercept

    def to_dict(self):
        return {
            "coef": self.coef.tolist(),
            "intercept": self.intercept,
            "background_mean": self.background_mean.tolist(),
            "features": list(FEATURE_COLUMNS),
        }

    @classmethod
    def from_dict(cls, d):
        return cls(
            coef=d["coef"],
            intercept=d["intercept"],
            background_mean=d.get("background_mean"),
        )


def train_local_model(transactions: list[dict], alpha: float = 5.0):
    """
    Train ONE client's local model on ITS OWN transactions only.
    Returns (ForecastModel, n_samples). n_samples weights the client in FedAvg.

    Model: a single non-negative "spending persistence" factor k.
        next_month_delta = k * (sum of this month's per-category trends) + b
    i.e. how much this month ran above/below the client's category averages
    carries over to next month, scaled by k. This is deliberately a 1-parameter
    model: with only ~10 monthly samples per client, fitting 6 independent
    per-category weights overfits badly (a trivial low-variance category can
    grab a huge coefficient). One shared factor is robust, and because it acts
    on raw dollar trends, each category's SHAP contribution is proportional to
    its own dollar move -- intuitive and honest. The equal-per-category coef
    vector keeps exact per-category SHAP downstream.
    """
    table = build_training_table(transactions)
    table = table.dropna(subset=[TARGET_COLUMN])
    if table.empty:
        return ForecastModel(), 0

    X = table[list(FEATURE_COLUMNS)].to_numpy(float)
    y = table[TARGET_COLUMN].to_numpy(float)

    # Collapse the per-category trends to their sum, fit one non-negative slope.
    total_trend = X.sum(axis=1, keepdims=True)
    reg = Ridge(alpha=alpha, positive=True)
    reg.fit(total_trend, y)
    k = float(reg.coef_[0])

    # Broadcast the single factor to all categories -> equal coefficients.
    coef = np.full(N_FEATURES, k)
    return (
        ForecastModel(coef=coef, intercept=float(reg.intercept_), background_mean=X.mean(axis=0)),
        len(y),
    )
