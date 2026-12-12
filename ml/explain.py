"""SHAP-based explanations for the CHURNÉ retention model.

The module works with the saved scikit-learn pipeline. It groups one-hot
encoded categories back to their parent feature so the API can speak in
business terms ("Contract type") instead of raw column names
("cat__Contract_Month-to-month").
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .config import CATEGORICAL_FEATURES, FEATURE_LABELS, NUMERIC_FEATURES
from .features import FeatureEngineer


def build_group_map(preprocessor) -> dict[str, str]:
    """Map every transformed column to its parent, readable feature group."""
    names = preprocessor.get_feature_names_out()
    mapping: dict[str, str] = {}
    for name in names:
        if name.startswith("num__"):
            mapping[name] = name.replace("num__", "", 1)
        elif name.startswith("cat__"):
            rest = name.replace("cat__", "", 1)
            matched = None
            for col in CATEGORICAL_FEATURES:
                if rest == col or rest.startswith(f"{col}_"):
                    matched = col
                    break
            mapping[name] = matched or rest
        else:
            mapping[name] = name
    return mapping


def pretty_feature(group: str) -> str:
    return FEATURE_LABELS.get(group, group.replace("_", " "))


def _normalise_shap(values: Any) -> np.ndarray:
    """Return a 2-D (samples, features) positive-class SHAP matrix."""
    if isinstance(values, list):
        values = values[1] if len(values) > 1 else values[0]
    arr = np.asarray(values)
    if arr.ndim == 3:
        arr = arr[:, :, 1]
    if arr.ndim == 1:
        arr = arr.reshape(1, -1)
    return arr


def _normalise_expected(value: Any) -> float:
    arr = np.asarray(value).ravel()
    if arr.size > 1:
        return float(arr[1])
    return float(arr[0])


class ChurnExplainer:
    """Build and query a SHAP explainer for the persisted pipeline."""

    def __init__(self, pipeline, background: pd.DataFrame | None = None):
        import shap

        self.pipeline = pipeline
        self.total_charges = pipeline.named_steps.get("total_charges")
        self.feature_engineer: FeatureEngineer = pipeline.named_steps["features"]
        self.preprocessor = pipeline.named_steps["preprocessor"]
        self.classifier = pipeline.named_steps["classifier"]
        self.feature_names = list(self.preprocessor.get_feature_names_out())
        self.group_map = build_group_map(self.preprocessor)
        self.groups = list(dict.fromkeys(self.group_map.values()))

        self.background = background
        self._transformed_background = (
            np.asarray(self.preprocessor.transform(self._engineer(background)))
            if background is not None
            else None
        )

        model_name = type(self.classifier).__name__.lower()
        if "linear" in model_name or "logistic" in model_name:
            masker = (
                self._transformed_background
                if self._transformed_background is not None
                else np.zeros((1, len(self.feature_names)))
            )
            self.explainer = shap.LinearExplainer(self.classifier, masker)
        else:
            self.explainer = shap.TreeExplainer(self.classifier)

    def _engineer(self, rows: pd.DataFrame) -> pd.DataFrame:
        """Apply the same pre-feature domain imputation as the served pipeline."""
        prepared = self.total_charges.transform(rows) if self.total_charges is not None else rows
        return self.feature_engineer.transform(prepared)

    def transform(self, rows: pd.DataFrame):
        engineered = self._engineer(rows)
        matrix = self.preprocessor.transform(engineered)
        return np.asarray(matrix), engineered

    def explain_row(self, row: pd.DataFrame, top_n: int | None = None) -> dict:
        matrix, engineered = self.transform(row)
        shap_matrix = _normalise_shap(self.explainer.shap_values(matrix))
        values = shap_matrix[0]
        base_value = _normalise_expected(self.explainer.expected_value)

        grouped: dict[str, float] = {group: 0.0 for group in self.groups}
        for name, contribution in zip(self.feature_names, values):
            grouped[self.group_map[name]] += float(contribution)

        probability = float(self.pipeline.predict_proba(row)[0, 1])
        factors = []
        for group, contribution in grouped.items():
            factors.append(
                {
                    "feature": pretty_feature(group),
                    "key": group,
                    "value": self._display_value(group, row, engineered),
                    "shap": round(contribution, 5),
                    "direction": "increases" if contribution >= 0 else "decreases",
                }
            )
        factors.sort(key=lambda item: abs(item["shap"]), reverse=True)
        if top_n is not None:
            factors = factors[:top_n]

        return {
            "probability": round(probability, 6),
            "base_value": round(base_value, 5),
            "output_space": "log-odds",
            "factors": factors,
        }

    def explain_rows(self, rows: pd.DataFrame):
        matrix, engineered = self.transform(rows)
        shap_matrix = _normalise_shap(self.explainer.shap_values(matrix))
        grouped = pd.DataFrame(0.0, index=rows.index, columns=self.groups)
        for idx, name in enumerate(self.feature_names):
            grouped[self.group_map[name]] += shap_matrix[:, idx]
        return shap_matrix, grouped, engineered

    def _display_value(self, group: str, row: pd.DataFrame, engineered: pd.DataFrame) -> str:
        raw = row.iloc[0] if len(row) else {}
        eng = engineered.iloc[0] if len(engineered) else {}
        if group in CATEGORICAL_FEATURES:
            value = raw.get(group)
            return str(value) if value is not None and not pd.isna(value) else "Unknown"
        if group in NUMERIC_FEATURES:
            value = eng.get(group)
            if value is None or pd.isna(value):
                return "Unknown"
            if group.startswith("Is") or group.startswith("Has"):
                return "Yes" if int(value) == 1 else "No"
            if group in {"ServiceCount", "SupportServices", "StreamingServices"}:
                return str(int(value))
            return f"{float(value):,.2f}"
        return "—"


def global_importance(
    shap_rows: pd.DataFrame, labels: dict[str, str] | None = None
) -> list[dict]:
    """Aggregate mean |SHAP| per feature group and normalise to 100%."""
    means = shap_rows.abs().mean(axis=0)
    total = float(means.sum()) or 1.0
    rows = []
    for group, value in means.items():
        rows.append(
            {
                "key": group,
                "feature": (labels or {}).get(group, pretty_feature(group)),
                "mean_abs_shap": round(float(value), 5),
                "share": round(float(value) / total * 100, 2),
            }
        )
    rows.sort(key=lambda item: item["mean_abs_shap"], reverse=True)
    return rows


def beeswarm_payload(
    shap_rows: pd.DataFrame, raw: pd.DataFrame, engineered: pd.DataFrame, top_n: int = 8
) -> dict:
    """Prepare a true SHAP summary (beeswarm) payload for a custom frontend chart."""
    importance = global_importance(shap_rows)
    numeric_groups = [
        item["key"] for item in importance if item["key"] in NUMERIC_FEATURES
    ][:top_n]
    ordinal = {
        "Contract": {"Month-to-month": 0, "One year": 1, "Two year": 2},
        "InternetService": {"DSL": 0, "Fiber optic": 1, "No": 2},
    }
    engineered = engineered.copy()
    for col, mapping in ordinal.items():
        values = raw[col].astype(str).map(mapping)
        if values.notna().any():
            engineered[col] = values

    features = []
    candidate_groups = numeric_groups + [
        key for key in ["Contract", "InternetService"] if key not in numeric_groups
    ]
    for group in candidate_groups:
        if group not in engineered.columns:
            continue
        series = engineered[group]
        vals = pd.to_numeric(series, errors="coerce")
        if vals.notna().sum() == 0:
            continue
        lo, hi = float(vals.min()), float(vals.max())
        span = (hi - lo) or 1.0
        normalised = ((vals - lo) / span).clip(0, 1)
        points = []
        for i, (shap_value, norm, raw_value) in enumerate(
            zip(shap_rows[group].tolist(), normalised.tolist(), series.tolist())
        ):
            # Deterministic jitter keeps the chart stable between renders.
            jitter = ((i * 2654435761) % 1000) / 1000.0 - 0.5
            numeric_value = (
                float(raw_value)
                if isinstance(raw_value, (int, float, np.integer, np.floating))
                else raw_value
            )
            points.append(
                {
                    "x": round(float(shap_value), 4),
                    "y": round(jitter * 0.72, 3),
                    "color": round(float(norm), 3),
                    "value": round(numeric_value, 2)
                    if isinstance(numeric_value, float)
                    else numeric_value,
                }
            )
        features.append(
            {
                "key": group,
                "feature": pretty_feature(group),
                "points": points,
                "min": round(lo, 2),
                "max": round(hi, 2),
            }
        )
    return {"features": features[:top_n], "sample_size": int(len(shap_rows))}
