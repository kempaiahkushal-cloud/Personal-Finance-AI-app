"""
FastAPI ML microservice.

Endpoints:
  GET  /health   -> liveness + whether a global model is loaded
  POST /train    -> run one round of federated (FedAvg) training over the
                    3 client partitions; returns the per-client report
  POST /predict  -> forecast a user's next-30-day spending from their recent
                    transactions, using the aggregated GLOBAL model
                    (Phase 3 adds the SHAP `explanation` + featureImportances)

The global model is trained on startup so the service is immediately usable.
It is also persisted to models/global_model.json so restarts are fast and the
exact demo model is reproducible.
"""

from __future__ import annotations

import json
import os

from fastapi import FastAPI, HTTPException

from .features import (
    EXPENSE_CATEGORIES,
    baseline_total,
    category_share,
    latest_feature_row,
)
from .explain import build_explanation
from .federated import run_federated_training
from .model import ForecastModel
from .schemas import (
    FeatureContribution,
    PredictRequest,
    PredictResponse,
    TrainResponse,
)

MODEL_VERSION = "federated-global-v1"
HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.abspath(os.path.join(HERE, "..", "models", "global_model.json"))

app = FastAPI(title="Finance ML Service", version="1.0.0")

# In-memory global model + last training report.
STATE: dict = {"model": None, "report": None}


# --------------------------------------------------------------------------
# Training / persistence
# --------------------------------------------------------------------------
def _train_and_store(alpha: float = 5.0) -> dict:
    result = run_federated_training(alpha=alpha)
    STATE["model"] = result["global_model"]
    STATE["report"] = {
        "clients": result["clients"],
        "n_clients": result["n_clients"],
        "aggregation": result["aggregation"],
    }
    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
    with open(MODEL_PATH, "w") as f:
        json.dump(
            {"model": result["global_model"].to_dict(), "report": STATE["report"]},
            f,
            indent=2,
        )
    return STATE["report"]


def _load_or_train():
    if os.path.exists(MODEL_PATH):
        try:
            with open(MODEL_PATH) as f:
                saved = json.load(f)
            STATE["model"] = ForecastModel.from_dict(saved["model"])
            STATE["report"] = saved.get("report")
            return
        except Exception:
            pass  # fall through to fresh training
    _train_and_store()


@app.on_event("startup")
def startup():
    _load_or_train()


# --------------------------------------------------------------------------
# Endpoints
# --------------------------------------------------------------------------
@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "finance-ml",
        "modelLoaded": STATE["model"] is not None,
        "modelVersion": MODEL_VERSION,
    }


@app.post("/train", response_model=TrainResponse)
def train(alpha: float = 5.0):
    report = _train_and_store(alpha=alpha)
    return TrainResponse(
        status="trained",
        n_clients=report["n_clients"],
        aggregation=report["aggregation"],
        clients=report["clients"],
        modelVersion=MODEL_VERSION,
    )


@app.get("/model")
def model_info():
    """Expose the global model weights + client report -- powers the frontend's
    federated-learning visualization and is handy for the report."""
    if STATE["model"] is None:
        raise HTTPException(503, "model not trained")
    return {
        "modelVersion": MODEL_VERSION,
        "model": STATE["model"].to_dict(),
        "report": STATE["report"],
    }


@app.post("/predict", response_model=PredictResponse)
def predict(req: PredictRequest):
    model: ForecastModel = STATE["model"]
    if model is None:
        raise HTTPException(503, "model not trained")

    txns = [t.model_dump() for t in req.transactions]

    # Personalized federated forecast:  baseline (local) + delta (global model).
    baseline = baseline_total(txns)                       # local personalization
    feat_row = latest_feature_row(txns)                   # per-category trends
    delta = float(model.predict(feat_row.to_numpy(float))[0])  # shared FedAvg model
    total_pred = max(0.0, round(baseline + delta, 2))

    # Split the total into a per-category breakdown using the user's recent mix.
    shares = category_share(txns)
    breakdown = {c: round(total_pred * shares.get(c, 0.0), 2) for c in EXPENSE_CATEGORIES}

    # Explainability (Phase 3): exact linear SHAP on the delta model -> which
    # category trends push the forecast above/below the baseline, plus a
    # plain-language summary for the user.
    explanation, contribs, _base = build_explanation(model, txns, currency=req.currency)
    feature_importances = [
        FeatureContribution(
            feature=c["feature"],
            category=c["category"],
            value=round(c["value"], 2),
            shap=round(c["shap"], 2),
            direction=c["direction"],
        )
        for c in contribs
    ]

    return PredictResponse(
        userId=req.userId,
        horizonDays=req.horizonDays,
        prediction=total_pred,
        breakdown=breakdown,
        baseValue=round(baseline, 2),
        featureImportances=feature_importances,
        explanation=explanation,
        modelVersion=MODEL_VERSION,
    )
