"""Pydantic request/response models for the ML service."""

from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


class TransactionIn(BaseModel):
    userId: str
    date: str  # ISO date string
    category: str
    amount: float
    type: str  # "income" | "expense"
    description: str = ""


class PredictRequest(BaseModel):
    userId: str
    # The user's recent transactions. The Node server sends these from Mongo;
    # the ML service never persists them (privacy-preserving inference).
    transactions: list[TransactionIn] = Field(default_factory=list)
    horizonDays: int = 30
    currency: str = "USD"  # display currency for the plain-language explanation


class FeatureContribution(BaseModel):
    feature: str           # e.g. "trend_dining"
    category: str          # e.g. "dining"
    value: float           # raw $ trend (this month vs the category's 3-mo avg)
    shap: float            # signed $ contribution to the forecast
    direction: str         # "increases" | "decreases"


class PredictResponse(BaseModel):
    userId: str
    horizonDays: int
    prediction: float                      # forecast total spend, next 30 days
    breakdown: dict[str, float]            # per-category forecast
    baseValue: float                       # SHAP base (expected prediction)
    featureImportances: list[FeatureContribution]
    explanation: str                       # plain-language (filled in Phase 3)
    modelVersion: str


class TrainResponse(BaseModel):
    status: str
    n_clients: int
    aggregation: str
    clients: list[dict]
    modelVersion: str
