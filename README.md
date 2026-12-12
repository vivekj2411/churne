# CHURNÉ — Customer Intelligence & Retention

CHURNÉ is a production-style portfolio project for customer churn prediction, explainability and retention decision support. It combines a real scikit-learn pipeline trained on the IBM Telco Customer Churn dataset with a FastAPI backend and a React/TypeScript/Vite frontend.

> This is a portfolio demonstration on a public dataset. It is not a validated production credit, pricing or employment decision system. Predictions, SHAP values, recommendations and ROI figures are decision support, not guarantees.

## What is included

- A real ML pipeline: EDA/cleaning → stratified 80/20 split → scikit-learn `Pipeline` (domain `TotalCharges` imputation, feature engineering, encoding, classifier) inside 5-fold cross-validation, then a one-time holdout read.
- A saved **Gradient Boosting** pipeline selected by out-of-fold **PR-AUC**, with calibration diagnostics and a tuned F1.5 threshold.
- SHAP explanations grouped into business-readable factors. `shap.TreeExplainer` is applied to the fitted tree estimator; the selected Gradient Boosting pipeline is not wrapped in a calibration layer.
- What-if simulation, deterministic retention recommendations and a transparent ROI calculator.
- KMeans customer segments with an interactive 3D universe and a 2D fallback. K-Means is fitted on training rows only and cluster IDs never enter the churn classifier.
- Fairness auditing for gender and senior-citizen status. Both attributes are excluded from model inputs.
- A separate feedback ledger with `UNIQUE(customer_id)` upsert semantics and CSV export. Feedback never retrains the model automatically.
- A multi-stage Dockerfile and `render.yaml` for a free Render deployment, plus a safe portfolio ZIP builder.

## Model results (held-out 20%)

The holdout contains **1,409 customers** (5,634 train / 1,409 holdout, stratified, `random_state=42`). Metrics are reported together so the trade-offs are visible.

| Metric | Value |
|---|---|
| Accuracy | 0.706 |
| Majority-class accuracy baseline | 73.46% |
| Precision | 0.470 |
| Recall | 85.3% |
| F1 | 0.607 |
| ROC-AUC | 0.846 (95% CI 0.823–0.868) |
| PR-AUC | 0.658 |
| Brier score | 0.136 (lower is better) |
| Expected calibration error (ECE) | 0.015 (lower is better) |
| Decision threshold | 0.19 |
| Model version | `churn-gradient-boosting-16320c-v2.0` |

| Confusion matrix | Predicted churn | Predicted stay |
|---|---:|---:|
| Actual churn | 319 (TP) | 55 (FN) |
| Actual stay | 359 (FP) | 676 (TN) |

**Read the precision honestly.** At threshold 0.19 the model flags 678 of 1,409 holdout customers. It catches 319 of 374 churners (85.3% recall). The false positives are the deliberate cost of a recall-first retention policy. The model is a triage aid, not an automatic decision-maker.

### Why PR-AUC selects the model

All four candidates — Random Forest, Gradient Boosting, Logistic Regression and Decision Tree — are evaluated with 5-fold `StratifiedKFold` out-of-fold predictions on the training split. The pre-declared primary metric is **OOF PR-AUC** because it focuses on the minority churn class. ROC-AUC, Brier score, ECE and log loss are reported alongside it; they do not re-rank the candidates. The holdout is read once after the winner and threshold are frozen.

- Selected model: **Gradient Boosting**
- OOF PR-AUC: **0.6629**
- OOF ROC-AUC: **0.8477**
- OOF Brier: **0.1343**
- OOF ECE: **0.0150**
- OOF log loss: **0.4141**

| Model | OOF PR-AUC | OOF ROC-AUC | OOF Brier | OOF ECE | OOF Log loss | Holdout ROC-AUC |
|---|---:|---:|---:|---:|---:|---:|
| Gradient Boosting | 0.663 | 0.848 | 0.134 | 0.015 | 0.414 | 0.846 |
| Random Forest | 0.659 | 0.846 | 0.135 | 0.011 | 0.415 | 0.845 |
| Logistic Regression | 0.657 | 0.846 | 0.135 | 0.009 | 0.415 | 0.840 |
| Decision Tree | 0.601 | 0.826 | 0.144 | 0.021 | 0.492 | 0.827 |

