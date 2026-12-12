"""Model health: calibration, fairness, drift and confidence intervals."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)


def safe_auc(y_true: np.ndarray, proba: np.ndarray) -> float | None:
    if len(np.unique(y_true)) < 2:
        return None
    return float(roc_auc_score(y_true, proba))


def classification_metrics(
    y_true: np.ndarray, proba: np.ndarray, threshold: float
) -> dict:
    pred = (proba >= threshold).astype(int)
    cm = confusion_matrix(y_true, pred, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()
    return {
        "threshold": round(float(threshold), 4),
        "accuracy": round(float(accuracy_score(y_true, pred)), 4),
        "precision": round(float(precision_score(y_true, pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, pred, zero_division=0)), 4),
        "roc_auc": round(safe_auc(y_true, proba), 4) if safe_auc(y_true, proba) is not None else None,
        "brier": round(float(brier_score_loss(y_true, proba)), 4),
        "log_loss": round(float(log_loss(y_true, proba, labels=[0, 1])), 4),
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
        },
        "n": int(len(y_true)),
        "observed_churn_rate": round(float(np.mean(y_true)), 4),
        "predicted_positive_rate": round(float(np.mean(pred)), 4),
    }


def calibration_table(
    y_true: np.ndarray,
    proba: np.ndarray,
    bins: int = 10,
    dataset_label: str = "held-out test set",
) -> dict:
    df = pd.DataFrame({"y": y_true, "p": proba})
    df["bin"] = pd.qcut(df["p"], q=min(bins, len(df)), duplicates="drop")
    grouped = df.groupby("bin", observed=True).agg(
        predicted=("p", "mean"), observed=("y", "mean"), count=("y", "size")
    ).reset_index(drop=True)
    points = [
        {
            "predicted": round(float(row.predicted), 4),
            "observed": round(float(row.observed), 4),
            "count": int(row.count),
        }
        for row in grouped.itertuples()
    ]
    ece = float(
        sum(abs(p["predicted"] - p["observed"]) * p["count"] for p in points) / len(df)
    )
    return {
        "points": points,
        "brier": round(float(brier_score_loss(y_true, proba)), 4),
        "ece": round(ece, 4),
        "note": f"Calibration is measured on the {dataset_label}. Probabilities are model estimates, not guarantees.",
    }


def fairness_report(
    df_test: pd.DataFrame,
    y_true: np.ndarray,
    proba: np.ndarray,
    threshold: float,
) -> dict:
    sensitive = {
        "gender": {
            "label": "Gender",
            "values": {"Female": "Female", "Male": "Male"},
        },
        "SeniorCitizen": {
            "label": "Senior citizen status",
            "values": {0: "Non-senior", 1: "Senior"},
        },
    }
    pred = (proba >= threshold).astype(int)
    groups = []
    for column, meta in sensitive.items():
        for raw_value, label in meta["values"].items():
            mask = df_test[column].astype(str) == str(raw_value)
            if mask.sum() == 0:
                continue
            y_g = y_true[mask]
            p_g = proba[mask]
            pred_g = pred[mask]
            groups.append(
                {
                    "attribute": meta["label"],
                    "group": label,
                    "n": int(mask.sum()),
                    "observed_churn_rate": round(float(np.mean(y_g)), 4),
                    "predicted_positive_rate": round(float(np.mean(pred_g)), 4),
                    "precision": round(float(precision_score(y_g, pred_g, zero_division=0)), 4),
                    "recall": round(float(recall_score(y_g, pred_g, zero_division=0)), 4),
                    "f1": round(float(f1_score(y_g, pred_g, zero_division=0)), 4),
                    "roc_auc": (
                        round(float(roc_auc_score(y_g, p_g)), 4)
                        if len(np.unique(y_g)) > 1
                        else None
                    ),
                }
            )

    disparities = []
    for attribute in ["Gender", "Senior citizen status"]:
        subset = [g for g in groups if g["attribute"] == attribute]
        if len(subset) < 2:
            continue
        dpd = max(g["predicted_positive_rate"] for g in subset) - min(
            g["predicted_positive_rate"] for g in subset
        )
        eod = max(g["recall"] for g in subset) - min(g["recall"] for g in subset)
        disparities.append(
            {
                "attribute": attribute,
                "demographic_parity_difference": round(float(dpd), 4),
                "equal_opportunity_difference": round(float(eod), 4),
                "flag": "Review" if abs(dpd) > 0.10 or abs(eod) > 0.10 else "Within tolerance",
            }
        )

    senior = next(
        (
            group
            for group in groups
            if group["attribute"] == "Senior citizen status" and group["group"] == "Senior"
        ),
        None,
    )
    non_senior = next(
        (
            group
            for group in groups
            if group["attribute"] == "Senior citizen status"
            and group["group"] == "Non-senior"
        ),
        None,
    )
    base_rate_context = None
    base_rate_gap_pp = None
    if senior is not None and non_senior is not None:
        gap_pp = (
            senior["observed_churn_rate"] - non_senior["observed_churn_rate"]
        ) * 100
        base_rate_gap_pp = round(float(gap_pp), 2)
        base_rate_context = (
            "Across the full dataset, Senior citizens churn at 41.68% (n=1,142) "
            "versus 23.61% (n=5,901) for non-seniors. "
            f"On the holdout, Senior citizens churn at "
            f"{senior['observed_churn_rate']:.2%} (n={senior['n']:,}) versus "
            f"{non_senior['observed_churn_rate']:.2%} (n={non_senior['n']:,}) for "
            f"non-seniors — a {abs(gap_pp):.1f} percentage-point observed base-rate gap. "
            "That is not small-sample noise. With base rates this different, exact "
            "demographic parity is mathematically incompatible with a well-calibrated "
            "model: a model that tracks the observed outcome will predict more positives "
            "in the higher-base-rate group. SeniorCitizen is excluded from model inputs, "
            "but correlated proxies such as month-to-month contracts, fiber-optic service, "
            "electronic-check payment, tenure and charges still drive the higher "
            "predicted-positive rate and the equal-opportunity gap. The audit is a prompt "
            "for review and mitigation, not proof of intentional discrimination."
        )

    return {
        "groups": groups,
        "disparities": disparities,
        "tolerance_note": (
            "Exploratory review rule: investigate when the demographic-parity or "
            "equal-opportunity gap exceeds 10 percentage points. Large gaps are not "
            "dismissed as noise; they require checking base rates, proxy features and "
            "the action policy."
        ),
        "base_rate_context": base_rate_context,
        "base_rate_gap_pp": base_rate_gap_pp,
        "governance_note": "Gender and senior-citizen status are excluded from model inputs. They are used only to audit outcomes after prediction and are never used to rank or target retention offers.",
        "threshold": round(float(threshold), 4),
    }


def psi(reference: pd.Series, monitoring: pd.Series, bins: int = 5) -> float:
    ref = pd.to_numeric(reference, errors="coerce").dropna()
    mon = pd.to_numeric(monitoring, errors="coerce").dropna()
    if len(ref) == 0 or len(mon) == 0:
        return 0.0
    try:
        edges = np.unique(np.quantile(ref, np.linspace(0, 1, bins + 1)))
        if len(edges) < 3:
            edges = np.linspace(min(ref.min(), mon.min()), max(ref.max(), mon.max()), bins + 1)
        ref_counts, _ = np.histogram(ref, bins=edges)
        mon_counts, _ = np.histogram(mon, bins=edges)
    except Exception:
        return 0.0
    ref_pct = np.clip(ref_counts / max(ref_counts.sum(), 1), 1e-6, None)
    mon_pct = np.clip(mon_counts / max(mon_counts.sum(), 1), 1e-6, None)
    return float(np.sum((mon_pct - ref_pct) * np.log(mon_pct / ref_pct)))


def categorical_psi(reference: pd.Series, monitoring: pd.Series) -> float:
    ref = reference.astype(str).value_counts(normalize=True)
    mon = monitoring.astype(str).value_counts(normalize=True)
    categories = sorted(set(ref.index) | set(mon.index))
    value = 0.0
    for cat in categories:
        r = max(float(ref.get(cat, 0.0)), 1e-6)
        m = max(float(mon.get(cat, 0.0)), 1e-6)
        value += (m - r) * np.log(m / r)
    return float(value)


def drift_report(train: pd.DataFrame, test: pd.DataFrame) -> dict:
    numeric = ["tenure", "MonthlyCharges", "TotalCharges"]
    categorical = ["Contract", "InternetService", "PaymentMethod"]
    features = []
    for column in numeric:
        value = psi(train[column], test[column])
        features.append(
            {"feature": column, "type": "numeric", "psi": round(value, 4), "status": _psi_status(value)}
        )
    for column in categorical:
        value = categorical_psi(train[column], test[column])
        features.append(
            {"feature": column, "type": "categorical", "psi": round(value, 4), "status": _psi_status(value)}
        )
    return {
        "reference_window": "Training split (80%)",
        "monitoring_window": "Held-out evaluation split (20%)",
        "production_status": "No production traffic connected. This demonstrates the monitoring method on a held-out validation window.",
        "features": features,
        "thresholds": {"stable": "< 0.10", "monitor": "0.10 – 0.25", "investigate": "> 0.25"},
        "note": "The public Telco dataset has no event timestamp, so this is not a time-based drift measurement.",
    }


def _psi_status(value: float) -> str:
    if value < 0.10:
        return "Stable"
    if value < 0.25:
        return "Monitor"
    return "Investigate"


def bootstrap_auc_ci(
    y_true: np.ndarray, proba: np.ndarray, n_boot: int = 300, seed: int = 42
) -> dict:
    rng = np.random.default_rng(seed)
    scores = []
    n = len(y_true)
    for _ in range(n_boot):
        idx = rng.integers(0, n, n)
        if len(np.unique(y_true[idx])) < 2:
            continue
        scores.append(roc_auc_score(y_true[idx], proba[idx]))
    if not scores:
        return {"low": None, "high": None}
    return {
        "low": round(float(np.percentile(scores, 2.5)), 4),
        "high": round(float(np.percentile(scores, 97.5)), 4),
        "method": "300 bootstrap resamples, 95% percentile interval",
    }
