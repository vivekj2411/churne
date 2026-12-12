from __future__ import annotations

from fastapi import APIRouter, Query

from backend import database
from backend.state import state

router = APIRouter(tags=["Dashboard"])


@router.get("/dashboard/summary", summary="Aggregated customer and risk analytics")
def dashboard_summary():
    summary = database.dashboard_summary()
    model = state.metadata.get("model", {})
    project = state.metadata.get("project", {})
    summary["model"] = {
        "name": model.get("name"),
        "algorithm": model.get("algorithm"),
        "version": project.get("model_version"),
        "threshold": model.get("threshold"),
        "test_metrics": model.get("test_metrics"),
        "validation_metrics": model.get("validation_metrics"),
        "trained_at": project.get("trained_at"),
        "selection_note": model.get("selection_note"),
        "selection_metric": model.get("selection_metric"),
        "majority_class_accuracy": model.get("majority_class_accuracy"),
        "risk_bands": model.get("risk_bands"),
    }
    summary["dataset"] = state.metadata.get("dataset", {})
    summary["segmentation"] = state.metadata.get("segmentation", {})
    return summary


@router.get("/universe", summary="Stratified customer sample for the 3D universe")
def universe(limit: int = Query(default=90, ge=24, le=150)):
    data = database.universe_sample(limit)
    data["model_version"] = state.model_version
    data["threshold"] = state.threshold
    data["risk_labels"] = {"low": "Low risk", "medium": "Medium risk", "high": "High risk"}
    return data


@router.get("/dashboard/cohorts", summary="Tenure, contract and internet cohorts")
def cohorts():
    summary = database.dashboard_summary()
    return {
        "tenure_bands": summary["tenure_bands"],
        "contracts": summary["contracts"],
        "internet": summary["internet"],
        "risk_distribution": summary["risk_distribution"],
    }
