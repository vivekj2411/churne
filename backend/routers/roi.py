from __future__ import annotations

from fastapi import APIRouter

from backend.schemas import ROIRequest
from ml.retention import calculate_roi

router = APIRouter(tags=["Retention ROI"])


@router.post("/roi", summary="Hypothetical retention ROI arithmetic")
def roi(payload: ROIRequest):
    return calculate_roi(
        customers=payload.customers,
        monthly_revenue_per_customer=payload.monthly_revenue_per_customer,
        churn_probability=payload.churn_probability,
        campaign_cost_per_customer=payload.campaign_cost_per_customer,
        expected_retention_rate=payload.expected_retention_rate,
        clv_months=payload.clv_months,
    )


@router.get("/roi/cohort", summary="Model-derived starting assumptions for the ROI page")
def roi_cohort():
    from backend import database

    summary = database.dashboard_summary()
    high = next(
        (row for row in summary["risk_distribution"] if row["risk_band"] == "high"),
        None,
    )
    totals = summary["totals"]
    return {
        "high_risk_customers": high["count"] if high else 0,
        "average_probability_high_risk": high["avg_probability"] if high else 0,
        "average_monthly_charges_high_risk": high["avg_monthly"] if high else 0,
        "model_weighted_monthly_exposure": totals["weighted_monthly_exposure"],
        "high_risk_monthly_revenue": totals["high_risk_monthly_revenue"],
        "note": (
            "These are descriptive figures from the current customer snapshot and model "
            "outputs, intended only to pre-fill a hypothetical scenario."
        ),
        "suggested_assumptions": {
            "customers": high["count"] if high else 0,
            "monthly_revenue_per_customer": high["avg_monthly"] if high else 0,
            "churn_probability": 0.65,
            "campaign_cost_per_customer": 18,
            "expected_retention_rate": 0.22,
            "clv_months": 24,
        },
    }
