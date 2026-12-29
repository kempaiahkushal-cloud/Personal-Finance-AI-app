# FinanceAI — AI Personal Finance Manager
### Federated Learning (privacy) + Explainable AI (transparency)

A full-stack personal-finance app that pairs everyday money management (accounts,
budgets, goals, transactions) with a **privacy-preserving federated forecasting
model** and **SHAP explanations** for every prediction. It mirrors the architecture
of the FL + XAI survey paper it is based on: a shared global model is trained by
**FedAvg** without pooling raw data, and each forecast comes with a plain-language,
SHAP-derived reason.

> Capstone scope — not production. Real on-device deployment, homomorphic
> encryption, and multi-institution federation are intentionally left as future
> work (as the paper does).

**Demo login:** `demo@finance.app` / `demo1234` (seeded from a real public dataset).

---

## Features

- **Authentication** — JWT + bcrypt sign-up / login; every record is scoped to the
  signed-in user.
- **Transactions** — manual entry (amount, category, date, note, type, account),
  edit / delete, filtering, and **custom categories** on top of the defaults.
- **Accounts** — multi-account support (cash / bank / credit / investment) with
  per-account and combined balances.
- **Budgets** — monthly limit per category with spent-vs-limit progress, overspend
  warnings, and a month selector.
- **Goals** — savings goals with progress + ETA and a **what-if simulator**
  ("trim ₹X/month → reach this goal N days sooner").
- **Recurring transactions** — mark a transaction as repeating; due occurrences are
  auto-generated.
- **Export** — CSV of transactions and a printable (Save-as-PDF) summary report.
- **AI forecast** — next-30-day spending prediction from a **federated global model**.
- **Explainable AI** — exact SHAP contributions per category + a plain-language
  explanation of *why* the forecast moved.
- **Anomaly alerts** — flags unusually large expenses relative to each category.
- Multi-currency display (the demo account is INR; new accounts default to USD).

## Architecture

```
  React (client) ──HTTP──▶ Express + MongoDB (server) ──HTTP──▶ FastAPI (ml-service)
   auth, dashboard,         JWT auth, user-scoped CRUD,          federated model,
   accounts, budgets,       budgets/goals/accounts,              forecast + SHAP,
   goals, XAI panel         forecast proxy, stores insights      FedAvg over clients
```

**Privacy story.** The federated global model is trained on a **real public dataset**
split into 3 non-IID **client** partitions (`data/clients/client_1..3.csv`). Each
client trains a *local* model on its own partition; only the model weight vectors are
averaged (**FedAvg**) into the global model — raw transactions never leave a client.
That global model is then applied to a **logged-in user's own** transactions to
produce their personal forecast. The public training data and the user's private data
stay separate.

## Dataset

The federated model and the demo account are built from a real Kaggle dataset —
[prasad22/daily-transactions-dataset](https://www.kaggle.com/datasets/prasad22/daily-transactions-dataset)
(place `Daily Household Transactions.csv` in `data/`). `data/ingest_kaggle.py`:

- maps the dataset's real categories onto a canonical set
  (`groceries, transport, utilities, subscriptions, health, shopping, rent, dining, other`);
- drops savings / investment / internal-transfer rows (not consumption);
- maps the payment `Mode` to an account (Cash / Bank / Credit Card / …);
- **shifts all dates forward so the history ends today** (preserving intervals), so
  the forecast and current-month budgets are current;
- writes 3 **non-IID time-window partitions** for federated training plus the demo
  user's full history.

## Repository layout

| Path          | What it is                                                            |
|---------------|----------------------------------------------------------------------|
| `data/`       | Kaggle CSV + `ingest_kaggle.py` (real-data ingestion → client partitions) |
| `server/`     | Express API: JWT auth, user-scoped CRUD (transactions, categories, accounts, budgets, goals), forecast proxy |
| `ml-service/` | FastAPI: FedAvg federated simulation, forecasting, exact linear SHAP  |
| `client/`     | React (Vite) SPA: auth, dashboard, and all feature pages             |

## Prerequisites
- Node.js 18+ · Python 3.11 · MongoDB (running locally on :27017)

---

## Setup & run

### 1. Ingest the dataset
Download `Daily Household Transactions.csv` from the Kaggle link above into `data/`, then:
```bash
cd data
python3 ingest_kaggle.py     # → data/clients/*.csv + data/demo_user_transactions.json
```

### 2. Start MongoDB
```bash
mongod --dbpath ~/mongodb-data/db --port 27017
```

### 3. ML service (FastAPI) — port 8000
```bash
cd ml-service
python3.11 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
./run.sh                      # trains FedAvg global model on startup, caches to models/
```
> **Python note:** use Python **3.11**; 3.14 lacks wheels for parts of the
> scientific stack on Intel macOS. To retrain after re-ingesting, delete
> `ml-service/models/global_model.json` and restart.

### 4. Backend (Express) — port 5000
```bash
cd server
cp .env.example .env          # set JWT_SECRET, MONGODB_URI, ML_SERVICE_URL
npm install
npm run seed                  # creates the demo user + seeds the dataset
npm run dev
```

### 5. Frontend (React + Vite) — port 5173
```bash
cd client
npm install
npm run dev                   # http://localhost:5173 (proxies /api → :5000)
```
Open http://localhost:5173 and sign in with **demo@finance.app / demo1234**, or
create a fresh account.

> Requires all three services running (Mongo, ML :8000, Express :5000).

## API overview

All `/api` routes except `signup`/`login` and the aggregate `/insights/model`
require a `Bearer <jwt>` header and are scoped to the token's user.

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/auth/signup` · `/api/auth/login` | register / authenticate |
| GET/PATCH | `/api/auth/me` | current profile (name, currency) |
| CRUD | `/api/transactions` | transactions (+ `/summary`, `/anomalies`, `/run-recurring`) |
| CRUD | `/api/categories` | default + custom categories |
| CRUD | `/api/accounts` | accounts with computed balances |
| CRUD | `/api/budgets` | monthly budgets (`?month=YYYY-MM` → spent vs limit) |
| CRUD | `/api/goals` | savings goals (+ suggested monthly saving) |
| POST/GET | `/api/insights/forecast` · `/latest` · `/model` | forecast + SHAP, FL model report |

**Forecasting model.** `forecast = local_baseline + global_delta`. Each client keeps
a *local baseline* (its own trailing-3-month average spend — never shared, carries the
client's scale), while the **FedAvg global model** (sample-weighted average of each
client's non-negative linear weight vector) learns the *shared* pattern: how
per-category **trends** push next month's spend away from that baseline. SHAP is exact
in closed form for this linear model (`φⱼ = coefⱼ·(xⱼ − E[xⱼ])`), so no `shap`/numba
dependency is needed.

## Tech stack
React 19 + Vite · React Router · Recharts · Express + Mongoose · MongoDB ·
FastAPI + scikit-learn · JWT + bcrypt. Design: a hand-built "Swiss-minimal"
fintech-dark system (IBM Plex, gold + violet).