If another model has a marginally higher holdout ROC-AUC, it is reported for transparency but is **not** retroactively selected. That is the difference between a pre-declared rule and holdout peeking.

### Calibration

`class_weight="balanced"` was removed from every candidate. Balanced class weights improve recall but distort the predicted probabilities away from the observed ~26.5% churn base rate. The unweighted winner is already well calibrated, so no `CalibratedClassifierCV` wrapper is used. This keeps the served probability aligned with the base rate and keeps `shap.TreeExplainer` working on the fitted tree model.

- Holdout Brier: **0.136**
- Holdout ECE: **0.015** (10 quantile bins)
- Calibration method: no post-hoc wrapper; OOF ECE was below 0.05.

### Why the threshold is 0.19

The threshold is selected on **out-of-fold training predictions**, not on the holdout. It maximises F-beta with `beta = 1.5`, which weights recall 2.25× more than precision (`beta² = 2.25`). This encodes an explicit business assumption: missing a likely churner is more costly than offering a retention action to someone who would have stayed.

|  | Actual churn | Actual stay |
|---|---|---|
| **Predict churn** | True positive: retention action may save value | False positive: unnecessary offer cost |
| **Predict stay** | False negative: missed retention opportunity | True negative: no action, no cost |

The dataset does not contain campaign costs or customer lifetime value, so the pipeline does not invent dollar figures. It uses a cost-sensitive threshold rule, and the ROI page lets you replace the assumption with your own campaign cost, retention rate and customer value. If outreach capacity is limited, raise the threshold or rank customers by expected value rather than treating 0.19 as universal.

### Majority baseline and the recall-first trade-off

Always predicting “stay” scores **73.46% accuracy** on the holdout because 73.46% of customers did not churn. That baseline is useless for retention: it catches **zero churners**. At the tuned threshold, CHURNÉ intentionally accepts more false positives to recover recall. Accuracy alone would hide that trade-off, so it is shown next to the baseline, precision, recall and the confusion matrix.

### Risk bands aligned to the action cutoff

The risk bands are not fixed at 30%/60% after the threshold changes. They are derived from the tuned cutoff:

- **Low:** probability `< 0.19`
- **Medium:** `0.19` to `< 0.60`
- **High:** probability `≥ 0.60`

A customer in the Medium or High band is therefore also a customer the model flags for review at the tuned threshold. The Dashboard, Universe and Customer Profile show the action cutoff explicitly.

### Leakage-safe pipeline order

1. **EDA and cleaning** on the raw dataset. `TotalCharges` blanks are coerced to missing; no target-dependent transformation is fitted here.
2. **Stratified 80/20 split** into 5,634 training and 1,409 holdout customers.
3. **All preprocessing inside the scikit-learn `Pipeline`**: `TotalChargesImputer`, feature engineering, median/mode imputation, one-hot encoding and model-specific scaling where needed.
4. **5-fold `StratifiedKFold` cross-validation on the training split only**, with hyperparameter search and out-of-fold predictions for model comparison and threshold selection.
5. **One holdout read** after the final model and threshold are chosen.

`TotalChargesImputer` replaces generic median imputation. The 11 blank `TotalCharges` rows all have `tenure == 0`; they are imputed as `0.0`. For robustness, a future missing value with positive tenure falls back to `MonthlyCharges * tenure`. The transformer is stateless but lives inside the pipeline, so the rule is identical in every CV fold and at inference.

`FeatureEngineer` is stateless. Imputers and encoders are fitted inside each CV fold, so validation folds do not leak into training. `gender` and `SeniorCitizen` are not model inputs; they are retained only for post-hoc fairness auditing and display.

K-Means uses `StandardScaler` on the seven behavioural features and is fitted on the training rows only. Cluster labels are assigned to all customers for the 3D universe and segment views, but `segment_id` and `segment_name` are never classifier inputs.

