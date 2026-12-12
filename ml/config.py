"""Project-wide configuration and paths for the CHURNÉ ML pipeline."""
from __future__ import annotations

from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = PROJECT_ROOT / "data"
RAW_DATA_PATH = DATA_DIR / "raw" / "Telco-Customer-Churn.csv"
PROCESSED_DIR = DATA_DIR / "processed"
MODELS_DIR = PROJECT_ROOT / "models"
PLOTS_DIR = MODELS_DIR / "plots"
ARTIFACTS_DIR = PROJECT_ROOT / "artifacts"

RANDOM_STATE = 42
TEST_SIZE = 0.20
TARGET = "Churn"
ID_COLUMN = "customerID"

# These fields are stored for display and fairness auditing but deliberately
# excluded from the predictive model so retention decisions do not use
# sensitive personal characteristics.
PROTECTED_FEATURES = ["gender", "SeniorCitizen"]

RAW_FEATURES = [
    "Partner",
    "Dependents",
    "tenure",
    "PhoneService",
    "MultipleLines",
    "InternetService",
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "TechSupport",
    "StreamingTV",
    "StreamingMovies",
    "Contract",
    "PaperlessBilling",
    "PaymentMethod",
    "MonthlyCharges",
    "TotalCharges",
]

NUMERIC_FEATURES = [
    "tenure",
    "MonthlyCharges",
    "TotalCharges",
    "AvgMonthlySpend",
    "ServiceCount",
    "SupportServices",
    "StreamingServices",
    "ChargesPerService",
    "IsNewCustomer",
    "IsLongTerm",
    "HasSupport",
    "HasStreaming",
]

CATEGORICAL_FEATURES = [
    "Partner",
    "Dependents",
    "PhoneService",
    "MultipleLines",
    "InternetService",
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "TechSupport",
    "StreamingTV",
    "StreamingMovies",
    "Contract",
    "PaperlessBilling",
    "PaymentMethod",
]

# Business-readable labels for grouped SHAP explanations.
FEATURE_LABELS = {
    "tenure": "Tenure",
    "MonthlyCharges": "Monthly charges",
    "TotalCharges": "Total charges",
    "AvgMonthlySpend": "Average monthly spend",
    "ServiceCount": "Number of services",
    "SupportServices": "Support services",
    "StreamingServices": "Streaming services",
    "ChargesPerService": "Charges per service",
    "IsNewCustomer": "New customer (≤12 months)",
    "IsLongTerm": "Long-term customer (≥48 months)",
    "HasSupport": "Has support services",
    "HasStreaming": "Has streaming services",
    "Partner": "Partner",
    "Dependents": "Dependents",
    "PhoneService": "Phone service",
    "MultipleLines": "Multiple lines",
    "InternetService": "Internet service",
    "OnlineSecurity": "Online security",
    "OnlineBackup": "Online backup",
    "DeviceProtection": "Device protection",
    "TechSupport": "Tech support",
    "StreamingTV": "Streaming TV",
    "StreamingMovies": "Streaming movies",
    "Contract": "Contract type",
    "PaperlessBilling": "Paperless billing",
    "PaymentMethod": "Payment method",
}

CATEGORICAL_DISPLAY_ORDER = {
    "Contract": ["Month-to-month", "One year", "Two year"],
    "InternetService": ["DSL", "Fiber optic", "No"],
    "PaymentMethod": [
        "Electronic check",
        "Mailed check",
        "Bank transfer (automatic)",
        "Credit card (automatic)",
    ],
}

def risk_bands_for_threshold(action_threshold: float = 0.30) -> dict:
    """Return risk bands aligned with the tuned binary action cutoff.

    A customer in the medium or high band is therefore also a customer the
    model would flag for review at the tuned threshold. This removes the
    confusing case where a "medium risk" label could sit below the action
    cutoff. The high band starts at 0.60 unless the tuned threshold is higher.
    """
    threshold = min(max(float(action_threshold), 0.0), 1.0)
    high_min = max(0.60, threshold)
    return {
        "low": {"min": 0.0, "max": round(threshold, 4), "label": "Low risk"},
        "medium": {
            "min": round(threshold, 4),
            "max": round(high_min, 4),
            "label": "Medium risk",
        },
        "high": {"min": round(high_min, 4), "max": 1.000001, "label": "High risk"},
    }


RISK_BANDS = risk_bands_for_threshold(0.30)

SERVICE_COLUMNS = [
    "PhoneService",
    "MultipleLines",
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "TechSupport",
    "StreamingTV",
    "StreamingMovies",
]

SUPPORT_COLUMNS = ["OnlineSecurity", "OnlineBackup", "DeviceProtection", "TechSupport"]
STREAMING_COLUMNS = ["StreamingTV", "StreamingMovies"]

FEEDBACK_DB_PATH = DATA_DIR / "churne.db"

MODEL_VERSION = "1.0.0"
MODEL_NAME = "CHURNÉ Retention Risk Model"


def risk_band(probability: float, action_threshold: float = 0.30) -> str:
    """Return low / medium / high aligned to the tuned action threshold."""
    bands = risk_bands_for_threshold(action_threshold)
    if probability >= bands["high"]["min"]:
        return "high"
    if probability >= bands["medium"]["min"]:
        return "medium"
    return "low"
