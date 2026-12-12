"""Inference, SHAP, simulation, bulk scoring and recommendation glue."""
from __future__ import annotations

import io
import threading
from typing import Any

import numpy as np
import pandas as pd
from fastapi import HTTPException

from backend import database
from backend.schemas import CustomerFeatures
from backend.state import state
from ml.config import FEATURE_LABELS, RAW_FEATURES, risk_band
from ml.retention import build_recommendations
from ml.segmentation import assign_segments

RISK_LABELS = {"low": "Low risk", "medium": "Medium risk", "high": "High risk"}
NUMERIC_FIELDS = {"tenure", "MonthlyCharges", "TotalCharges"}
_simulation_lock = threading.Lock()
_explain_lock = threading.Lock()


def customer_to_raw(customer: dict) -> dict:
    return {field: customer[field] for field in RAW_FEATURES}


def _frame(features: dict) -> pd.DataFrame:
    return pd.DataFrame([{field: features[field] for field in RAW_FEATURES}])


def predict(features: dict, include_factors: bool = True) -> dict:
    if not state.loaded or state.model is None:
        raise HTTPException(status_code=503, detail="Model is not loaded")
    frame = _frame(features)
    probability = float(state.model.predict_proba(frame)[0, 1])
    band = risk_band(probability, state.threshold)
    result = {
        "probability": round(probability, 6),
        "predicted_label": int(probability >= state.threshold),
        "risk_band": band,
        "risk_label": RISK_LABELS[band],
        "threshold": state.threshold,
        "model_version": state.model_version,
        "top_factors": [],
    }
    if include_factors and state.explainer is not None:
        with _explain_lock:
            explanation = state.explainer.explain_row(frame, top_n=5)
        result["top_factors"] = explanation["factors"]
        result["base_value"] = explanation["base_value"]
    return result


def explain_features(features: dict, top_n: int = 10) -> dict:
    if not state.loaded or state.explainer is None:
        raise HTTPException(status_code=503, detail="Explainer is not loaded")
    frame = _frame(features)
    with _explain_lock:
        explanation = state.explainer.explain_row(frame, top_n=top_n)
    probability = explanation["probability"]
    band = risk_band(probability, state.threshold)
    explanation["risk_band"] = band
    explanation["risk_label"] = RISK_LABELS[band]
    explanation["caveat"] = (
        "SHAP values explain how the model combines the inputs for this profile. "
        "They describe associations learned from historical data, not causal effects."
    )
    return explanation


def get_customer_or_404(customer_id: str) -> dict:
    customer = database.get_customer(customer_id)
    if not customer:
        raise HTTPException(status_code=404, detail=f"Customer {customer_id} not found")
    return customer


def base_features_from_customer(customer_id: str) -> dict:
    customer = get_customer_or_404(customer_id)
    raw = customer_to_raw(customer)
    if raw["tenure"] is None:
        raw["tenure"] = int(state.feature_profile["defaults"]["tenure"])
    if raw["MonthlyCharges"] is None:
        raw["MonthlyCharges"] = float(state.feature_profile["defaults"]["MonthlyCharges"])
    if raw["TotalCharges"] is None:
        tenure = max(float(raw["tenure"] or 0), 0.0)
        monthly = max(float(raw["MonthlyCharges"] or 0), 0.0)
        raw["TotalCharges"] = 0.0 if tenure == 0 else round(monthly * tenure, 2)
    return raw


def simulate(payload) -> dict:
    base_raw: dict
    if payload.customer_id:
        base_raw = base_features_from_customer(payload.customer_id)
    else:
        base_raw = payload.base.model_dump()

    merged = {**base_raw, **payload.changes}
    try:
        validated = CustomerFeatures(**merged).model_dump()
    except Exception as exc:  # pydantic validation error -> readable 422
        raise HTTPException(status_code=422, detail=f"Invalid simulated values: {exc}") from exc

    with _simulation_lock:
        original = predict(base_raw, include_factors=False)
        simulated = predict(validated, include_factors=True)

    changed = []
    for field, new_value in payload.changes.items():
        old_value = base_raw.get(field)
        if str(old_value) == str(new_value):
            continue
        changed.append(
            {
                "field": field,
                "label": FEATURE_LABELS.get(field, field),
                "from": old_value,
                "to": new_value,
            }
        )

    delta = simulated["probability"] - original["probability"]
    return {
        "customerID": payload.customer_id,
        "original_probability": original["probability"],
        "simulated_probability": simulated["probability"],
        "delta": round(delta, 6),
        "delta_percentage_points": round(delta * 100, 2),
        "original_risk_band": original["risk_band"],
        "simulated_risk_band": simulated["risk_band"],
        "original_risk_label": original["risk_label"],
        "simulated_risk_label": simulated["risk_label"],
        "changed_attributes": changed,
        "simulated_features": validated,
        "top_factors": simulated["top_factors"],
        "threshold": state.threshold,
        "model_version": state.model_version,
        "disclaimer": (
            "This is a hypothetical model scenario, not a forecast or a guarantee. "
            "Changing an attribute in the simulator does not change the real customer "
            "record and does not establish that an intervention would retain the customer."
        ),
    }


def recommendations_for(features: dict, customer_id: str | None = None) -> dict:
    frame = _frame(features)
    with _explain_lock:
        explanation = state.explainer.explain_row(frame, top_n=8)
    result = build_recommendations(
        features,
        explanation["probability"],
        explanation["factors"],
        action_threshold=state.threshold,
    )
    if customer_id:
        result["customerID"] = customer_id
    result["top_factors"] = explanation["factors"][:5]
    return result


