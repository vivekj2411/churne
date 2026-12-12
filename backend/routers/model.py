from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from backend.config import PROJECT_ROOT
from backend.state import state

router = APIRouter(tags=["Model"])


@router.get("/model/info", summary="Model, dataset and segmentation metadata")
def model_info():
    return {
        "project": state.metadata.get("project", {}),
        "model": state.metadata.get("model", {}),
        "dataset": state.metadata.get("dataset", {}),
        "segmentation": state.metadata.get("segmentation", {}),
        "last_sync_at": state.last_sync_at,
        "customer_count": state.customer_count,
    }


@router.get("/model/metrics", summary="Validation and holdout metrics")
def model_metrics():
    return {
        "comparison": state.metrics.get("comparison", []),
        "curves": state.metrics.get("curves", {}),
        "final_model": state.metrics.get("final_model"),
        "selection_metric": state.metrics.get("selection_metric"),
        "selection_note": state.metrics.get("selection_note"),
        "threshold": state.metrics.get("threshold"),
        "final_validation": state.metrics.get("final_validation"),
        "final_test": state.metrics.get("final_test"),
        "majority_class_accuracy": state.metrics.get("majority_class_accuracy"),
        "baseline_churn_rate": state.metrics.get("baseline_churn_rate"),
        "calibration": state.metadata.get("model", {}).get("calibration"),
        "roc_auc_ci": state.metadata.get("model", {}).get("roc_auc_ci"),
        "selection_method": state.metadata.get("model", {}).get("selection_method"),
    }


@router.get("/model/health", summary="Fairness, calibration, drift and limitations")
def model_health():
    model = state.metadata.get("model", {})
    project = state.metadata.get("project", {})
    return {
        "model_name": model.get("name"),
        "model_version": project.get("model_version"),
        "trained_at": project.get("trained_at"),
        "training_date_display": project.get("training_date_display"),
        "dataset": state.metadata.get("dataset", {}),
        "test_metrics": model.get("test_metrics"),
        "validation_metrics": model.get("validation_metrics"),
        "majority_class_accuracy": model.get("majority_class_accuracy"),
        "selection_metric": model.get("selection_metric"),
        "selection_score": model.get("selection_score"),
        "calibration": model.get("calibration"),
        "calibration_method": model.get("calibration_method"),
        "fairness": model.get("fairness"),
        "drift": model.get("drift"),
        "roc_auc_ci": model.get("roc_auc_ci"),
        "limitations": model.get("limitations", []),
        "protected_features_note": (
            "Gender and senior-citizen status are excluded from the model inputs. "
            "They are used only for post-hoc fairness auditing."
        ),
        "threshold": model.get("threshold"),
        "risk_bands": model.get("risk_bands"),
        "environment": {
            "python": project.get("python"),
            "scikit_learn": project.get("scikit_learn"),
            "pandas": project.get("pandas"),
            "numpy": project.get("numpy"),
        },
    }


@router.get("/model/explainability", summary="Global and local SHAP data")
def explainability():
    return {
        "importance": state.shap_data.get("importance", []),
        "beeswarm": state.shap_data.get("beeswarm", {}),
        "excluded_features": ["gender", "SeniorCitizen"],
        "caveat": (
            "SHAP values attribute the model's output to features for a given profile. "
            "They are associations learned from historical data, not causal effects, and "
            "they do not prove that changing a feature will change real-world churn."
        ),
        "method": (
            "TreeSHAP for tree-based models or LinearSHAP for logistic regression, computed "
            "on the saved preprocessing pipeline. One-hot categories are grouped back to "
            "their parent feature for business readability."
        ),
    }


@router.get("/model/features", summary="Input schema, allowed values and slider ranges")
def feature_profile():
    return state.feature_profile


@router.get("/model/plots/{filename}", summary="Serve a generated evaluation plot")
def plot(filename: str):
    allowed = set(state.metadata.get("model", {}).get("plots", {}).values())
    if filename not in allowed:
        raise HTTPException(status_code=404, detail="Plot not found")
    path = Path(PROJECT_ROOT) / "models" / "plots" / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Plot file is missing")
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "public, max-age=3600"})