## Fairness audit

Fairness is observational on the held-out test set at threshold 0.19. `gender` and `SeniorCitizen` are excluded from model inputs.

| Attribute | Group | n | Observed churn | Predicted positive | Recall | F1 |
|---|---|---:|---:|---:|---:|---:|
| Gender | Female | 687 | 28.1% | 48.0% | 0.834 | 0.616 |
| Gender | Male | 722 | 25.1% | 48.2% | 0.873 | 0.597 |
| Senior citizen status | Non-senior | 1,187 | 23.2% | 43.4% | 0.815 | 0.569 |
| Senior citizen status | Senior | 222 | 44.1% | 73.4% | 0.959 | 0.720 |

| Attribute | Demographic-parity gap | Equal-opportunity gap | Review flag |
|---|---:|---:|---|
| Gender | 0.2 pp | 3.9 pp | Within tolerance |
| Senior citizen status | 30.0 pp | 14.4 pp | Review |

Across the full dataset, Senior citizens churn at **41.68%** (n=1,142) versus **23.61%** for non-seniors (n=5,901). On the holdout audit split, the rates are **44.14%** (n=222) versus **23.25%** (n=1,187) — a 20.9 percentage-point observed base-rate gap. This is not small-sample noise. With base rates this different, exact demographic parity is mathematically incompatible with a well-calibrated model: a model that tracks the observed outcome will predict more positives in the higher-base-rate group. `SeniorCitizen` is excluded from model inputs, but correlated proxies such as month-to-month contracts, fiber-optic service, electronic-check payment, tenure and charges still drive the higher predicted-positive rate and the equal-opportunity gap. The audit is a prompt for review and mitigation, not proof of intentional discrimination.

The review rule is transparent: investigate when the demographic-parity or equal-opportunity gap exceeds 10 percentage points. Large gaps are not dismissed as noise. They require checking base rates, proxy features and the action policy.

Correlated proxy variables — month-to-month contracts, fiber-optic internet, electronic-check payment and tenure/charge patterns — can carry group differences even when the protected attribute itself is excluded. That is why removing `SeniorCitizen` from the feature list is necessary but not sufficient for demographic parity.

## Project layout

- `ml/` — training, analysis, explainability, segmentation and retention logic.
- `backend/` — FastAPI app, SQLite persistence, routers and inference services.
- `frontend/` — React/TypeScript/Vite application.
- `models/` — saved pipeline, metadata, metrics, SHAP payload and evaluation plots.
- `data/` — raw dataset and generated prediction table.
- `docs/` — architecture, API reference, dataset attribution and model card.
- `tests/` — ML and API tests.
- `scripts/` — safe portfolio ZIP builder.

## Setup

Commands below assume the virtual environment is active. Use relative paths; there are no machine-specific paths in the project.

### 1. Create the Python environment

**Windows PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

**macOS / Linux**

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

### 2. Build the frontend

FastAPI serves the built frontend from `frontend/dist` on the same port, so build it before running the single-service app:

```bash
cd frontend
npm ci
npm run build
cd ..
```

`frontend/dist/` is generated and ignored by git. Run `npm run build` after cloning, after frontend changes, and in any deployment step that only installs Python dependencies.

### 3. Run the app

```bash
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open:

- App: `http://127.0.0.1:8000`
- API docs: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`
- Readiness: `http://127.0.0.1:8000/health`

`/health` returns `200` only when the saved pipeline is loaded and can score a probe row. It returns `503` when the artifact is missing or unusable, so a deployment platform does not send traffic to a broken service.

If `frontend/dist` is missing, the API still starts but the UI is not served. The backend logs a warning with the build command.

### 4. Frontend development

Run the API and Vite in separate terminals:

```bash
# terminal 1
python -m uvicorn backend.main:app --reload --port 8000
```

```bash
# terminal 2
cd frontend
npm run dev
```

Vite runs at `http://localhost:5173` and proxies `/api`, `/docs`, `/redoc` and `/openapi.json` to port 8000.

### 5. Retrain

