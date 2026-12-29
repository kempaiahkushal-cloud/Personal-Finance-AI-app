"""
Federated-learning simulation: FedAvg over the 3 client partitions.

This is the privacy story of the whole project, so the code is written to make
the guarantee visible:

  * Each client loads ONLY its own partition file (data/clients/client_i.csv).
    Raw transactions never leave that scope -- there is no step where one
    client's rows are read alongside another's for training.
  * Every client trains a local ForecastModel on its own data.
  * The server receives ONLY model weight vectors (coef + intercept), never
    rows, and averages them weighted by each client's sample count -- this is
    McMahan et al.'s FedAvg.

Demo simplification (call this out in the report): the shared StandardScaler
(mean/scale) is fit from pooled feature *summary statistics*. In a real system
those statistics would themselves be computed via secure aggregation. We treat
that as out of scope, consistent with the paper listing secure aggregation /
homomorphic encryption as future work.
"""

from __future__ import annotations

import csv
import os

import numpy as np

from .model import ForecastModel, train_local_model

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_CLIENTS_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "data", "clients"))


def load_client_transactions(client_file: str) -> list[dict]:
    """Read one client partition CSV into a list of txn dicts (that client's
    data locality -- nothing else is read here)."""
    rows = []
    with open(client_file, newline="") as f:
        for r in csv.DictReader(f):
            rows.append(
                {
                    "userId": r["userId"],
                    "date": r["date"],
                    "category": r["category"],
                    "amount": float(r["amount"]),
                    "type": r["type"],
                    "description": r.get("description", ""),
                }
            )
    return rows


def discover_client_files() -> list[str]:
    files = sorted(
        os.path.join(DATA_CLIENTS_DIR, f)
        for f in os.listdir(DATA_CLIENTS_DIR)
        if f.startswith("client_") and f.endswith(".csv")
    )
    return files


def fedavg(models_and_counts: list[tuple[ForecastModel, int]]) -> ForecastModel:
    """
    Weighted average of client weight vectors -> global model.
    weight_g = sum_i (n_i * weight_i) / sum_i n_i     (McMahan et al. FedAvg)

    We average the coefficients, the intercept, and the SHAP background mean
    (each a per-client statistic); the sample-weighted average of per-client
    feature means is the global feature mean.
    """
    total_n = sum(n for _, n in models_and_counts) or 1
    template = models_and_counts[0][0]

    coef = np.zeros_like(template.coef)
    intercept = 0.0
    background_mean = np.zeros_like(template.background_mean)
    for model, n in models_and_counts:
        w = n / total_n
        coef += w * model.coef
        intercept += w * model.intercept
        background_mean += w * model.background_mean

    return ForecastModel(coef=coef, intercept=intercept, background_mean=background_mean)


def run_federated_training(alpha: float = 5.0) -> dict:
    """
    Orchestrate one round of federated training across all client partitions.

    Returns a dict with the global model + a per-client report (for the demo's
    'federated' visualization and for the report write-up).
    """
    client_files = discover_client_files()
    if not client_files:
        raise FileNotFoundError(
            f"No client partitions in {DATA_CLIENTS_DIR}. "
            "Run: cd data && python3 generate_data.py"
        )

    # Each client trains locally on its OWN data only (data locality).
    client_report = []
    models_and_counts = []
    for cf in client_files:
        tx = load_client_transactions(cf)
        local, n = train_local_model(tx, alpha=alpha)
        models_and_counts.append((local, n))
        client_report.append(
            {
                "client": os.path.basename(cf).replace(".csv", ""),
                "userId": tx[0]["userId"] if tx else None,
                "n_train_samples": n,
                "n_transactions": len(tx),
            }
        )

    # 3) Server aggregates weights via FedAvg -> global model.
    global_model = fedavg(models_and_counts)

    return {
        "global_model": global_model,
        "clients": client_report,
        "n_clients": len(client_files),
        "aggregation": "FedAvg (sample-weighted mean of local weight vectors)",
    }
