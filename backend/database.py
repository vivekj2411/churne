"""SQLite persistence for the customer book and the feedback ledger.

Customers are regenerated from the dataset and the saved model at startup.
Feedback lives in a separate table and is never merged into the original
training labels automatically.
"""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from backend.config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS customers (
    customer_id TEXT PRIMARY KEY,
    gender TEXT,
    senior_citizen INTEGER,
    partner TEXT,
    dependents TEXT,
    tenure INTEGER,
    phone_service TEXT,
    multiple_lines TEXT,
    internet_service TEXT,
    online_security TEXT,
    online_backup TEXT,
    device_protection TEXT,
    tech_support TEXT,
    streaming_tv TEXT,
    streaming_movies TEXT,
    contract TEXT,
    paperless_billing TEXT,
    payment_method TEXT,
    monthly_charges REAL,
    total_charges REAL,
    actual_churn INTEGER,
    predicted_probability REAL,
    predicted_label INTEGER,
    risk_band TEXT,
    segment_id INTEGER,
    segment_name TEXT,
    split TEXT
);

CREATE INDEX IF NOT EXISTS idx_customers_risk ON customers(risk_band);
CREATE INDEX IF NOT EXISTS idx_customers_probability ON customers(predicted_probability);
CREATE INDEX IF NOT EXISTS idx_customers_contract ON customers(contract);
CREATE INDEX IF NOT EXISTS idx_customers_segment ON customers(segment_id);

CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id TEXT NOT NULL UNIQUE,
    observed_churn INTEGER NOT NULL,
    notes TEXT,
    prediction_probability REAL NOT NULL,
    predicted_label INTEGER NOT NULL,
    threshold REAL NOT NULL,
    model_version TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_feedback_customer ON feedback(customer_id);

CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT
);
"""

RISK_LABELS = {"low": "Low risk", "medium": "Medium risk", "high": "High risk"}
CUSTOMER_COLUMNS = [
    "customer_id",
    "gender",
    "senior_citizen",
    "partner",
    "dependents",
    "tenure",
    "phone_service",
    "multiple_lines",
    "internet_service",
    "online_security",
    "online_backup",
    "device_protection",
    "tech_support",
    "streaming_tv",
    "streaming_movies",
    "contract",
    "paperless_billing",
    "payment_method",
    "monthly_charges",
    "total_charges",
    "actual_churn",
    "predicted_probability",
    "predicted_label",
    "risk_band",
    "segment_id",
    "segment_name",
    "split",
]


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db() -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)


def set_meta(key: str, value: str) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT INTO meta(key, value) VALUES (?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (key, value),
        )


def get_meta(key: str) -> str | None:
    with connect() as conn:
        row = conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else None


def sync_customers(frame: pd.DataFrame, model_version: str) -> int:
    """Replace the customer snapshot with fresh model predictions."""
    records = frame.copy()
    records["total_charges"] = records["total_charges"].where(
        records["total_charges"].notna(), None
    )
    rows = [
        tuple(
            None if pd.isna(value) else value
            for value in record
        )
        for record in records[CUSTOMER_COLUMNS].itertuples(index=False, name=None)
    ]
    now = datetime.now(timezone.utc).isoformat()
    with connect() as conn:
        conn.execute("DELETE FROM customers")
        placeholders = ",".join("?" for _ in CUSTOMER_COLUMNS)
        conn.executemany(
            f"INSERT INTO customers ({','.join(CUSTOMER_COLUMNS)}) VALUES ({placeholders})",
            rows,
        )
        conn.execute(
            "INSERT INTO meta(key, value) VALUES ('last_sync_at', ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (now,),
        )
        conn.execute(
            "INSERT INTO meta(key, value) VALUES ('model_version', ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (model_version,),
        )
    return len(rows)


def row_to_customer(row: sqlite3.Row) -> dict:
    return {
        "customerID": row["customer_id"],
        "gender": row["gender"],
        "SeniorCitizen": int(row["senior_citizen"] or 0),
        "Partner": row["partner"],
        "Dependents": row["dependents"],
        "tenure": int(row["tenure"] or 0),
        "PhoneService": row["phone_service"],
        "MultipleLines": row["multiple_lines"],
        "InternetService": row["internet_service"],
        "OnlineSecurity": row["online_security"],
        "OnlineBackup": row["online_backup"],
        "DeviceProtection": row["device_protection"],
        "TechSupport": row["tech_support"],
        "StreamingTV": row["streaming_tv"],
        "StreamingMovies": row["streaming_movies"],
        "Contract": row["contract"],
        "PaperlessBilling": row["paperless_billing"],
        "PaymentMethod": row["payment_method"],
        "MonthlyCharges": round(float(row["monthly_charges"] or 0), 2),
        "TotalCharges": (
            round(float(row["total_charges"]), 2)
            if row["total_charges"] is not None
            else None
        ),
        "actual_churn": bool(row["actual_churn"]),
        "predicted_probability": round(float(row["predicted_probability"]), 6),
        "predicted_label": int(row["predicted_label"]),
        "risk_band": row["risk_band"],
        "risk_label": RISK_LABELS.get(row["risk_band"], row["risk_band"]),
        "segment_id": int(row["segment_id"]) if row["segment_id"] is not None else None,
        "segment_name": row["segment_name"],
        "split": row["split"],
    }


def list_customers(
    search: str | None = None,
    risk: str | None = None,
    contract: str | None = None,
    internet: str | None = None,
    segment_id: int | None = None,
    split: str | None = None,
    sort: str = "risk_desc",
    page: int = 1,
    page_size: int = 20,
) -> dict:
    where: list[str] = []
    params: list = []
    if search:
        where.append("(customer_id LIKE ? OR segment_name LIKE ?)")
        params.extend([f"%{search}%", f"%{search}%"])
    if risk:
        where.append("risk_band = ?")
        params.append(risk)
    if contract:
        where.append("contract = ?")
        params.append(contract)
    if internet:
        where.append("internet_service = ?")
        params.append(internet)
    if segment_id is not None:
        where.append("segment_id = ?")
        params.append(segment_id)
    if split:
        where.append("split = ?")
        params.append(split)
    where_sql = f"WHERE {' AND '.join(where)}" if where else ""

    order_map = {
        "risk_desc": "predicted_probability DESC, customer_id ASC",
        "risk_asc": "predicted_probability ASC, customer_id ASC",
        "tenure_desc": "tenure DESC, customer_id ASC",
        "tenure_asc": "tenure ASC, customer_id ASC",
        "charges_desc": "monthly_charges DESC, customer_id ASC",
        "charges_asc": "monthly_charges ASC, customer_id ASC",
        "id_asc": "customer_id ASC",
    }
    order_sql = order_map.get(sort, order_map["risk_desc"])
    page = max(page, 1)
    page_size = min(max(page_size, 1), 100)
    offset = (page - 1) * page_size

    with connect() as conn:
        total = conn.execute(
            f"SELECT COUNT(*) AS n FROM customers {where_sql}", params
        ).fetchone()["n"]
        rows = conn.execute(
            f"SELECT * FROM customers {where_sql} ORDER BY {order_sql} LIMIT ? OFFSET ?",
            params + [page_size, offset],
        ).fetchall()

    return {
        "items": [row_to_customer(row) for row in rows],
        "total": int(total),
        "page": page,
        "page_size": page_size,
        "pages": max((int(total) + page_size - 1) // page_size, 1),
    }


def get_customer(customer_id: str) -> dict | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT * FROM customers WHERE customer_id = ?", (customer_id,)
        ).fetchone()
    return row_to_customer(row) if row else None


def customer_exists(customer_id: str) -> bool:
    with connect() as conn:
        row = conn.execute(
            "SELECT 1 FROM customers WHERE customer_id = ?", (customer_id,)
        ).fetchone()
    return row is not None


def risk_counts() -> dict:
    with connect() as conn:
        rows = conn.execute(
            "SELECT risk_band, COUNT(*) AS n FROM customers GROUP BY risk_band"
        ).fetchall()
    return {row["risk_band"]: int(row["n"]) for row in rows}


def dashboard_summary() -> dict:
    with connect() as conn:
        totals = conn.execute(
            """
            SELECT COUNT(*) AS total_customers,
                   SUM(actual_churn) AS churned_customers,
                   AVG(actual_churn) AS observed_churn_rate,
                   AVG(predicted_probability) AS avg_probability,
                   SUM(predicted_label) AS predicted_churners,
                   AVG(monthly_charges) AS avg_monthly_charges,
                   SUM(monthly_charges) AS total_monthly_revenue,
                   SUM(CASE WHEN risk_band='high' THEN monthly_charges ELSE 0 END) AS high_risk_monthly,
                   SUM(predicted_probability * monthly_charges) AS weighted_monthly_exposure
            FROM customers
            """
        ).fetchone()
        risk_rows = conn.execute(
            """
            SELECT risk_band, COUNT(*) AS n, AVG(actual_churn) AS churn_rate,
                   AVG(predicted_probability) AS avg_probability,
                   AVG(monthly_charges) AS avg_monthly, SUM(monthly_charges) AS monthly_revenue
            FROM customers GROUP BY risk_band
            """
        ).fetchall()
        contract_rows = conn.execute(
            """
            SELECT contract, COUNT(*) AS n, AVG(actual_churn) AS churn_rate,
                   AVG(predicted_probability) AS avg_probability,
                   SUM(CASE WHEN risk_band='high' THEN 1 ELSE 0 END) AS high_risk
            FROM customers GROUP BY contract
            """
        ).fetchall()
        internet_rows = conn.execute(
            """
            SELECT internet_service AS service, COUNT(*) AS n,
                   AVG(actual_churn) AS churn_rate,
                   AVG(predicted_probability) AS avg_probability
            FROM customers GROUP BY internet_service
            """
        ).fetchall()
        tenure_rows = conn.execute(
            """
            SELECT CASE
                     WHEN tenure <= 12 THEN '0–12'
                     WHEN tenure <= 24 THEN '13–24'
                     WHEN tenure <= 48 THEN '25–48'
                     ELSE '49+'
                   END AS band,
                   COUNT(*) AS n, AVG(actual_churn) AS churn_rate,
                   AVG(predicted_probability) AS avg_probability
            FROM customers GROUP BY band
            """
        ).fetchall()
        segment_rows = conn.execute(
            """
            SELECT segment_id, segment_name, COUNT(*) AS n,
                   AVG(actual_churn) AS churn_rate,
                   AVG(predicted_probability) AS avg_probability,
                   AVG(monthly_charges) AS avg_monthly,
                   AVG(tenure) AS avg_tenure
            FROM customers GROUP BY segment_id, segment_name
            ORDER BY avg_probability DESC
            """
        ).fetchall()
        top_risk = conn.execute(
            """
            SELECT * FROM customers ORDER BY predicted_probability DESC LIMIT 6
            """
        ).fetchall()
        feedback_count = conn.execute("SELECT COUNT(*) AS n FROM feedback").fetchone()["n"]

    total = int(totals["total_customers"] or 0)
    risk_order = ["low", "medium", "high"]
    risk_map = {row["risk_band"]: row for row in risk_rows}
    risk_distribution = []
    for band in risk_order:
        row = risk_map.get(band)
        count = int(row["n"]) if row else 0
        risk_distribution.append(
            {
                "risk_band": band,
                "label": RISK_LABELS[band],
                "count": count,
                "share": round(count / total, 4) if total else 0,
                "churn_rate": round(float(row["churn_rate"]), 4) if row else 0,
                "avg_probability": round(float(row["avg_probability"]), 4) if row else 0,
                "avg_monthly": round(float(row["avg_monthly"]), 2) if row else 0,
                "monthly_revenue": round(float(row["monthly_revenue"]), 2) if row else 0,
            }
        )

    tenure_order = {"0–12": 0, "13–24": 1, "25–48": 2, "49+": 3}
    return {
        "totals": {
            "total_customers": total,
            "churned_customers": int(totals["churned_customers"] or 0),
            "observed_churn_rate": round(float(totals["observed_churn_rate"] or 0), 4),
            "avg_probability": round(float(totals["avg_probability"] or 0), 4),
            "predicted_churners": int(totals["predicted_churners"] or 0),
            "avg_monthly_charges": round(float(totals["avg_monthly_charges"] or 0), 2),
            "total_monthly_revenue": round(float(totals["total_monthly_revenue"] or 0), 2),
            "high_risk_monthly_revenue": round(float(totals["high_risk_monthly"] or 0), 2),
            "weighted_monthly_exposure": round(
                float(totals["weighted_monthly_exposure"] or 0), 2
            ),
            "feedback_records": int(feedback_count),
        },
        "risk_distribution": risk_distribution,
        "contracts": [
            {
                "contract": row["contract"],
                "n": int(row["n"]),
                "churn_rate": round(float(row["churn_rate"]), 4),
                "avg_probability": round(float(row["avg_probability"]), 4),
                "high_risk": int(row["high_risk"]),
            }
            for row in contract_rows
        ],
        "internet": [
            {
                "service": row["service"],
                "n": int(row["n"]),
                "churn_rate": round(float(row["churn_rate"]), 4),
                "avg_probability": round(float(row["avg_probability"]), 4),
            }
            for row in internet_rows
        ],
        "tenure_bands": sorted(
            [
                {
                    "band": row["band"],
                    "n": int(row["n"]),
                    "churn_rate": round(float(row["churn_rate"]), 4),
                    "avg_probability": round(float(row["avg_probability"]), 4),
                }
                for row in tenure_rows
            ],
            key=lambda item: tenure_order.get(item["band"], 99),
        ),
        "segments": [
            {
                "segment_id": int(row["segment_id"]),
                "name": row["segment_name"],
                "n": int(row["n"]),
                "churn_rate": round(float(row["churn_rate"]), 4),
                "avg_probability": round(float(row["avg_probability"]), 4),
                "avg_monthly": round(float(row["avg_monthly"]), 2),
                "avg_tenure": round(float(row["avg_tenure"]), 1),
            }
            for row in segment_rows
        ],
        "top_risk": [row_to_customer(row) for row in top_risk],
    }


def universe_sample(limit: int = 90) -> dict:
    limit = min(max(limit, 24), 150)
    quotas = {
        "high": max(6, round(limit * 0.38)),
        "medium": max(6, round(limit * 0.34)),
        "low": max(6, limit - round(limit * 0.38) - round(limit * 0.34)),
    }
    rows: list[sqlite3.Row] = []
    with connect() as conn:
        for band, quota in quotas.items():
            rows.extend(
                conn.execute(
                    "SELECT * FROM customers WHERE risk_band = ? ORDER BY RANDOM() LIMIT ?",
                    (band, quota),
                ).fetchall()
            )
        counts = conn.execute(
            "SELECT risk_band, COUNT(*) AS n FROM customers GROUP BY risk_band"
        ).fetchall()
    return {
        "customers": [row_to_customer(row) for row in rows],
        "counts": {row["risk_band"]: int(row["n"]) for row in counts},
        "sample_size": len(rows),
    }


def record_feedback(
    customer_id: str,
    observed_churn: bool,
    notes: str | None,
    probability: float,
    predicted_label: int,
    threshold: float,
    model_version: str,
) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    with connect() as conn:
        existing = conn.execute(
            "SELECT id FROM feedback WHERE customer_id = ?", (customer_id,)
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE feedback
                SET observed_churn = ?, notes = ?, prediction_probability = ?,
                    predicted_label = ?, threshold = ?, model_version = ?, updated_at = ?
                WHERE customer_id = ?
                """,
                (
                    int(observed_churn),
                    notes,
                    probability,
                    int(predicted_label),
                    threshold,
                    model_version,
                    now,
                    customer_id,
                ),
            )
            feedback_id = existing["id"]
        else:
            cursor = conn.execute(
                """
                INSERT INTO feedback
                (customer_id, observed_churn, notes, prediction_probability,
                 predicted_label, threshold, model_version, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    customer_id,
                    int(observed_churn),
                    notes,
                    probability,
                    int(predicted_label),
                    threshold,
                    model_version,
                    now,
                    now,
                ),
            )
            feedback_id = cursor.lastrowid
        row = conn.execute(
            "SELECT * FROM feedback WHERE id = ?", (feedback_id,)
        ).fetchone()
    return feedback_row(row)


def feedback_row(row: sqlite3.Row) -> dict:
    return {
        "id": int(row["id"]),
        "customerID": row["customer_id"],
        "observed_churn": bool(row["observed_churn"]),
        "notes": row["notes"],
        "prediction_probability": round(float(row["prediction_probability"]), 6),
        "predicted_label": int(row["predicted_label"]),
        "threshold": round(float(row["threshold"]), 4),
        "model_version": row["model_version"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_feedback(limit: int = 100) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            """
            SELECT f.*, c.segment_name, c.tenure, c.monthly_charges, c.risk_band
            FROM feedback f
            LEFT JOIN customers c ON c.customer_id = f.customer_id
            ORDER BY f.updated_at DESC
            LIMIT ?
            """,
            (min(max(limit, 1), 500),),
        ).fetchall()
    output = []
    for row in rows:
        item = feedback_row(row)
        item["segment_name"] = row["segment_name"]
        item["tenure"] = row["tenure"]
        item["monthly_charges"] = row["monthly_charges"]
        item["risk_band"] = row["risk_band"]
        output.append(item)
    return output


def delete_feedback(feedback_id: int | None = None) -> int:
    with connect() as conn:
        if feedback_id is None:
            cursor = conn.execute("DELETE FROM feedback")
        else:
            cursor = conn.execute("DELETE FROM feedback WHERE id = ?", (feedback_id,))
        return cursor.rowcount


def feedback_export_frame() -> pd.DataFrame:
    with connect() as conn:
        frame = pd.read_sql_query(
            """
            SELECT f.customer_id AS customerID, c.gender, c.senior_citizen AS SeniorCitizen,
                   c.partner AS Partner, c.dependents AS Dependents, c.tenure,
                   c.phone_service AS PhoneService, c.multiple_lines AS MultipleLines,
                   c.internet_service AS InternetService, c.online_security AS OnlineSecurity,
                   c.online_backup AS OnlineBackup, c.device_protection AS DeviceProtection,
                   c.tech_support AS TechSupport, c.streaming_tv AS StreamingTV,
                   c.streaming_movies AS StreamingMovies, c.contract AS Contract,
                   c.paperless_billing AS PaperlessBilling, c.payment_method AS PaymentMethod,
                   c.monthly_charges AS MonthlyCharges, c.total_charges AS TotalCharges,
                   f.observed_churn, f.prediction_probability, f.predicted_label,
                   f.threshold, f.model_version, f.notes, f.created_at, f.updated_at
            FROM feedback f JOIN customers c ON c.customer_id = f.customer_id
            ORDER BY f.updated_at DESC
            """,
            conn,
        )
    if frame["observed_churn"].dtype == object:
        frame["observed_churn"] = frame["observed_churn"].astype(int)
    return frame


def save_json_meta(key: str, value: dict) -> None:
    set_meta(key, json.dumps(value))
