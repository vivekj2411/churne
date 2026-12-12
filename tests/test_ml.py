"""Tests for the machine-learning helpers and saved artifacts."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import pandas as pd
import pytest

from ml.config import (
    MODELS_DIR,
    PROTECTED_FEATURES,
    RAW_DATA_PATH,
    RAW_FEATURES,
    risk_band,
    risk_bands_for_threshold,
)
from ml.explain import ChurnExplainer
from ml.features import clean_raw_data, FeatureEngineer, TotalChargesImputer


@pytest.fixture(scope="module")
def raw_df() -> pd.DataFrame:
    return pd.read_csv(RAW_DATA_PATH)


def test_dataset_is_present_and_has_expected_size(raw_df: pd.DataFrame) -> None:
    assert len(raw_df) == 7043
    assert "Churn" in raw_df.columns
    assert raw_df["customerID"].nunique() == len(raw_df)


def test_clean_raw_data_removes_duplicates_and_coerces(raw_df: pd.DataFrame) -> None:
    cleaned = clean_raw_data(raw_df)
    assert len(cleaned) <= len(raw_df)
    assert cleaned["Churn"].dtype.kind in ("i", "u")
    assert set(cleaned["Churn"].unique()).issubset({0, 1})
    assert pd.api.types.is_numeric_dtype(cleaned["TotalCharges"])


def test_clean_raw_data_has_missing_total_charges(raw_df: pd.DataFrame) -> None:
    cleaned = clean_raw_data(raw_df)
    assert cleaned["TotalCharges"].isna().sum() == 11


def test_total_charges_imputer_uses_domain_arithmetic() -> None:
    frame = pd.DataFrame(
        {
            "tenure": [0, 0, 12, 24],
            "MonthlyCharges": [70.0, 0.0, 50.0, 80.0],
            "TotalCharges": [None, 0.0, None, 1000.0],
        }
    )
    transformed = TotalChargesImputer().transform(frame)
    assert transformed.loc[0, "TotalCharges"] == 0.0
    assert transformed.loc[1, "TotalCharges"] == 0.0
    assert transformed.loc[2, "TotalCharges"] == 600.0
    assert transformed.loc[3, "TotalCharges"] == 1000.0


def test_protected_features_are_excluded_from_model_inputs() -> None:
    assert "gender" not in RAW_FEATURES
    assert "SeniorCitizen" not in RAW_FEATURES
    assert set(PROTECTED_FEATURES) == {"gender", "SeniorCitizen"}


def test_feature_engineer_is_stateless_and_produces_expected_columns(
    raw_df: pd.DataFrame,
) -> None:
    cleaned = clean_raw_data(raw_df)
    engineer = FeatureEngineer()
    transformed = engineer.transform(cleaned.head(50))
    assert len(transformed) == 50
    for column in ["AvgMonthlySpend", "ServiceCount", "ChargesPerService", "IsNewCustomer"]:
        assert column in transformed.columns
    # fit returns self and does not mutate the input frame
    assert engineer.fit(cleaned.head(5), None) is engineer


def test_risk_band_thresholds() -> None:
    assert risk_band(0.0) == "low"
    assert risk_band(0.29) == "low"
    assert risk_band(0.30) == "medium"
    assert risk_band(0.59) == "medium"
    assert risk_band(0.60) == "high"
    assert risk_band(0.99) == "high"


def test_risk_bands_align_with_tuned_action_cutoff() -> None:
    bands = risk_bands_for_threshold(0.36)
    assert bands["low"]["max"] == 0.36
    assert bands["medium"]["min"] == 0.36
    assert bands["high"]["min"] == 0.60
    assert risk_band(0.35, 0.36) == "low"
    assert risk_band(0.36, 0.36) == "medium"
    assert risk_band(0.61, 0.36) == "high"


def test_saved_artifacts_exist() -> None:
    for name in (
        "churn_pipeline.joblib",
        "model_metadata.json",
        "metrics.json",
        "shap.json",
        "segmentation.joblib",
    ):
        assert (MODELS_DIR / name).exists(), f"missing artifact {name}"


def test_saved_model_predicts_probability_in_range() -> None:
    pipeline = joblib.load(MODELS_DIR / "churn_pipeline.joblib")
    sample = pd.read_csv(RAW_DATA_PATH).head(3)
    from ml.features import clean_raw_data

    cleaned = clean_raw_data(sample)
    probabilities = pipeline.predict_proba(cleaned[RAW_FEATURES])[:, 1]
    assert probabilities.shape == (3,)
    assert all(0.0 <= float(p) <= 1.0 for p in probabilities)


def test_shap_explainer_handles_missing_total_charges() -> None:
    pipeline = joblib.load(MODELS_DIR / "churn_pipeline.joblib")
    explainer = ChurnExplainer(pipeline)
    row = clean_raw_data(pd.read_csv(RAW_DATA_PATH).head(1))[RAW_FEATURES].copy()
    row.loc[0, "tenure"] = 0
    row.loc[0, "TotalCharges"] = float("nan")
    explanation = explainer.explain_row(row, top_n=5)
    assert 0.0 <= explanation["probability"] <= 1.0
    assert len(explanation["factors"]) == 5
    assert all("shap" in factor for factor in explanation["factors"])


def test_model_metadata_reports_clean_selection_and_calibration() -> None:
    metadata = json.loads((MODELS_DIR / "model_metadata.json").read_text(encoding="utf-8"))
    model = metadata["model"]
    assert model["name"] in {
        "Random Forest",
        "Gradient Boosting",
        "Logistic Regression",
        "Decision Tree",
    }
    assert model["selection_metric"] == "OOF PR-AUC"
    assert "business_score" not in model
    assert 0.05 <= model["threshold"] <= 0.90
    assert model["test_metrics"]["pr_auc"] > 0.5
    assert model["test_metrics"]["brier"] < 0.16
    assert model["test_metrics"]["ece"] < 0.05
    assert 0.0 < model["majority_class_accuracy"] < 1.0
    assert model["risk_bands"]["low"]["max"] == model["threshold"]
    assert model["calibration_method"]
    assert "gender" in model["excluded_sensitive_features"]
    assert "SeniorCitizen" in model["excluded_sensitive_features"]


def test_segmentation_profiles_are_present_and_fitted_on_training_rows() -> None:
    segmentation = joblib.load(MODELS_DIR / "segmentation.joblib")
    profiles = segmentation["profiles"]
    metadata = json.loads((MODELS_DIR / "model_metadata.json").read_text(encoding="utf-8"))
    assert len(profiles) == 5
    assert segmentation["fit_rows"] == metadata["dataset"]["train_rows"]
    assert sum(profile["n"] for profile in profiles) == segmentation["fit_rows"]
    assert all(profile["n"] > 0 for profile in profiles)
    assert segmentation["features"] == [
        "tenure",
        "MonthlyCharges",
        "TotalCharges",
        "AvgMonthlySpend",
        "ServiceCount",
        "SupportServices",
        "StreamingServices",
    ]
    assert "segment_id" not in RAW_FEATURES
    assert "segment_name" not in RAW_FEATURES


def test_shap_payload_has_grouped_features() -> None:
    payload = json.loads((MODELS_DIR / "shap.json").read_text(encoding="utf-8"))
    assert len(payload["importance"]) > 0
    assert all("feature" in item for item in payload["importance"])
    assert payload["beeswarm"]["sample_size"] > 0
    assert len(payload["beeswarm"]["features"]) > 0
