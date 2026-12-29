# FinanceAI — Capstone Report Sections

---

## 1. Abstract

Personal-finance apps must learn from many users to predict well, yet financial
data is too sensitive to pool centrally — and the models that predict are
usually opaque.

**FinanceAI** solves both: **Federated Learning** for privacy, **Explainable AI**
for transparency.

- Implements **FedAvg** over **3 non-IID client partitions** from a real public dataset.
- Each client trains locally; only **weight vectors** reach the server — never raw rows.
- Forecast is split: `forecast = local_baseline + global_delta`.
- Baseline stays on-device, preserving each user's spending scale.
- Global model contributes only the trend-driven deviation.
- Every forecast carries an **exact SHAP** decomposition: `φⱼ = coefⱼ·(xⱼ − E[xⱼ])`.
- Additivity holds exactly — `forecast = base_value + Σφⱼ`.
- Contributions are in currency units, per named category.
- A natural-language layer explains *why*, not just *what*.
- Built as a full app: auth, accounts, budgets, goals, recurring entries, anomaly alerts, export.

Privacy and transparency are shown to be design properties, not trade-offs.

**Keywords:** Federated Learning, FedAvg, Explainable AI, SHAP, Privacy-Preserving ML,
Expense Forecasting, Non-IID Data.

---

## 2. Objectives

**Primary**

1. Train a shared model without centralising raw data — only weights leave a client.
2. Keep per-user personalisation under one global model via baseline/delta split.
3. Attach an exact, additive SHAP explanation to every prediction.
4. Translate explanations into plain language a non-technical user can act on.
5. Deliver a complete finance app, not a model demo.

**Secondary**

6. Enforce strict user isolation — ownership from the JWT, never the request body.
7. Ground training and demo data in a real public dataset.
8. Constrain coefficients non-negative so explanation signs stay honest.
9. Separate the ML service so FL and XAI logic can be verified in isolation.

---

## 3. Methodology

### 3.1 Dataset & partitioning
- Source: Kaggle *prasad22/daily-transactions-dataset* (real household records).
- `ingest_kaggle.py` normalises records into **9 canonical categories**.
- Split into **3 non-IID partitions**: 372 / 654 / 1,099 transactions.
- Partitions are deliberately unequal to force genuine client heterogeneity.
- A separate slice seeds the demo user — training and user data stay disjoint.

### 3.2 Feature engineering
- Transactions aggregated into a month × category pivot, gap-filled.
- **Trend feature:** `trend_c = this month's spend in c − its trailing 3-month average`.
- Positive = rising. These 9 values are the model input.
- Names are human-meaningful, so SHAP reports back interpretable labels.
- **Local baseline:** trailing 3-month average of *total* expense (personalisation term).
- **Target:** next month's total − current baseline (the delta).

### 3.3 Forecast decomposition
```
forecast = local_baseline + global_delta(trends)
```
- Monthly spend is stable within a client; absolute totals would collapse to a population mean.
- Keeping baseline local preserves scale; federating only deltas keeps the model shareable.
- Deltas are also the quantity SHAP can explain meaningfully.

### 3.4 Local model
`delta = X · coef + intercept`

Three deliberate choices:
- **No standardisation** — fitted on raw monetary trends, so each coefficient is a pure
  currency-per-currency ratio, comparable across clients and averageable under FedAvg.
  Also makes SHAP proportional to real monetary movement.
- **Non-negative coefficients** (`Ridge(alpha=5, positive=True)`) — a category spending
  more can only push the forecast up or leave it flat, never down. SHAP signs stay truthful.
- **Single persistence factor** — only ~13 monthly samples per client, so 9 independent
  weights would overfit. Trends are summed, one non-negative slope *k* fitted, then
  broadcast across all 9. Equal coefficients still give exact per-category SHAP.

### 3.5 Federated aggregation (FedAvg)
1. Each client reads **only its own partition** and trains locally.
2. Returns weights (coef, intercept, feature means) + sample count. No rows transmitted.
3. Server computes a sample-weighted mean: `w_global = Σᵢ(nᵢ·wᵢ) / Σᵢnᵢ`.

