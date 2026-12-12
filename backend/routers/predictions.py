from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, UploadFile

from backend.schemas import (
    CustomerFeatures,
    PredictionRequest,
    SimulationRequest,
)
from backend.services import inference

router = APIRouter(tags=["Predictions & simulation"])


@router.post("/predict", summary="Score one customer with the live model")
def predict(payload: PredictionRequest):
    features = payload.model_dump(exclude={"explain"})
    return inference.predict(features, include_factors=payload.explain)


@router.post("/predict/explain", summary="Explain a hypothetical profile")
def explain(payload: CustomerFeatures):
    return inference.explain_features(payload.model_dump(), top_n=10)


@router.post("/simulate", summary="What-if retention simulation")
def simulate(payload: SimulationRequest):
    return inference.simulate(payload)


@router.post("/recommendations", summary="Recommendations for a hypothetical profile")
def recommendations(payload: CustomerFeatures):
    return inference.recommendations_for(payload.model_dump())


@router.post("/predict/bulk", summary="Bulk score a CSV of customer records")
async def predict_bulk(file: UploadFile = File(...)):
    content = await file.read()
    if len(content) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV must be smaller than 8 MB")
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file")
    return inference.predict_bulk_csv(content)