```bash
python -m ml.train
```

This rewrites `models/` and `data/processed/customer_predictions.csv`. The dataset is included at `data/raw/Telco-Customer-Churn.csv`; if it is missing, download it from the source listed in `docs/DATASET.md`.

### 6. Build the portfolio ZIP safely

```bash
python scripts/build_zip.py
```

The archive intentionally includes `frontend/dist` so it runs immediately after unzipping. It excludes `frontend/dist/downloads/churn-project.zip`, every other `*.zip`, `.env`, `.env.*` (except `.env.example`), `.venv/`, `node_modules/`, `__pycache__/`, `.git/`, local SQLite databases and logs. The archive is written to a temporary file outside the project first, so it cannot include itself recursively.

### 7. Tests

```bash
python -m pytest tests -q
cd frontend
npm run typecheck
npm run build
```

## Configuration

Copy `.env.example` to `.env` only if you need overrides. The backend loads `.env` at startup through `python-dotenv`; Vite reads `VITE_` values at build time. `.env` and `.env.*` are ignored by git; `.env.example` is committed.

| Variable | Default | Purpose |
|---|---|---|
| `CHURNE_DB_PATH` | `data/churne.db` | SQLite feedback and customer-book location |
| `CORS_ORIGINS` | local Vite origins | Comma-separated allowed origins |
| `VITE_API_URL` | `/api` | Frontend API base URL, read at build time |

The default `/api` works in both modes: Vite proxies it in development, and FastAPI serves the API and frontend together in production.

## Deployment

### Free Render deployment from GitHub

1. Push the repository to GitHub. Do not commit `.env`, `data/churne.db`, `node_modules/` or `frontend/dist/`.
2. In Render, choose **New → Web Service** and connect the GitHub repository.
3. Render detects `render.yaml` (Docker runtime, free plan, health check `/health`). If configuring manually, use:
   - Runtime: Docker
   - Dockerfile: `./Dockerfile`
   - Health check path: `/health`
   - Environment variable: `CHURNE_DB_PATH=/tmp/churne.db`
4. Deploy. The multi-stage Dockerfile builds Vite from source and serves the app with FastAPI on Render's `$PORT`.
5. Free instances sleep after inactivity and use ephemeral storage. Feedback data in `/tmp/churne.db` resets on restart; attach a persistent disk only if you need durable feedback.

A Hugging Face Docker Space remains possible with the same multi-stage pattern, but this repository uses `render.yaml` as the free deployment path because the HF Docker Space account hit a `402 Payment Required` response for `cpu-basic`.

### Local Docker

```bash
docker build -t churne .
docker run --rm -p 8000:8000 -e PORT=8000 churne
```

Open `http://127.0.0.1:8000`.

## Responsible AI

- `gender` and `SeniorCitizen` are excluded from model inputs.
- Fairness metrics are observational and reviewed on the Model Health page. Large gaps are investigated against base rates and proxy variables, not dismissed as small-sample noise.
- Feedback is stored separately and never automatically merged into training labels.
- SHAP values describe model associations, not causal effects.
- Recommendations are deterministic business rules, not automated actions.
- ROI figures are hypothetical scenarios driven by user assumptions.
- No customer records, testimonials or business outcomes are fabricated.

## Documentation

- `docs/ARCHITECTURE.md` — system layers, data flow and leakage controls.
- `docs/API.md` — REST endpoint reference.
- `docs/DATASET.md` — dataset attribution and reproducibility.
- `docs/MODEL_CARD.md` — full model card, metrics, threshold rationale and limitations.
- `/docs` — interactive OpenAPI documentation.

## Dataset

IBM Telco Customer Churn. The local file is `data/raw/Telco-Customer-Churn.csv` (7,043 rows; 26.54% observed churn). The full dataset has 1,142 Senior citizens (41.68% churn) and 5,901 non-seniors (23.61% churn). The holdout audit split has 222 Senior citizens (44.14% churn) and 1,187 non-seniors (23.25% churn). See `docs/DATASET.md` for attribution and the SHA-256 checksum.