- Data locality is structural — no code path reads two clients' rows together.
- Persisted to `ml-service/models/global_model.json`.
- Current build: *k* ≈ 0.0566, intercept ≈ −2,980.93, 3 clients × 13 samples.

### 3.6 Explainability (SHAP)
- Linear models have a closed-form Shapley value:
  `φⱼ = coefⱼ·(xⱼ − E[xⱼ])`, `base_value = intercept + coef·E[x]`.
- So `f(x) = base_value + Σφⱼ` holds **exactly** — the efficiency axiom.
- Computed analytically: identical to `shap.LinearExplainer`, no sampling, no heavy dependency.
- Background `E[x]` is itself federated — the FedAvg of client feature means.
- Each `φⱼ` is in currency units, ranked by magnitude; sub-threshold moves read as flat.
- A natural-language generator turns the top contributions into an actionable sentence.
- A separate statistical layer flags anomalies — expenses unusually large for their category.

### 3.7 Application layer
- ML service exposes 4 endpoints: `/health`, `/train`, `/model`, `/predict`.
- Server: bcrypt password hashing + JWT bearer tokens.
- Ownership derived server-side from the token, never the request body.
- Server owns all CRUD; proxies forecasts, enriched with the user's own history.
- Client renders dashboard, forecast, and a dedicated XAI panel.

---

## 4. System Architecture

### 4.1 Overview — three tiers

```
┌──────────────────────┐   HTTP   ┌──────────────────────┐   HTTP   ┌──────────────────────┐
│  PRESENTATION        │ ───────▶ │  APPLICATION         │ ───────▶ │  ML SERVICE          │
│  React 19 + Vite     │ ◀─────── │  Express 4 + Node    │ ◀─────── │  FastAPI + Uvicorn   │
│                      │   JWT    │                      │  SHAP +  │                      │
│ • Auth               │          │ • JWT + bcrypt       │ forecast │ • FedAvg             │
│ • Dashboard, charts  │          │ • User-scoped CRUD   │          │ • Local training     │
│ • Transactions       │          │ • Budgets/goals/accts│          │ • Feature pipeline   │
│ • Accounts           │          │ • Forecast proxy     │          │ • Exact linear SHAP  │
│ • Budgets, Goals     │          │ • Insight storage    │          │ • Anomaly detection  │
│ • XAI panel          │          │                      │          │ • NL explanation     │
└──────────────────────┘          └──────────┬───────────┘          └──────────┬───────────┘
                                        Mongoose                          file read
                                             ▼                                 ▼
                                  ┌──────────────────────┐      ┌──────────────────────────┐
                                  │      MongoDB         │      │ client_1/2/3.csv (non-IID)│
                                  │ users, transactions, │      │ global_model.json         │
                                  │ accounts, budgets,   │      └──────────────────────────┘
                                  │ goals, categories    │
                                  └──────────────────────┘
```

### 4.2 Tier responsibilities
- **Presentation** — React Router for navigation, Recharts for charts, context auth
  provider attaching the JWT. All calls via same-origin `/api`.
- **Application** — 8 route modules + controllers. Auth middleware sets `req.userId`;
  every query is scoped by it. Performs no ML itself.
- **ML** — 6 modules: `features.py`, `model.py`, `federated.py`, `explain.py`,
  `schemas.py`, `main.py`.
- **Data** — MongoDB for app state; client partitions stay as separate CSVs (data
  locality made physical); global model persisted as JSON.

### 4.3 Federated training flow

```
  client_1.csv        client_2.csv        client_3.csv
   (372 txns)          (654 txns)         (1,099 txns)
       │                   │                   │
       ▼                   ▼                   ▼
 train_local_model   train_local_model   train_local_model     ← isolated
       │                   │                   │
  (coef, b, bg, n)   (coef, b, bg, n)   (coef, b, bg, n)       ← weights only
       └───────────────────┼───────────────────┘
                           ▼
                 FedAvg: w = Σ(nᵢwᵢ)/Σnᵢ
                           ▼
                   global_model.json
```

### 4.4 Inference & explanation flow

