"""Behavioural customer segmentation used by the dashboard and 3D universe."""
from __future__ import annotations

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

from .config import MODELS_DIR, RANDOM_STATE
from .features import FeatureEngineer

SEGMENT_FEATURES = [
    "tenure",
    "MonthlyCharges",
    "TotalCharges",
    "AvgMonthlySpend",
    "ServiceCount",
    "SupportServices",
    "StreamingServices",
]


def fit_segmentation(
    df: pd.DataFrame,
    churn: pd.Series,
    n_clusters: int = 5,
    fit_rows: int | None = None,
) -> dict:
    engineer = FeatureEngineer()
    engineered = engineer.transform(df)
    medians = engineered[SEGMENT_FEATURES].median()
    X = engineered[SEGMENT_FEATURES].fillna(medians)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    kmeans = KMeans(n_clusters=n_clusters, n_init=10, random_state=RANDOM_STATE)
    labels = kmeans.fit_predict(X_scaled)

    sample_size = min(2000, len(X_scaled))
    rng = np.random.default_rng(RANDOM_STATE)
    sample_idx = rng.choice(len(X_scaled), sample_size, replace=False)
    silhouette = silhouette_score(X_scaled[sample_idx], labels[sample_idx])

    frame = engineered[SEGMENT_FEATURES].copy()
    frame["cluster"] = labels
    frame["churn"] = churn.values
    overall = frame[SEGMENT_FEATURES].median()
    overall_churn = float(frame["churn"].mean())

    profiles = []
    used_names: dict[str, int] = {}
    names: dict[int, str] = {}
    for cluster_id, group in frame.groupby("cluster"):
        stats = group[SEGMENT_FEATURES].mean()
        churn_rate = float(group["churn"].mean())
        risk_label = "At-risk" if churn_rate > overall_churn + 0.02 else "Stable"
        tenure_label = "tenured" if stats["tenure"] >= overall["tenure"] else "early"
        value_label = "premium" if stats["MonthlyCharges"] >= overall["MonthlyCharges"] else "value"
        support_label = "supported" if stats["SupportServices"] >= overall["SupportServices"] else "self-serve"
        base = f"{risk_label} {tenure_label} {value_label}"
        if base in used_names:
            used_names[base] += 1
            base = f"{base} {'I' * used_names[base]}"
        else:
            used_names[base] = 0
        names[int(cluster_id)] = base.capitalize()
        profiles.append(
            {
                "segment_id": int(cluster_id),
                "name": names[int(cluster_id)],
                "n": int(len(group)),
                "share": round(float(len(group) / len(frame) * 100), 2),
                "churn_rate": round(churn_rate, 4),
                "avg_tenure": round(float(stats["tenure"]), 1),
                "avg_monthly_charges": round(float(stats["MonthlyCharges"]), 2),
                "avg_total_charges": round(float(stats["TotalCharges"]), 2),
                "avg_support_services": round(float(stats["SupportServices"]), 2),
                "avg_streaming_services": round(float(stats["StreamingServices"]), 2),
                "profile_hint": f"{tenure_label.title()} tenure · {value_label} monthly spend · {support_label}",
            }
        )
    profiles.sort(key=lambda item: item["segment_id"])

    payload = {
        "scaler": scaler,
        "kmeans": kmeans,
        "names": names,
        "profiles": profiles,
        "features": SEGMENT_FEATURES,
        "medians": {key: float(value) for key, value in medians.items()},
        "silhouette": round(float(silhouette), 4),
        "n_clusters": n_clusters,
        "fit_rows": int(fit_rows if fit_rows is not None else len(df)),
        "note": (
            "K-means on seven behavioural features after StandardScaler. The scaler and "
            "cluster centres are fitted on the training rows only; labels are assigned to "
            "all customers for visualization and analytics. Cluster IDs are never inputs "
            "to the churn classifier. Segment names are descriptive labels generated from "
            "cluster statistics, not ground-truth categories."
        ),
    }
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(payload, MODELS_DIR / "segmentation.joblib")
    return payload


def assign_segments(customers: pd.DataFrame, bundle: dict) -> tuple[np.ndarray, list[str]]:
    engineer = FeatureEngineer()
    engineered = engineer.transform(customers)
    medians = bundle.get("medians", {})
    X = engineered[bundle["features"]].fillna(pd.Series(medians))
    X_scaled = bundle["scaler"].transform(X)
    ids = bundle["kmeans"].predict(X_scaled)
    names = [bundle["names"].get(int(cluster), f"Segment {int(cluster) + 1}") for cluster in ids]
    return ids, names
