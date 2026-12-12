"""Feature engineering shared by training, evaluation and the live API."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin

from .config import (
    CATEGORICAL_FEATURES,
    NUMERIC_FEATURES,
    SERVICE_COLUMNS,
    STREAMING_COLUMNS,
    SUPPORT_COLUMNS,
)


class TotalChargesImputer(BaseEstimator, TransformerMixin):
    """Domain-correct imputation for the 11 blank ``TotalCharges`` rows.

    In the IBM Telco dataset every blank ``TotalCharges`` value belongs to a
    customer with ``tenure == 0``.  A zero-tenure customer has not been billed
    yet, so the cumulative charge is ``0.0``.  For robustness, a future missing
    value with positive tenure falls back to ``MonthlyCharges * tenure``.

    The transformer is stateless and lives inside the model ``Pipeline`` so the
    same rule is applied in every cross-validation fold and at inference time.
    """

    def fit(self, X: pd.DataFrame, y=None):  # noqa: N803 - sklearn API
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:  # noqa: N803
        df = pd.DataFrame(X).copy()
        if "TotalCharges" not in df.columns:
            return df

        if "tenure" in df.columns:
            tenure = pd.to_numeric(df["tenure"], errors="coerce").fillna(0).clip(lower=0)
        else:
            tenure = pd.Series(0.0, index=df.index)

        if "MonthlyCharges" in df.columns:
            monthly = (
                pd.to_numeric(df["MonthlyCharges"], errors="coerce")
                .fillna(0)
                .clip(lower=0)
            )
        else:
            monthly = pd.Series(0.0, index=df.index)

        total = pd.to_numeric(df["TotalCharges"], errors="coerce").clip(lower=0)
        fallback = (monthly * tenure).where(tenure > 0, 0.0)
        df["TotalCharges"] = total.fillna(fallback)
        return df


class FeatureEngineer(BaseEstimator, TransformerMixin):
    """Create transparent, business-readable behavioural features.

    The transformer is deliberately stateless: every feature can be computed
    from a single customer row, which keeps training and inference identical
    and avoids leakage.
    """

    def fit(self, X: pd.DataFrame, y=None):  # noqa: N803 - sklearn API
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:  # noqa: N803
        df = pd.DataFrame(X).copy()

        df["tenure"] = pd.to_numeric(df["tenure"], errors="coerce").clip(lower=0)
        df["MonthlyCharges"] = pd.to_numeric(
            df["MonthlyCharges"], errors="coerce"
        ).clip(lower=0)
        df["TotalCharges"] = pd.to_numeric(df["TotalCharges"], errors="coerce")

        tenure = df["tenure"].fillna(0)
        df["AvgMonthlySpend"] = np.where(
            tenure > 0,
            df["TotalCharges"] / tenure.replace(0, np.nan),
            df["MonthlyCharges"],
        )

        def yes_count(columns: list[str]) -> pd.Series:
            return sum((df[col].astype(str) == "Yes").astype(int) for col in columns)

        df["ServiceCount"] = yes_count(SERVICE_COLUMNS)
        df["SupportServices"] = yes_count(SUPPORT_COLUMNS)
        df["StreamingServices"] = yes_count(STREAMING_COLUMNS)
        df["ChargesPerService"] = df["MonthlyCharges"] / (df["ServiceCount"] + 1)
        df["IsNewCustomer"] = (tenure <= 12).astype(int)
        df["IsLongTerm"] = (tenure >= 48).astype(int)
        df["HasSupport"] = (df["SupportServices"] > 0).astype(int)
        df["HasStreaming"] = (df["StreamingServices"] > 0).astype(int)

        out = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES].copy()
        for col in NUMERIC_FEATURES:
            out[col] = pd.to_numeric(out[col], errors="coerce")
        for col in CATEGORICAL_FEATURES:
            out[col] = out[col].astype("object").where(out[col].notna(), "Unknown")
        return out


def clean_raw_data(df: pd.DataFrame) -> pd.DataFrame:
    """Clean the IBM Telco dataset without silently inventing customer data."""
    cleaned = df.copy()
    cleaned = cleaned.drop_duplicates(subset=["customerID"])
    cleaned["TotalCharges"] = pd.to_numeric(cleaned["TotalCharges"], errors="coerce")
    cleaned["tenure"] = pd.to_numeric(cleaned["tenure"], errors="coerce")
    cleaned["MonthlyCharges"] = pd.to_numeric(cleaned["MonthlyCharges"], errors="coerce")
    cleaned = cleaned.dropna(subset=["Churn"])
    cleaned["Churn"] = cleaned["Churn"].map({"Yes": 1, "No": 0}).astype(int)
    return cleaned.reset_index(drop=True)


def raw_fields(df: pd.DataFrame) -> pd.DataFrame:
    """Return only the fields accepted by the prediction endpoint."""
    from .config import RAW_FEATURES

    return df[RAW_FEATURES].copy()
