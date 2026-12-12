from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from backend import database
from backend.services import inference

router = APIRouter(tags=["Customers"])


@router.get("/customers", summary="Search and filter the customer book")
def list_customers(
    search: str | None = Query(default=None, max_length=80),
    risk: str | None = Query(default=None, pattern="^(low|medium|high)$"),
    contract: str | None = Query(default=None),
    internet: str | None = Query(default=None),
    segment_id: int | None = Query(default=None, ge=0, le=20),
    split: str | None = Query(default=None, pattern="^(train|test|unknown)$"),
    sort: str = Query(
        default="risk_desc",
        pattern="^(risk_desc|risk_asc|tenure_desc|tenure_asc|charges_desc|charges_asc|id_asc)$",
    ),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
):
    return database.list_customers(
        search=search,
        risk=risk,
        contract=contract,
        internet=internet,
        segment_id=segment_id,
        split=split,
        sort=sort,
        page=page,
        page_size=page_size,
    )


@router.get("/customers/{customer_id}", summary="Customer profile with live model output")
def get_customer(customer_id: str):
    customer = inference.get_customer_or_404(customer_id)
    features = inference.customer_to_raw(customer)
    prediction = inference.predict(features)
    explanation = inference.explain_features(features, top_n=10)
    recommendations = inference.recommendations_for(features, customer_id=customer_id)
    return {
        "customer": customer,
        "prediction": prediction,
        "explanation": explanation,
        "recommendations": recommendations,
    }


@router.get("/customers/{customer_id}/explain", summary="Local SHAP explanation")
def explain_customer(customer_id: str, top_n: int = Query(default=10, ge=3, le=26)):
    customer = inference.get_customer_or_404(customer_id)
    return inference.explain_features(inference.customer_to_raw(customer), top_n=top_n)


@router.get(
    "/customers/{customer_id}/recommendations",
    summary="Rule-based retention recommendations",
)
def customer_recommendations(customer_id: str):
    customer = inference.get_customer_or_404(customer_id)
    return inference.recommendations_for(
        inference.customer_to_raw(customer), customer_id=customer_id
    )


@router.get("/segments", summary="Segment summary for charts and the 3D universe")
def segments():
    summary = database.dashboard_summary()
    return {
        "segments": summary["segments"],
        "risk_distribution": summary["risk_distribution"],
        "profile": state_segmentation(),
    }


def state_segmentation():
    from backend.state import state

    return {
        "profiles": state.metadata.get("segmentation", {}).get("profiles", []),
        "silhouette": state.metadata.get("segmentation", {}).get("silhouette"),
        "note": state.metadata.get("segmentation", {}).get("note"),
    }
