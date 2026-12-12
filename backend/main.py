"""CHURNÉ FastAPI application entry point.

Run from the project root:
    uvicorn backend.main:app --reload --port 8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend import database
from backend.config import API_VERSION, CORS_ORIGINS, PROJECT_ROOT
from ml.config import RAW_FEATURES
from backend.routers import (
    customers,
    dashboard,
    feedback,
    meta,
    model,
    predictions,
    roi,
)
from backend.state import state

logging.basicConfig(level=logging.INFO, format="%(levelname)s · %(message)s")
logger = logging.getLogger("churne")


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("Loading model artifacts…")
    state.load()
    logger.info("Model %s loaded", state.model_version)
    database.init_db()
    count = state.sync_customer_book()
    logger.info("Customer book synchronised: %s records", count)
    yield
    logger.info("CHURNÉ API shutting down")


app = FastAPI(
    title="CHURNÉ API",
    version=API_VERSION,
    description=(
        "Customer intelligence and retention platform API. Predictions are produced by "
        "the saved scikit-learn pipeline trained on the IBM Telco Customer Churn dataset. "
        "SHAP explanations, what-if simulation, auditable retention rules, ROI arithmetic "
        "and a separate feedback ledger are exposed for the React frontend."
    ),
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)

for router in (
    meta.router,
    dashboard.router,
    customers.router,
    predictions.router,
    model.router,
    roi.router,
    feedback.router,
):
    app.include_router(router, prefix="/api")


@app.get("/api", tags=["Project"], summary="API root")
def api_root():
    return {
        "name": "CHURNÉ API",
        "version": API_VERSION,
        "docs": "/docs",
        "model_version": state.model_version,
    }


@app.get("/health", tags=["Project"], summary="Readiness probe")
def health():
    """Report ready only when the model artifact is loaded and can score.

    This is intentionally not a static dictionary: a deployment that failed to
    load `models/churn_pipeline.joblib` or that has an unusable estimator must
    fail its readiness check instead of accepting traffic.
    """
    if (
        not state.loaded
        or state.model is None
        or state.raw_df is None
        or not hasattr(state.model, "predict_proba")
    ):
        return JSONResponse(
            status_code=503,
            content={
                "status": "unavailable",
                "detail": "Model artifact is not loaded or is not ready for inference.",
                "model_version": state.model_version,
            },
        )

    try:
        probe = state.raw_df.iloc[[0]][RAW_FEATURES]
        probe_probability = float(state.model.predict_proba(probe)[0, 1])
    except Exception:
        logger.exception("Health inference probe failed")
        return JSONResponse(
            status_code=503,
            content={
                "status": "unavailable",
                "detail": "Model is loaded but the inference probe failed.",
                "model_version": state.model_version,
            },
        )

    return {
        "status": "ok",
        "model_version": state.model_version,
        "model_loaded": True,
        "threshold": state.threshold,
        "probe_probability": round(probe_probability, 6),
    }


class SPAStaticFiles(StaticFiles):
    """Static files with history-API fallback.

    React Router owns paths such as /app/universe. When the browser requests one
    of those directly (refresh, bookmark, shared link) no matching file exists,
    so serve index.html and let the client router render the page. Missing
    assets and unknown API routes still return 404 instead of HTML.
    """

    async def get_response(self, path: str, scope):
        # Starlette normalises with the OS separator; compare with "/" on every platform.
        normalised = path.replace("\\", "/")
        try:
            response = await super().get_response(path, scope)
        except StarletteHTTPException:
            response = None

        if response is not None and response.status_code != 404:
            return response

        if (
            normalised == "api"
            or normalised.startswith(("api/", "docs", "redoc", "openapi.json"))
            or Path(normalised).suffix
        ):
            raise StarletteHTTPException(status_code=404)

        return await super().get_response("index.html", scope)


# Serve the built frontend as a single deployable app when `npm run build` has run.
dist = PROJECT_ROOT / "frontend" / "dist"
if dist.exists():
    app.mount("/", SPAStaticFiles(directory=dist, html=True), name="frontend")
else:
    logger.warning(
        "Frontend build not found at %s. Run `npm run build` in frontend/ to serve the UI.",
        dist,
    )
