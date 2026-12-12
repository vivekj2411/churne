# API reference (summary)

Base URL in development: `http://127.0.0.1:8000`. All application endpoints are mounted under `/api`. Interactive documentation is available at `/docs` (Swagger UI) and `/redoc` (ReDoc); the raw schema is at `/openapi.json`.

The frontend never calls the model directly. It communicates with FastAPI through `frontend/src/lib/api.ts`, which wraps `fetch` and centralises the TypeScript types.

## Endpoint groups

### Project
- `GET /health` - Readiness probe. Returns `200` only when the saved pipeline is loaded and a probe row scores successfully; otherwise `503`.
- `GET /api` - API root and model version.
- `GET /api/meta/project` - Project metadata, dataset attribution, governance commitments.
- `GET /api/meta/endpoints` - Machine-readable endpoint catalog used by the Settings page.

### Dashboard
- `GET /api/dashboard/summary` - Totals, risk distribution, contracts, internet services, tenure bands, segments and top-risk customers.

### Customers
- `GET /api/customers` - Paginated, filterable and sortable customer book.
- `GET /api/customers/{customer_id}` - Full profile, prediction, SHAP factors and recommendations.
- `GET /api/customers/{customer_id}/recommendations` - Retention actions for one customer.

### Predictions
- `POST /api/predict` - Score one customer from raw features.
- `POST /api/predict/bulk` - Score a CSV upload and return per-row predictions and errors.
- `GET /api/universe` - Risk-stratified sample for the 3D customer universe.
- `GET /api/segments` - Segment profiles and risk distribution.

### Model
- `GET /api/model/info` - Model metadata, metrics, fairness, drift, plots and segmentation.
- `GET /api/model/metrics` - Compact comparison payload for charts.
- `GET /api/model/health` - Calibration, fairness groups, disparities and PSI drift.
- `GET /api/model/explainability` - Global SHAP importance and beeswarm payload.
- `GET /api/model/features` - Feature profile used to build simulator controls.
- `GET /api/model/plots/{name}` - Static plot image.

### Simulation
- `POST /api/simulate` - What-if scoring for a saved customer or a supplied base profile.

### Retention ROI
- `GET /api/roi/cohort` - Suggested assumptions from the high-risk cohort.
- `POST /api/roi` - Hypothetical retention ROI calculation.

### Feedback (learning loop)
- `GET /api/feedback` - List stored outcomes.
- `GET /api/feedback/customer/{customer_id}` - Outcome for one customer.
- `POST /api/feedback` - Upsert an observed outcome (separate from training labels).
- `DELETE /api/feedback/{id}` - Delete one record.
- `DELETE /api/feedback` - Clear the demo ledger.
- `GET /api/feedback/performance` - Feedback-only metrics versus the current model.
- `GET /api/feedback/export` - CSV export of the feedback ledger.

## Frontend to backend communication

1. `frontend/src/lib/api.ts` defines every request and the TypeScript interfaces.
2. Pages call `useApi(loader, deps)` from `frontend/src/hooks/useApi.ts`; the hook handles loading, error and refetch state.
3. Vite proxies `/api`, `/docs`, `/redoc` and `/openapi.json` to `http://127.0.0.1:8000` in development.
4. In production the FastAPI app serves the built `frontend/dist` from `/`, so the same relative paths work. Run `npm run build` in `frontend/` before starting the server; `frontend/dist` is generated and ignored by git.
5. Mutations (simulate, feedback, ROI, bulk upload) use `POST`/`DELETE` and surface errors through `ApiError`.

## Notes

- Predictions are model estimates and are never substituted with hardcoded values.
- `TotalCharges` is optional for new customers with `tenure == 0`; the pipeline imputes `0.0`. Other missing or out-of-range required fields return `422`.
- `gender` and `SeniorCitizen` are excluded from model inputs; they appear only in fairness and display data.
- Feedback is stored in a separate SQLite table with `UNIQUE(customer_id)` upsert semantics and never merged into training labels automatically.
