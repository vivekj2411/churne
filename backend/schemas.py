"""Pydantic request and response primitives for the CHURNÉ API."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

YES_NO = Literal["Yes", "No"]
SERVICE_WITH_INTERNET = Literal["Yes", "No", "No internet service"]
CONTRACT_TYPES = Literal["Month-to-month", "One year", "Two year"]


class CustomerFeatures(BaseModel):
    """The 17 attributes used by the model (protected attributes excluded)."""

    Partner: YES_NO = Field(description="Whether the customer has a partner")
    Dependents: YES_NO = Field(description="Whether the customer has dependents")
    tenure: int = Field(ge=0, le=100, description="Months with the company")
    PhoneService: YES_NO
    MultipleLines: Literal["Yes", "No", "No phone service"]
    InternetService: Literal["DSL", "Fiber optic", "No"]
    OnlineSecurity: SERVICE_WITH_INTERNET
    OnlineBackup: SERVICE_WITH_INTERNET
    DeviceProtection: SERVICE_WITH_INTERNET
    TechSupport: SERVICE_WITH_INTERNET
    StreamingTV: SERVICE_WITH_INTERNET
    StreamingMovies: SERVICE_WITH_INTERNET
    Contract: CONTRACT_TYPES
    PaperlessBilling: YES_NO
    PaymentMethod: Literal[
        "Electronic check",
        "Mailed check",
        "Bank transfer (automatic)",
        "Credit card (automatic)",
    ]
    MonthlyCharges: float = Field(ge=0, le=1000)
    # Optional by design: new customers with tenure == 0 legitimately have no
    # cumulative charge yet. The pipeline imputes 0.0 for those rows.
    TotalCharges: float | None = Field(default=None, ge=0, le=200000)

    model_config = {
        "json_schema_extra": {
            "example": {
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
        }
    }


class PredictionRequest(CustomerFeatures):
    explain: bool = Field(default=True, description="Include top SHAP factors")


class SimulationRequest(BaseModel):
    customer_id: str | None = Field(default=None, alias="customerID")
    base: CustomerFeatures | None = None
    changes: dict[str, Any] = Field(default_factory=dict)

    model_config = {"populate_by_name": True}

    @field_validator("changes")
    @classmethod
    def validate_change_keys(cls, value: dict[str, Any]) -> dict[str, Any]:
        allowed = set(CustomerFeatures.model_fields)
        unknown = set(value) - allowed
        if unknown:
            raise ValueError(f"Unsupported change fields: {', '.join(sorted(unknown))}")
        return value

    @model_validator(mode="after")
    def require_base(self):
        if not self.customer_id and self.base is None:
            raise ValueError("Provide customerID or a base customer profile")
        return self


class FeedbackCreate(BaseModel):
    customer_id: str = Field(alias="customerID", min_length=3, max_length=64)
    observed_churn: bool = Field(description="True if the customer subsequently churned")
    notes: str | None = Field(default=None, max_length=500)

    model_config = {"populate_by_name": True}


class ROIRequest(BaseModel):
    customers: int = Field(default=120, ge=0, le=1000000)
    monthly_revenue_per_customer: float = Field(default=64.76, ge=0, le=100000)
    churn_probability: float = Field(default=0.5, ge=0, le=1)
    campaign_cost_per_customer: float = Field(default=18.0, ge=0, le=100000)
    expected_retention_rate: float = Field(default=0.22, ge=0, le=1)
    clv_months: float = Field(default=24, ge=0, le=240)


class BulkPredictionRow(BaseModel):
    row: int
    customerID: str | None = None
    probability: float
    predicted_label: int
    risk_band: str
    risk_label: str
    segment_id: int | None = None
    segment_name: str | None = None
    MonthlyCharges: float | None = None
    tenure: int | None = None
    Contract: str | None = None
