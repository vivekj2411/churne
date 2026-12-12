"""Application state: load trained artifacts once and expose them to routers."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd

from backend import database
from backend.config import MODELS_DIR, PROJECT_ROOT
from ml.config import (
    FEATURE_LABELS,
    RAW_DATA_PATH,
    RAW_FEATURES,
    risk_band,
    risk_bands_for_threshold,
)
from ml.explain import ChurnExplainer
from ml.features import clean_raw_data
from ml.segmentation import assign_segments

NUMERIC_RAW = ["tenure", "MonthlyCharges", "TotalCharges"]
CATEGORICAL_RAW = [field for field in RAW_FEATURES if field not in NUMERIC_RAW]


class AppState:
    def __init__(self) -> None:
        self.loaded = False
        self.model = None
        self.metadata: dict = {}
        self.metrics: dict = {}
        self.shap_data: dict = {}
        self.segmentation: dict = {}
        self.explainer: ChurnExplainer | None = None
        self.raw_df: pd.DataFrame | None = None
        self.feature_profile: dict = {}
        self.customer_count = 0
        self.last_sync_at: str | None = None
        self.loaded_at: str | None = None

    @property
    def model_version(self) -> str:
        return self.metadata.get("project", {}).get("model_version", "unknown")

    @property
    def threshold(self) -> float:
        return float(self.metadata.get("model", {}).get("threshold", 0.5))

    def load(self) -> None:
        required = [
            MODELS_DIR / "churn_pipeline.joblib",
            MODELS_DIR / "model_metadata.json",
            MODELS_DIR / "metrics.json",
            MODELS_DIR / "shap.json",
            MODELS_DIR / "segmentation.joblib",
        ]
        missing = [str(path.name) for path in required if not path.exists()]
        if missing:
            raise RuntimeError(
                "Model artifacts are missing: "
                + ", ".join(missing)
                + ". Run `python -m ml.train` from the project root first."
            )
        if not RAW_DATA_PATH.exists():
            raise RuntimeError(f"Dataset missing at {RAW_DATA_PATH}")

        self.model = joblib.load(MODELS_DIR / "churn_pipeline.joblib")
        self.metadata = json.loads(
            (MODELS_DIR / "model_metadata.json").read_text(encoding="utf-8")
        )
        self.metrics = json.loads(
            (MODELS_DIR / "metrics.json").read_text(encoding="utf-8")
        )
        self.shap_data = json.loads(
            (MODELS_DIR / "shap.json").read_text(encoding="utf-8")
        )
        self.segmentation = joblib.load(MODELS_DIR / "segmentation.joblib")
        background_path = MODELS_DIR / "shap_background.joblib"
        background = joblib.load(background_path) if background_path.exists() else None
        self.explainer = ChurnExplainer(self.model, background=background)

        self.raw_df = clean_raw_data(pd.read_csv(RAW_DATA_PATH))
        self.feature_profile = self._build_feature_profile(self.raw_df)
        self.loaded_at = datetime.now(timezone.utc).isoformat()
        self.loaded = True

    def sync_customer_book(self) -> int:
        """Recompute predictions for the full customer book with the live model."""
        if not self.loaded or self.raw_df is None:
            raise RuntimeError("Model state is not loaded")

        frame = self.raw_df.copy()
        features = frame[RAW_FEATURES]
        probabilities = self.model.predict_proba(features)[:, 1]
        segment_ids, segment_names = assign_segments(frame, self.segmentation)

        split_map: dict[str, str] = {}
        predictions_path = PROJECT_ROOT / "data" / "processed" / "customer_predictions.csv"
        if predictions_path.exists():
            processed = pd.read_csv(predictions_path, usecols=["customerID", "split"])
            split_map = dict(zip(processed["customerID"], processed["split"]))

        db_frame = pd.DataFrame(
            {
                "customer_id": frame["customerID"],
                "gender": frame["gender"],
                "senior_citizen": frame["SeniorCitizen"].astype(int),
                "partner": frame["Partner"],
                "dependents": frame["Dependents"],
                "tenure": frame["tenure"].astype(int),
                "phone_service": frame["PhoneService"],
                "multiple_lines": frame["MultipleLines"],
                "internet_service": frame["InternetService"],
                "online_security": frame["OnlineSecurity"],
                "online_backup": frame["OnlineBackup"],
                "device_protection": frame["DeviceProtection"],
                "tech_support": frame["TechSupport"],
                "streaming_tv": frame["StreamingTV"],
                "streaming_movies": frame["StreamingMovies"],
                "contract": frame["Contract"],
                "paperless_billing": frame["PaperlessBilling"],
                "payment_method": frame["PaymentMethod"],
                "monthly_charges": frame["MonthlyCharges"].round(2),
                "total_charges": frame["TotalCharges"],
                "actual_churn": frame["Churn"].astype(int),
                "predicted_probability": probabilities.round(6),
                "predicted_label": (probabilities >= self.threshold).astype(int),
                "risk_band": [risk_band(float(p), self.threshold) for p in probabilities],
                "segment_id": segment_ids,
                "segment_name": segment_names,
                "split": [split_map.get(cid, "unknown") for cid in frame["customerID"]],
            }
        )
        database.init_db()
        self.customer_count = database.sync_customers(db_frame, self.model_version)
        self.last_sync_at = database.get_meta("last_sync_at")
        return self.customer_count

    def _build_feature_profile(self, df: pd.DataFrame) -> dict:
        numeric = {}
        categorical = {}
        defaults = {}
        for field in NUMERIC_RAW:
            series = pd.to_numeric(df[field], errors="coerce").dropna()
            numeric[field] = {
                "min": round(float(series.min()), 2),
                "max": round(float(series.max()), 2),
                "q05": round(float(series.quantile(0.05)), 2),
                "median": round(float(series.median()), 2),
                "q95": round(float(series.quantile(0.95)), 2),
                "mean": round(float(series.mean()), 2),
            }
            defaults[field] = round(float(series.median()), 2)
        for field in CATEGORICAL_RAW:
            values = sorted(str(value) for value in df[field].dropna().unique())
            mode = str(df[field].mode().iloc[0]) if not df[field].mode().empty else values[0]
            categorical[field] = {"values": values, "default": mode}
            defaults[field] = mode
        return {
            "numeric": numeric,
            "categorical": categorical,
            "defaults": defaults,
            "labels": {field: FEATURE_LABELS.get(field, field) for field in RAW_FEATURES},
            "risk_bands": risk_bands_for_threshold(self.threshold),
            "threshold": self.threshold,
            "customers": int(len(df)),
        }


state = AppState()
