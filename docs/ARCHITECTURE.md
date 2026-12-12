# Architecture

## Overview
CHURNÉ is a single deployable application with three layers:

1. Machine learning pipeline (`ml/`)
2. FastAPI backend (`backend/`)
3. React/TypeScript/Vite frontend (`frontend/`)

## Machine learning pipeline
- `ml/config.py`: paths, feature lists, threshold-aligned risk bands and labels.
- `ml/features.py`: `TotalChargesImputer`, stateless `FeatureEngineer` and `clean_raw_data`.
- `ml/train.py`: cleaning, EDA plots, stratified split, pipeline-based preprocessing, cross-validation, tuning, OOF PR-AUC model selection, threshold tuning, SHAP, segmentation and persistence.
- `ml/analysis.py`: metrics, calibration, fairness, PSI drift, bootstrap CI.
- `ml/explain.py`: `ChurnExplainer` with grouped SHAP factors and beeswarm payload.
- `ml/segmentation.py`: KMeans customer segments fitted on training rows only.
- `ml/retention.py`: deterministic recommendation rules and ROI arithmetic.

### Leakage controls
- EDA and cleaning run before the split, but never fit target-dependent transformations.
- The stratified 80/20 split is created before any imputer or encoder is fitted.
- `TotalChargesImputer` applies a domain rule inside the pipeline: `0.0` when `tenure == 0`, otherwise `MonthlyCharges * tenure`. It replaces generic median imputation.
- `FeatureEngineer` is stateless; imputation, encoding and model-specific scaling are steps inside the scikit-learn `Pipeline`.
- Five-fold `StratifiedKFold`, hyperparameter search, OOF model comparison and threshold selection use the training split only.
- The holdout is read once after model and threshold selection.
- K-Means is fitted on the training rows only; cluster IDs are assigned to all customers for visualization but are never inputs to the churn classifier.

## Backend
- `backend/main.py`: FastAPI app, CORS, gzip, routers, static frontend mount.
- `backend/state.py`: loads artifacts, recomputes the customer book, builds the feature profile.
- `backend/database.py`: SQLite schema, sync, filters, dashboard aggregation, feedback ledger.
- `backend/services/inference.py`: prediction, SHAP, simulation, bulk CSV, recommendations.
- `backend/routers/`: customers, predictions, model, dashboard, roi, feedback, meta.

## Frontend
- `frontend/src/lib/api.ts`: all REST calls and TypeScript types.
- `frontend/src/hooks/useApi.ts`: loading/error/refetch state.
- `frontend/src/components/three/`: R3F hero and universe scenes with WebGL fallbacks.
- `frontend/src/pages/`: landing, dashboard, customers, profile, universe, simulator, recommendations, ROI, explainability, model health, feedback, settings.

## Data flow
1. Training writes model artifacts and `customer_predictions.csv`.
2. On startup, FastAPI loads artifacts and synchronises the SQLite customer book.
3. The frontend requests JSON from `/api/*`; Vite proxies in development.
4. Mutations (simulate, feedback, ROI, bulk upload) are handled by FastAPI and never alter the saved model.

## Production serving
FastAPI serves the built frontend from `frontend/dist` at `/`, so the app and API share one port. Run `npm run build` in `frontend/` before starting the production server; `frontend/dist` is generated and ignored by git. The API still starts without the build, but `/` will not serve the React UI.

`GET /health` is a readiness probe, not a static liveness dictionary. It returns `503` when the saved pipeline is not loaded or cannot score a probe row, so Render and other orchestrators do not route traffic to a broken deployment.

The root `Dockerfile` is a multi-stage build: Node/Vite compiles the frontend, then Python/FastAPI serves it on `$PORT` (default `8000`; Hugging Face uses `7860`). `render.yaml` describes a free Render Docker web service.

## Responsible AI controls
- Sensitive features excluded from model inputs.
- Fairness auditing only, surfaced on the health page.
- Feedback stored separately; no automatic retraining.
- SHAP and ROI are presented as decision support with explicit caveats.