def _normalise_columns(columns) -> dict[str, str]:
    """Accept dataset headers and forgiving snake_case/case variants in CSVs."""
    canonical = {field.lower(): field for field in RAW_FEATURES}
    canonical["customerid"] = "customerID"
    output = {}
    for original in columns:
        key = str(original).strip().lower().replace("_", "").replace(" ", "")
        if key in canonical:
            output[original] = canonical[key]
    return output


def predict_bulk_csv(content: bytes) -> dict:
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    try:
        df = pd.read_csv(io.BytesIO(content), dtype=str, keep_default_na=False)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse CSV: {exc}") from exc
    if len(df) == 0:
        raise HTTPException(status_code=400, detail="CSV contains no data rows")
    if len(df) > 2000:
        raise HTTPException(
            status_code=400,
            detail="Please upload at most 2,000 rows per request for this demo.",
        )

    rename_map = _normalise_columns(df.columns)
    df = df.rename(columns=rename_map)
    # TotalCharges is optional so a file of new customers (tenure == 0) can
    # omit it; the pipeline imputes 0.0. All other model fields are required.
    missing = [
        field for field in RAW_FEATURES if field not in df.columns and field != "TotalCharges"
    ]
    if missing:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "CSV is missing required model columns",
                "missing": missing,
                "accepted_columns": RAW_FEATURES,
            },
        )

    profile = state.feature_profile
    valid_rows = []
    errors = []
    for index, row in df.iterrows():
        row_errors = []
        parsed: dict[str, Any] = {}
        for field in RAW_FEATURES:
            value = str(row.get(field, "")).strip() if field in df.columns else ""
            if value == "" and field == "TotalCharges":
                parsed[field] = np.nan
                continue
            if value == "":
                row_errors.append({"field": field, "message": "Value is required"})
                continue
            if field in NUMERIC_FIELDS:
                try:
                    number = float(value)
                except ValueError:
                    row_errors.append(
                        {"field": field, "message": f"'{value}' is not numeric"}
                    )
                    continue
                if field == "tenure":
                    if number < 0 or number > 100:
                        row_errors.append(
                            {"field": field, "message": "Tenure must be between 0 and 100"}
                        )
                        continue
                    parsed[field] = int(number)
                else:
                    if number < 0:
                        row_errors.append(
                            {"field": field, "message": "Charges cannot be negative"}
                        )
                        continue
                    parsed[field] = round(number, 2)
            else:
                allowed = profile["categorical"].get(field, {}).get("values", [])
                if allowed and value not in allowed:
                    row_errors.append(
                        {
                            "field": field,
                            "message": f"'{value}' is not an accepted value",
                        }
                    )
                    continue
                parsed[field] = value
        if row_errors:
            errors.append(
                {
                    "row": int(index) + 2,
                    "customerID": str(row.get("customerID", "")).strip() or None,
                    "errors": row_errors,
                }
            )
        else:
            parsed["customerID"] = str(row.get("customerID", "")).strip() or None
            parsed["_row"] = int(index) + 2
            valid_rows.append(parsed)

    if not valid_rows:
        return {
            "total_rows": int(len(df)),
            "valid_rows": 0,
            "invalid_rows": int(len(errors)),
            "summary": None,
            "predictions": [],
            "errors": errors[:200],
            "note": "No rows passed validation, so the model was not called.",
        }

    features_frame = pd.DataFrame(
        [{field: row[field] for field in RAW_FEATURES} for row in valid_rows]
    )
    probabilities = state.model.predict_proba(features_frame)[:, 1]
    segment_ids, segment_names = assign_segments(features_frame, state.segmentation)

    predictions = []
    for idx, row in enumerate(valid_rows):
        probability = float(probabilities[idx])
        band = risk_band(probability, state.threshold)
        predictions.append(
            {
                "row": row["_row"],
                "customerID": row.get("customerID"),
                "probability": round(probability, 6),
                "predicted_label": int(probability >= state.threshold),
                "risk_band": band,
                "risk_label": RISK_LABELS[band],
                "segment_id": int(segment_ids[idx]),
                "segment_name": segment_names[idx],
                "MonthlyCharges": row["MonthlyCharges"],
                "tenure": row["tenure"],
                "Contract": row["Contract"],
            }
        )
    predictions.sort(key=lambda item: item["probability"], reverse=True)
    bands = {"low": 0, "medium": 0, "high": 0}
    for item in predictions:
        bands[item["risk_band"]] += 1
    summary = {
        "average_probability": round(float(np.mean(probabilities)), 4),
        "expected_churners": round(float(np.sum(probabilities)), 2),
        "predicted_churners": int(sum(item["predicted_label"] for item in predictions)),
        "risk_counts": bands,
        "average_monthly_charges": round(
            float(np.mean(features_frame["MonthlyCharges"])), 2
        ),
        "expected_monthly_revenue_exposure": round(
            float(
                np.sum(
                    np.array(probabilities)
                    * features_frame["MonthlyCharges"].to_numpy(dtype=float)
                )
            ),
            2,
        ),
    }
    return {
        "total_rows": int(len(df)),
        "valid_rows": int(len(valid_rows)),
        "invalid_rows": int(len(errors)),
        "summary": summary,
        "predictions": predictions,
        "errors": errors[:200],
        "threshold": state.threshold,
        "model_version": state.model_version,
        "note": "Predictions are model estimates for hypothetical records. They do not guarantee outcomes.",
    }
