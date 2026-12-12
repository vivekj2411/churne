"""API-level tests using a temporary SQLite database."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest

DB_FILE = Path(tempfile.gettempdir()) / "churne_test.db"
os.environ["CHURNE_DB_PATH"] = str(DB_FILE)

# Remove any stale database from a previous run before importing the app.
for suffix in ("", "-wal", "-shm"):
    candidate = Path(str(DB_FILE) + suffix)
    if candidate.exists():
        candidate.unlink()

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402
from backend.state import state  # noqa: E402
from ml.config import RAW_DATA_PATH  # noqa: E402

FEATURE_PAYLOAD = {
    "Partner": "No",
    "Dependents": "No",
    "tenure": 2,
    "PhoneService": "Yes",
    "MultipleLines": "No",
    "InternetService": "Fiber optic",
    "OnlineSecurity": "No",
    "OnlineBackup": "No",
    "DeviceProtection": "No",
    "TechSupport": "No",
    "StreamingTV": "No",
    "StreamingMovies": "No",
    "Contract": "Month-to-month",
    "PaperlessBilling": "Yes",
    "PaymentMethod": "Electronic check",
    "MonthlyCharges": 70.7,
    "TotalCharges": 151.65,
}


def medium_risk_payload(client: TestClient) -> dict:
    listing = client.get("/api/customers", params={"risk": "medium", "page": 1, "page_size": 1})
    assert listing.status_code == 200
    items = listing.json()["items"]
    assert items, "expected at least one medium-risk customer"
    customer = items[0]
    return {key: customer[key] for key in FEATURE_PAYLOAD}


@pytest.fixture(scope="module")
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


def test_api_root(client: TestClient) -> None:
    response = client.get("/api")
    assert response.status_code == 200
    body = response.json()
    assert body["name"].startswith("CHURN")
    assert body["model_version"].startswith("churn-")


def test_health_probe(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True
    assert 0.0 <= body["probe_probability"] <= 1.0


def test_health_returns_503_when_model_is_unloaded(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(state, "model", None)
    response = client.get("/health")
    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"


def test_spa_deep_links_serve_the_app(client: TestClient) -> None:
    for path in ("/app", "/app/universe", "/app/customers/4910-GMJOT", "/dashboard"):
        response = client.get(path)
        assert response.status_code == 200, path
        assert "text/html" in response.headers["content-type"]
        assert '<div id="root">' in response.text


def test_missing_assets_and_api_routes_stay_404(client: TestClient) -> None:
    asset = client.get("/assets/does-not-exist.js")
    assert asset.status_code == 404

    api = client.get("/api/does-not-exist")
    assert api.status_code == 404
    assert api.headers["content-type"].startswith("application/json")


def test_dashboard_summary(client: TestClient) -> None:
    response = client.get("/api/dashboard/summary")
    assert response.status_code == 200
    totals = response.json()["totals"]
    assert totals["total_customers"] == 7043
    assert totals["observed_churn_rate"] == pytest.approx(0.2654, abs=1e-4)


def test_customer_detail_and_recommendations(client: TestClient) -> None:
    listing = client.get("/api/customers", params={"page": 1, "page_size": 1})
    assert listing.status_code == 200
    customer_id = listing.json()["items"][0]["customerID"]

    detail = client.get(f"/api/customers/{customer_id}")
    assert detail.status_code == 200
    assert detail.json()["customer"]["customerID"] == customer_id
    assert 0.0 <= detail.json()["prediction"]["probability"] <= 1.0
    assert len(detail.json()["explanation"]["factors"]) > 0

    recommendations = client.get(f"/api/customers/{customer_id}/recommendations")
    assert recommendations.status_code == 200
    assert len(recommendations.json()["recommendations"]) > 0


def test_simulation_changes_probability(client: TestClient) -> None:
    listing = client.get("/api/customers", params={"page": 1, "page_size": 1})
    customer_id = listing.json()["items"][0]["customerID"]
    response = client.post(
        "/api/simulate",
        json={"customerID": customer_id, "changes": {"Contract": "Two year"}},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["original_probability"] != body["simulated_probability"]
    assert "changed_attributes" in body
    assert body["disclaimer"]


def test_predict_rejects_missing_null_and_out_of_range_fields(client: TestClient) -> None:
    invalid = []
    missing = dict(FEATURE_PAYLOAD)
    missing.pop("Partner")
    invalid.append(missing)
    for field in ("tenure", "MonthlyCharges"):
        null_payload = dict(FEATURE_PAYLOAD)
        null_payload[field] = None
        invalid.append(null_payload)
    for field, value in (("tenure", -1), ("MonthlyCharges", -5)):
        range_payload = dict(FEATURE_PAYLOAD)
        range_payload[field] = value
        invalid.append(range_payload)
    invalid.append({**FEATURE_PAYLOAD, "Contract": "Weekly"})

    for payload in invalid:
        response = client.post("/api/predict", json=payload)
        assert response.status_code == 422, response.text


def test_predict_accepts_zero_tenure_with_missing_or_zero_total_charges(client: TestClient) -> None:
    for total_charges in (None, 0.0):
        payload = dict(FEATURE_PAYLOAD)
        payload.update({"tenure": 0, "MonthlyCharges": 0.0, "TotalCharges": total_charges})
        response = client.post("/api/predict", json={**payload, "explain": False})
        assert response.status_code == 200, response.text
        body = response.json()
        assert 0.0 <= body["probability"] <= 1.0

    missing_total = dict(FEATURE_PAYLOAD)
    missing_total.pop("TotalCharges")
    missing_total["tenure"] = 0
    response = client.post("/api/predict", json={**missing_total, "explain": False})
    assert response.status_code == 200, response.text
    assert 0.0 <= response.json()["probability"] <= 1.0


def test_predict_probability_bounds_and_threshold_consistency(client: TestClient) -> None:
    payload = medium_risk_payload(client)
    response = client.post("/api/predict", json={**payload, "explain": False})
    assert response.status_code == 200, response.text
    body = response.json()
    probability = float(body["probability"])
    threshold = float(body["threshold"])
    assert 0.0 <= probability <= 1.0
    assert body["predicted_label"] == int(probability >= threshold)

    original_threshold = state.metadata["model"]["threshold"]
    try:
        state.metadata["model"]["threshold"] = max(0.0, probability - 0.01)
        above = client.post("/api/predict", json={**payload, "explain": False})
        assert above.status_code == 200
        assert above.json()["predicted_label"] == 1

        state.metadata["model"]["threshold"] = min(1.0, probability + 0.01)
        below = client.post("/api/predict", json={**payload, "explain": False})
        assert below.status_code == 200
        assert below.json()["predicted_label"] == 0
    finally:
        state.metadata["model"]["threshold"] = original_threshold


def test_shap_endpoints_return_valid_factors(client: TestClient) -> None:
    response = client.post("/api/predict", json={**FEATURE_PAYLOAD, "explain": True})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["top_factors"]
    assert all("shap" in factor and "feature" in factor for factor in body["top_factors"])

    explain = client.post("/api/predict/explain", json=FEATURE_PAYLOAD)
    assert explain.status_code == 200, explain.text
    explained = explain.json()
    assert explained["output_space"] == "log-odds"
    assert len(explained["factors"]) > 0
    assert explained["caveat"]

    edge = dict(FEATURE_PAYLOAD)
    edge.update({"tenure": 0, "MonthlyCharges": 0.0, "TotalCharges": None})
    edge_explain = client.post("/api/predict/explain", json=edge)
    assert edge_explain.status_code == 200, edge_explain.text
    assert len(edge_explain.json()["factors"]) > 0


def test_bulk_upload_handles_blank_total_charges(client: TestClient, tmp_path: Path) -> None:
    import pandas as pd

    df = pd.read_csv(RAW_DATA_PATH).head(3)
    df.loc[df.index[0], "tenure"] = 0
    df.loc[df.index[0], "TotalCharges"] = None
    csv_path = tmp_path / "bulk_blank_total.csv"
    df.to_csv(csv_path, index=False)

    with csv_path.open("rb") as handle:
        response = client.post("/api/predict/bulk", files={"file": ("bulk_blank_total.csv", handle, "text/csv")})
    assert response.status_code == 200
    body = response.json()
    assert body["valid_rows"] == 3
    assert body["invalid_rows"] == 0
    assert all(0.0 <= item["probability"] <= 1.0 for item in body["predictions"])


def test_bulk_upload_accepts_missing_total_charges_column(client: TestClient, tmp_path: Path) -> None:
    import pandas as pd

    df = pd.read_csv(RAW_DATA_PATH).head(2).drop(columns=["TotalCharges"])
    csv_path = tmp_path / "bulk_without_total.csv"
    df.to_csv(csv_path, index=False)

    with csv_path.open("rb") as handle:
        response = client.post("/api/predict/bulk", files={"file": ("bulk_without_total.csv", handle, "text/csv")})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["valid_rows"] == 2
    assert body["invalid_rows"] == 0


def test_bulk_upload_returns_clean_4xx_for_malformed_csv(client: TestClient) -> None:
    missing_columns = client.post(
        "/api/predict/bulk",
        files={"file": ("bad.csv", b"foo,bar\n1,2\n", "text/csv")},
    )
    assert missing_columns.status_code == 400
    assert "missing" in missing_columns.text.lower()

    empty = client.post(
        "/api/predict/bulk",
        files={"file": ("empty.csv", b"", "text/csv")},
    )
    assert empty.status_code == 400

    wrong_extension = client.post(
        "/api/predict/bulk",
        files={"file": ("not.csv.txt", b"Partner\nNo\n", "text/plain")},
    )
    assert wrong_extension.status_code == 400


def test_bulk_upload(client: TestClient, tmp_path: Path) -> None:
    import pandas as pd

    df = pd.read_csv(RAW_DATA_PATH).head(3)
    csv_path = tmp_path / "bulk.csv"
    df.to_csv(csv_path, index=False)

    with csv_path.open("rb") as handle:
        response = client.post("/api/predict/bulk", files={"file": ("bulk.csv", handle, "text/csv")})
    assert response.status_code == 200
    body = response.json()
    assert body["valid_rows"] == 3
    assert body["invalid_rows"] == 0
    assert len(body["predictions"]) == 3


def test_feedback_upsert_updates_without_duplicating(client: TestClient) -> None:
    listing = client.get("/api/customers", params={"page": 1, "page_size": 1})
    customer_id = listing.json()["items"][0]["customerID"]

    first = client.post(
        "/api/feedback",
        json={"customerID": customer_id, "observed_churn": False, "notes": "first note"},
    )
    assert first.status_code == 200
    second = client.post(
        "/api/feedback",
        json={"customerID": customer_id, "observed_churn": True, "notes": "second note"},
    )
    assert second.status_code == 200
    assert second.json()["feedback"]["id"] == first.json()["feedback"]["id"]

    listed = client.get("/api/feedback", params={"limit": 500})
    assert listed.status_code == 200
    matches = [row for row in listed.json()["items"] if row["customerID"] == customer_id]
    assert len(matches) == 1
    assert matches[0]["notes"] == "second note"
    assert matches[0]["observed_churn"] is True

    client.delete("/api/feedback")


def test_feedback_lifecycle(client: TestClient) -> None:
    listing = client.get("/api/customers", params={"page": 1, "page_size": 1})
    customer_id = listing.json()["items"][0]["customerID"]

    created = client.post(
        "/api/feedback",
        json={"customerID": customer_id, "observed_churn": False, "notes": "test"},
    )
    assert created.status_code == 200

    listed = client.get("/api/feedback")
    assert listed.status_code == 200
    assert listed.json()["count"] >= 1

    performance = client.get("/api/feedback/performance")
    assert performance.status_code == 200
    assert performance.json()["n"] >= 1

    export_response = client.get("/api/feedback/export")
    assert export_response.status_code == 200
    assert "text/csv" in export_response.headers.get("content-type", "")

    cleared = client.delete("/api/feedback")
    assert cleared.status_code == 200
    assert cleared.json()["deleted"] >= 1


def test_model_health_and_explainability(client: TestClient) -> None:
    health = client.get("/api/model/health")
    assert health.status_code == 200
    assert health.json()["roc_auc_ci"]["low"] < health.json()["roc_auc_ci"]["high"]

    explainability = client.get("/api/model/explainability")
    assert explainability.status_code == 200
    assert len(explainability.json()["importance"]) > 0

    model_info = client.get("/api/model/info")
    assert model_info.status_code == 200
    assert model_info.json()["model"]["name"] == state.metadata["model"]["name"]
    assert model_info.json()["model"]["majority_class_accuracy"] > 0


def test_roi_endpoint(client: TestClient) -> None:
    response = client.post(
        "/api/roi",
        json={
            "customers": 50,
            "monthly_revenue_per_customer": 60,
            "churn_probability": 0.4,
            "campaign_cost_per_customer": 10,
            "expected_retention_rate": 0.3,
            "clv_months": 6,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["net_benefit"] is not None
    assert body["disclaimer"]


def test_model_metrics_expose_selection_and_calibration_contract(client: TestClient) -> None:
    response = client.get("/api/model/metrics")
    assert response.status_code == 200
    body = response.json()
    assert body["selection_metric"] == "OOF PR-AUC"
    assert body["threshold"] == pytest.approx(state.threshold)
    assert len(body["comparison"]) == 4
    for row in body["comparison"]:
        assert {"model", "validation", "test"} <= set(row)
        assert {"pr_auc", "roc_auc", "brier", "ece", "log_loss"} <= set(row["validation"])
    assert body["majority_class_accuracy"] == pytest.approx(0.7346, abs=1e-4)
    assert body["calibration"]["ece"] == pytest.approx(0.0153, abs=1e-4)
    assert body["calibration"]["brier"] == pytest.approx(0.1355, abs=1e-4)

    health = client.get("/api/model/health")
    assert health.status_code == 200
    assert health.json()["calibration_method"]


def test_universe_limit_and_threshold_contract(client: TestClient) -> None:
    response = client.get("/api/universe", params={"limit": 96})
    assert response.status_code == 200
    body = response.json()
    assert body["sample_size"] == 96
    assert len(body["customers"]) == 96
    assert body["threshold"] == pytest.approx(state.threshold)
    assert body["model_version"] == state.model_version

    too_small = client.get("/api/universe", params={"limit": 10})
    assert too_small.status_code == 422


def test_meta_endpoints(client: TestClient) -> None:
    project = client.get("/api/meta/project")
    assert project.status_code == 200
    assert project.json()["governance"]["automatic_retraining"] is False

    endpoints = client.get("/api/meta/endpoints")
    assert endpoints.status_code == 200
    assert len(endpoints.json()["groups"]) > 0