```
 Request forecast
   → Express: verify JWT, load THIS user's transactions
   → FastAPI /predict
       • baseline   = trailing 3-month average total      (personal scale)
       • trends     = per-category deviation              (model input)
       • delta      = X·coef + intercept                  (federated model)
       • forecast   = baseline + delta
       • SHAP φⱼ    = coefⱼ·(xⱼ − E[xⱼ])                  (exact, additive)
   → Response: forecast, per-category SHAP, base value, explanation, anomalies
   → Express persists insight → React renders forecast + XAI panel
```

### 4.5 Technology stack

| Tier | Technology |
|---|---|
| Frontend | React 19, Vite, React Router 7, Recharts 3 |
| Backend | Node.js, Express 4, Mongoose 8, jsonwebtoken, bcryptjs, Axios |
| ML service | Python 3.11, FastAPI, Uvicorn, scikit-learn, pandas, NumPy, Pydantic |
| Database | MongoDB |
| Algorithms | FedAvg, non-negative Ridge regression, exact linear SHAP |

### 4.6 Security
- Passwords stored only as bcrypt hashes.
- JWT signed with an env-supplied secret, excluded from version control.
- Ownership from the verified token, not client input — blocks privilege escalation.
- ML service binds to loopback; all ML traffic mediated by the authenticated server.

---

## 5. Conclusion

FinanceAI shows privacy and transparency can be engineered in together, not traded off.

**Privacy**
- FedAvg over 3 non-IID partitions, with data locality enforced structurally.
- Server sees only weight vectors and sample counts.
- Baseline/delta split solves applying one model to users of very different scale —
  the scale-bearing term never leaves the client.

**Transparency**
- Exact closed-form SHAP, so additivity holds precisely.
- Attributions in currency units against named categories.
- Modelling constraints chosen so explanations are semantically faithful, not just valid —
  a rising category can never be blamed for a falling forecast.

**Application**
- Full working manager: auth, multi-account balances, budgets, goals + what-if simulator,
  recurring entries, anomaly alerts, export.
- AI is a feature of a usable product, not the product itself.

**Limitations, stated plainly**
- Federation is a faithful *simulation* — partitioned datasets, not physical devices.
- SHAP background statistics are aggregated in plaintext; production needs secure aggregation.
- Both are capstone-scope limits and appear below as future work.

Central claim established: a finance app can learn from many users without collecting
their data, and can explain its predictions in terms the user can verify and act on.

---

## 6. Future Enhancements

**Privacy & security**
1. **Secure aggregation** — server sums weights without seeing any individual update.
2. **Homomorphic encryption** — average over encrypted weights, removing the server from trust.
3. **Differential privacy** — calibrated noise on local updates, bounding what can be inferred.
4. **Attack hardening** — test model-inversion and membership inference; add gradient clipping.

**Federated infrastructure**
5. **Real on-device training** — client registry, round scheduling, dropout tolerance.
6. **Multi-round, multi-institution federation** — client sampling; federate across banks.
7. **Robust aggregation** — trimmed-mean or median to resist poisoned updates.

**Modelling**
8. **Richer models** — gradient-boosted trees or LSTM, with TreeSHAP/DeepSHAP to keep explainability.
9. **More signals** — seasonality, day-of-week, pay cycles, merchant patterns, macro indicators.
10. **Shorter horizons** — weekly/daily forecasts enabling cash-flow warnings.
11. **Auto-categorisation** — NLP classifier over descriptions, itself trained federatedly.

**Explainability**
12. **Counterfactuals** — "cut dining by ₹2,000 and the forecast drops below budget."
13. **LIME alongside SHAP** — quantify agreement; KernelSHAP is a parameterisation of LIME.
14. **Global interpretability** — federation-wide feature importance, not just per-prediction.

**Product & engineering**
15. **Bank integration** — auto-import via Plaid / Account Aggregator.
16. **Mobile app** — natural host for genuine on-device federated training.
17. **Cloud deployment** — managed database and hosted services.
18. **Testing & validation** — test suite, backtesting on held-out months, and comparison
    against centrally-trained and purely-local baselines to quantify privacy's accuracy cost.
