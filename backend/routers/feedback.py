from __future__ import annotations

import io
from datetime import datetime, timezone

import numpy as np
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)

from backend import database
from backend.schemas import FeedbackCreate
from backend.services import inference
from backend.state import state

router = APIRouter(tags=["Feedback loop"])


@router.get("/feedback", summary="Recorded outcomes in the feedback ledger")
def list_feedback(limit: int = Query(default=100, ge=1, le=500)):
    rows = database.list_feedback(limit=limit)
    return {"items": rows, "count": len(rows)}


@router.get("/feedback/performance", summary="Observed performance on feedback records")
def feedback_performance():
    rows = database.list_feedback(limit=500)
    n = len(rows)
    current_test = state.metadata.get("model", {}).get("test_metrics", {})
    base = {
        "n": n,
        "current_model_test": current_test,
        "model_version": state.model_version,
        "retraining": {
            "feedback_records": n,
            "note": (
                "Feedback is stored separately and is not used to retrain the production "
                "model automatically. A future retraining run must be reviewed, versioned "
                "and evaluated on a clean holdout before deployment."
            ),
        },
        "note": (
            "Metrics below are computed only on recorded feedback, which is a convenience "
            "sample chosen by the demo administrator. They are not a replacement for the "
            "held-out evaluation."
        ),
    }
    if n == 0:
        base.update(
            {
                "metrics": None,
                "confusion_matrix": None,
                "class_balance": {"churned": 0, "stayed": 0},
                "prediction_vs_observed": [],
            }
        )
        return base

    y_true = np.array([int(row["observed_churn"]) for row in rows])
    y_pred = np.array([int(row["predicted_label"]) for row in rows])
    proba = np.array([float(row["prediction_probability"]) for row in rows])
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()
    metrics = {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": (
            round(float(roc_auc_score(y_true, proba)), 4)
            if len(np.unique(y_true)) > 1
            else None
        ),
        "brier": round(float(np.mean((proba - y_true) ** 2)), 4),
    }
    base.update(
        {
            "metrics": metrics,
            "confusion_matrix": {
                "tn": int(tn),
                "fp": int(fp),
                "fn": int(fn),
                "tp": int(tp),
            },
            "class_balance": {
                "churned": int(y_true.sum()),
                "stayed": int((1 - y_true).sum()),
            },
            "prediction_vs_observed": [
                {
                    "customerID": row["customerID"],
                    "prediction_probability": row["prediction_probability"],
                    "predicted_label": row["predicted_label"],
                    "observed_churn": row["observed_churn"],
                    "correct": bool(row["predicted_label"] == int(row["observed_churn"])),
                    "risk_band": row["risk_band"],
                    "segment_name": row["segment_name"],
                    "updated_at": row["updated_at"],
                }
                for row in rows
            ],
        }
    )
    return base


@router.get("/feedback/customer/{customer_id}", summary="Feedback recorded for one customer")
def customer_feedback(customer_id: str):
    rows = database.list_feedback(limit=500)
    for row in rows:
        if row["customerID"] == customer_id:
            return {"feedback": row}
    return {"feedback": None}


@router.post("/feedback", summary="Record a subsequent churn/stay outcome")
def create_feedback(payload: FeedbackCreate):
    customer = inference.get_customer_or_404(payload.customer_id)
    features = inference.customer_to_raw(customer)
    prediction = inference.predict(features, include_factors=False)
    item = database.record_feedback(
        customer_id=payload.customer_id,
        observed_churn=payload.observed_churn,
        notes=payload.notes,
        probability=prediction["probability"],
        predicted_label=prediction["predicted_label"],
        threshold=prediction["threshold"],
        model_version=state.model_version,
    )
    return {
        "feedback": item,
        "message": (
            "Outcome saved to the feedback ledger. Original training labels were not "
            "modified and the production model was not retrained."
        ),
    }


@router.delete("/feedback/{feedback_id}", summary="Delete one feedback record")
def delete_one(feedback_id: int):
    deleted = database.delete_feedback(feedback_id)
    if deleted == 0:
        raise HTTPException(status_code=404, detail="Feedback record not found")
    return {"deleted": deleted}


@router.delete("/feedback", summary="Clear all demo feedback")
def clear_feedback():
    deleted = database.delete_feedback(None)
    return {"deleted": deleted, "message": "Demo feedback ledger cleared."}


@router.get("/feedback/export", summary="Export labelled feedback for future review")
def export_feedback():
    frame = database.feedback_export_frame()
    if len(frame) == 0:
        raise HTTPException(status_code=404, detail="No feedback records to export")
    buffer = io.StringIO()
    buffer.write(
        f"# CHURNE feedback export · {datetime.now(timezone.utc).isoformat()} · model {state.model_version}\n"
    )
    frame.to_csv(buffer, index=False)
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="churne_feedback_export.csv"'
        },
    )
