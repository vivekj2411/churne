from __future__ import annotations

from fastapi import APIRouter

from backend import database
from backend.state import state

router = APIRouter(tags=["Project"])


@router.get("/health", summary="Service and model health")
def health():
    return {
        "status": "ok" if state.loaded else "starting",
        "model_loaded": state.loaded,
        "model_version": state.model_version,
        "api_version": "1.0.0",
        "customer_count": state.customer_count,
        "last_sync_at": state.last_sync_at,
        "loaded_at": state.loaded_at,
        "threshold": state.threshold,
    }


@router.get("/meta/project", summary="Project, dataset and governance information")
def project():
    metadata = state.metadata
    return {
        "project": metadata.get("project", {}),
        "dataset": metadata.get("dataset", {}),
        "segmentation": metadata.get("segmentation", {}),
        "model": {
            "name": metadata.get("model", {}).get("name"),
            "algorithm": metadata.get("model", {}).get("algorithm"),
            "threshold": metadata.get("model", {}).get("threshold"),
            "input_features": metadata.get("model", {}).get("input_features"),
            "excluded_sensitive_features": metadata.get("model", {}).get("excluded_sensitive_features"),
            "limitations": metadata.get("model", {}).get("limitations"),
        },
        "attribution": {
            "dataset": "IBM Telco Customer Churn",
            "source": "https://github.com/IBM/telco-customer-churn-on-icp4d",
            "note": (
                "Public sample dataset used for an educational portfolio project. "
                "See docs/DATASET.md for attribution and usage notes."
            ),
        },
        "governance": {
            "excluded_sensitive_features": ["gender", "SeniorCitizen"],
            "automatic_retraining": False,
            "explanation_caveat": (
                "SHAP values describe model associations, not causal effects. "
                "Recommendations and ROI figures are decision support, not guarantees."
            ),
            "human_review_required": True,
        },
        "feedback_records": len(database.list_feedback(limit=500)),
        "docs_url": "/docs",
        "api_prefix": "/api",
    }


@router.get("/meta/endpoints", summary="API surface used by the frontend")
def endpoints():
    return {
        "api_prefix": "/api",
        "groups": [
            {
                "name": "Customers",
                "endpoints": [
                    {"method": "GET", "path": "/api/customers", "purpose": "Search, filter and paginate customers"},
                    {"method": "GET", "path": "/api/customers/{id}", "purpose": "Profile, live prediction, SHAP and recommendations"},
                    {"method": "GET", "path": "/api/customers/{id}/explain", "purpose": "Local SHAP explanation"},
                    {"method": "GET", "path": "/api/customers/{id}/recommendations", "purpose": "Auditable retention rules"},
                ],
            },
            {
                "name": "Scoring",
                "endpoints": [
                    {"method": "POST", "path": "/api/predict", "purpose": "Score one customer with the saved model"},
                    {"method": "POST", "path": "/api/predict/bulk", "purpose": "Bulk CSV scoring"},
                    {"method": "POST", "path": "/api/simulate", "purpose": "What-if scenario comparison"},
                    {"method": "POST", "path": "/api/recommendations", "purpose": "Recommendations for a hypothetical profile"},
                ],
            },
            {
                "name": "Model & governance",
                "endpoints": [
                    {"method": "GET", "path": "/api/model/info", "purpose": "Version, dataset and configuration"},
                    {"method": "GET", "path": "/api/model/metrics", "purpose": "Comparison, ROC/PR curves and final metrics"},
                    {"method": "GET", "path": "/api/model/health", "purpose": "Calibration, fairness, drift and limitations"},
                    {"method": "GET", "path": "/api/model/explainability", "purpose": "Global SHAP importance and beeswarm sample"},
                    {"method": "GET", "path": "/api/model/plots/{name}", "purpose": "Generated evaluation plots"},
                ],
            },
            {
                "name": "Analytics & planning",
                "endpoints": [
                    {"method": "GET", "path": "/api/dashboard/summary", "purpose": "Risk distribution, cohorts and KPIs"},
                    {"method": "GET", "path": "/api/universe", "purpose": "Stratified sample for 3D visualisation"},
                    {"method": "GET", "path": "/api/segments", "purpose": "Segment profiles and counts"},
                    {"method": "POST", "path": "/api/roi", "purpose": "Hypothetical retention ROI"},
                    {"method": "GET", "path": "/api/roi/cohort", "purpose": "Model-derived ROI starting assumptions"},
                ],
            },
            {
                "name": "Feedback",
                "endpoints": [
                    {"method": "GET", "path": "/api/feedback", "purpose": "Recorded outcomes"},
                    {"method": "POST", "path": "/api/feedback", "purpose": "Record a subsequent outcome"},
                    {"method": "GET", "path": "/api/feedback/performance", "purpose": "Observed performance on feedback"},
                    {"method": "GET", "path": "/api/feedback/export", "purpose": "Export labelled feedback CSV"},
                    {"method": "DELETE", "path": "/api/feedback", "purpose": "Clear demo feedback"},
                ],
            },
        ],
    }
