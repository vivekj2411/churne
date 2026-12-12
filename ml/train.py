"""Reproducible training pipeline for CHURNÉ.

Run from the project root:
    python -m ml.train

Outputs (all generated from the real IBM Telco dataset):
    models/churn_pipeline.joblib
    models/segmentation.joblib
    models/shap_background.joblib
    models/model_metadata.json
    models/metrics.json
    models/shap.json
    models/plots/*.png
    data/processed/customer_predictions.csv
"""
from __future__ import annotations

import hashlib
import json
import platform
import time
from datetime import datetime, timezone
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    fbeta_score,
    log_loss,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import (
    GridSearchCV,
    RandomizedSearchCV,
    StratifiedKFold,
    cross_val_predict,
    train_test_split,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier
import sklearn

from .analysis import (
    bootstrap_auc_ci,
    calibration_table,
    classification_metrics,
    drift_report,
    fairness_report,
)
from .config import (
    CATEGORICAL_FEATURES,
    FEATURE_LABELS,
    MODELS_DIR,
    NUMERIC_FEATURES,
    PLOTS_DIR,
    PROCESSED_DIR,
    PROTECTED_FEATURES,
    RANDOM_STATE,
    RAW_DATA_PATH,
    RAW_FEATURES,
    TARGET,
    TEST_SIZE,
    risk_band,
    risk_bands_for_threshold,
)
from .explain import ChurnExplainer, beeswarm_payload, global_importance
from .features import FeatureEngineer, TotalChargesImputer, clean_raw_data
from .segmentation import fit_segmentation

COLORS = {
    "ivory": "#FAF8F3",
    "cream": "#FDFBF7",
    "beige": "#E8DDCE",
    "taupe": "#C7AA8B",
    "mocha": "#96745A",
    "espresso": "#493629",
    "muted": "#7C6D60",
    "sage": "#7F8C72",
    "clay": "#B46A4F",
}


def inline_svg_background(fig, ax=None):
    fig.patch.set_facecolor(COLORS["ivory"])
    if ax is not None:
        ax.set_facecolor(COLORS["ivory"])
        for spine in ax.spines.values():
            spine.set_color("#D9CCBB")
        ax.tick_params(colors=COLORS["muted"])
        ax.title.set_color(COLORS["espresso"])
        ax.xaxis.label.set_color(COLORS["muted"])
        ax.yaxis.label.set_color(COLORS["muted"])


def save_fig(fig, name: str):
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)
    fig.savefig(PLOTS_DIR / name, dpi=180, bbox_inches="tight", facecolor=fig.get_facecolor())
    plt.close(fig)


def build_preprocessor() -> ColumnTransformer:
    numeric = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="most_frequent")),
            (
                "onehot",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
            ),
        ]
    )
    return ColumnTransformer(
        [("num", numeric, NUMERIC_FEATURES), ("cat", categorical, CATEGORICAL_FEATURES)]
    )


def make_pipeline(classifier) -> Pipeline:
    return Pipeline(
        [
            # Domain imputation runs before feature engineering so AvgMonthlySpend
            # and the rest of the engineered features see the corrected value.
            ("total_charges", TotalChargesImputer()),
            ("features", FeatureEngineer()),
            ("preprocessor", build_preprocessor()),
            ("classifier", classifier),
        ]
    )


def model_specs(cv) -> dict:
    """Search spaces are intentionally small enough to audit and rerun."""
    return {
        "Logistic Regression": {
            "pipeline": make_pipeline(
                LogisticRegression(max_iter=3000, solver="lbfgs", random_state=RANDOM_STATE)
            ),
            "search": GridSearchCV,
            "params": {
                "classifier__C": [0.01, 0.1, 1.0, 10.0],
            },
            "search_params": {"cv": cv, "scoring": "roc_auc", "n_jobs": -1, "refit": True},
        },
        "Decision Tree": {
            "pipeline": make_pipeline(
                DecisionTreeClassifier(random_state=RANDOM_STATE)
            ),
            "search": GridSearchCV,
            "params": {
                "classifier__max_depth": [3, 4, 5, 6, 8, None],
                "classifier__min_samples_leaf": [1, 5, 10, 20],
            },
            "search_params": {"cv": cv, "scoring": "roc_auc", "n_jobs": -1, "refit": True},
        },
        "Random Forest": {
            "pipeline": make_pipeline(
                RandomForestClassifier(random_state=RANDOM_STATE, n_jobs=1)
            ),
            "search": RandomizedSearchCV,
            "params": {
                "classifier__n_estimators": [250, 400],
                "classifier__max_depth": [4, 6, 8, 12, None],
                "classifier__min_samples_leaf": [1, 3, 5, 10],
                "classifier__max_features": ["sqrt", 0.5],
            },
            "search_params": {
                "cv": cv,
                "scoring": "roc_auc",
                "n_iter": 12,
                "n_jobs": -1,
                "refit": True,
                "random_state": RANDOM_STATE,
            },
        },
        "Gradient Boosting": {
            "pipeline": make_pipeline(GradientBoostingClassifier(random_state=RANDOM_STATE)),
            "search": RandomizedSearchCV,
            "params": {
                "classifier__n_estimators": [160, 240, 320],
                "classifier__learning_rate": [0.03, 0.05, 0.08, 0.1],
                "classifier__max_depth": [2, 3, 4],
                "classifier__min_samples_leaf": [1, 3, 5, 10],
                "classifier__subsample": [0.8, 1.0],
            },
            "search_params": {
                "cv": cv,
                "scoring": "roc_auc",
                "n_iter": 14,
                "n_jobs": -1,
                "refit": True,
                "random_state": RANDOM_STATE,
            },
        },
    }


def choose_threshold(y_true: np.ndarray, proba: np.ndarray, beta: float = 1.5) -> float:
    """Pick the threshold that maximises F-beta on cross-validated predictions.

    Beta > 1 intentionally leans towards recall: in retention the cost of
    missing a likely churner is usually higher than the cost of one extra
    outreach conversation.
    """
    grid = np.round(np.arange(0.05, 0.901, 0.01), 2)
    scores = [fbeta_score(y_true, (proba >= t).astype(int), beta=beta, zero_division=0) for t in grid]
    best_idx = int(np.argmax(scores))
    return float(round(grid[best_idx], 2))


def downsample(x: np.ndarray, y: np.ndarray, n: int = 140) -> list[dict]:
    if len(x) == 0:
        return []
    idx = np.unique(np.linspace(0, len(x) - 1, min(n, len(x))).astype(int))
    return [{"x": round(float(x[i]), 5), "y": round(float(y[i]), 5)} for i in idx]


def run_eda(df: pd.DataFrame):
    sns.set_theme(style="white", font="DejaVu Sans")
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)

    fig, ax = plt.subplots(figsize=(7, 4.4))
    inline_svg_background(fig, ax)
    counts = df[TARGET].map({0: "Stayed", 1: "Churned"}).value_counts()
    bars = ax.bar(counts.index, counts.values, color=[COLORS["taupe"], COLORS["mocha"]], width=0.55)
    for bar, value in zip(bars, counts.values):
        ax.text(bar.get_x() + bar.get_width() / 2, value + 60, f"{value:,}\n({value/len(df):.1%})",
                ha="center", va="bottom", color=COLORS["espresso"], fontsize=10)
    ax.set_title("Observed churn in the IBM Telco dataset", fontsize=14, loc="left", pad=16)
    ax.set_ylabel("Customers")
    ax.set_ylim(0, max(counts.values) * 1.2)
    save_fig(fig, "churn_distribution.png")

    fig, ax = plt.subplots(figsize=(8, 4.6))
    inline_svg_background(fig, ax)
    contract = (
        df.groupby("Contract")[TARGET].agg(["mean", "size"]).reindex(
            ["Month-to-month", "One year", "Two year"]
        )
    )
    bars = ax.bar(contract.index, contract["mean"] * 100, color=COLORS["mocha"], width=0.5)
    for bar, (_, row) in zip(bars, contract.iterrows()):
        ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 1,
                f"{row['mean']:.1%}\nn={int(row['size']):,}", ha="center", fontsize=9,
                color=COLORS["espresso"])
    ax.set_title("Observed churn rate by contract type", fontsize=14, loc="left", pad=16)
    ax.set_ylabel("Churn rate (%)")
    ax.set_ylim(0, 50)
    save_fig(fig, "contract_churn.png")

    fig, ax = plt.subplots(figsize=(8, 4.6))
    inline_svg_background(fig, ax)
    sns.histplot(data=df, x="tenure", hue=df[TARGET].map({0: "Stayed", 1: "Churned"}),
                 bins=30, palette=[COLORS["taupe"], COLORS["mocha"]], ax=ax, alpha=0.7)
    ax.set_title("Tenure distribution by observed outcome", fontsize=14, loc="left", pad=16)
    ax.set_xlabel("Tenure (months)")
    ax.set_ylabel("Customers")
    save_fig(fig, "tenure_churn.png")

    fig, ax = plt.subplots(figsize=(8, 4.6))
    inline_svg_background(fig, ax)
    sns.kdeplot(data=df, x="MonthlyCharges", hue=df[TARGET].map({0: "Stayed", 1: "Churned"}),
                palette=[COLORS["taupe"], COLORS["mocha"]], fill=True, alpha=0.35, ax=ax)
    ax.set_title("Monthly charges by observed outcome", fontsize=14, loc="left", pad=16)
    ax.set_xlabel("Monthly charges (USD)")
    ax.set_ylabel("Density")
    save_fig(fig, "monthly_charges_churn.png")

    numeric = ["tenure", "MonthlyCharges", "TotalCharges"]
    fig, ax = plt.subplots(figsize=(7, 5.4))
    inline_svg_background(fig, ax)
    corr = df[numeric + [TARGET]].corr()
    sns.heatmap(corr, annot=True, fmt=".2f", cmap="YlOrBr", vmin=-1, vmax=1,
                ax=ax, cbar_kws={"shrink": 0.75}, linewidths=1, linecolor=COLORS["ivory"])
    ax.set_title("Correlation between numeric features and churn", fontsize=14, loc="left", pad=16)
    save_fig(fig, "correlation_heatmap.png")

    fig, ax = plt.subplots(figsize=(8.4, 4.8))
    inline_svg_background(fig, ax)
    service_rates = []
    for col in ["OnlineSecurity", "TechSupport", "OnlineBackup", "DeviceProtection"]:
        rate = df.groupby(col)[TARGET].mean().get("Yes", 0) * 100
        no_rate = df.groupby(col)[TARGET].mean().get("No", 0) * 100
        service_rates.append({"service": col, "Yes": rate, "No": no_rate})
    service_df = pd.DataFrame(service_rates).set_index("service")
    service_df.plot(kind="barh", color=[COLORS["mocha"], COLORS["taupe"]], ax=ax, width=0.65)
    ax.set_title("Observed churn rate with and without support services", fontsize=14, loc="left", pad=16)
    ax.set_xlabel("Churn rate (%)")
    ax.set_ylabel("")
    ax.legend(frameon=False, loc="lower right")
    save_fig(fig, "support_services_churn.png")


def plot_model_comparison(comparison: list[dict]):
    # PR-AUC is the pre-declared selection metric. ROC-AUC, Brier and ECE are
    # shown alongside it so the trade-off is visible; lower Brier/ECE is better.
    metrics = ["pr_auc", "roc_auc", "brier", "ece"]
    frame = pd.DataFrame(
        [
            {
                "model": item["model"],
                **{metric: item["validation"].get(metric, 0.0) for metric in metrics},
            }
            for item in comparison
        ]
    )
    fig, ax = plt.subplots(figsize=(10, 4.8))
    inline_svg_background(fig, ax)
    x = np.arange(len(frame))
    width = 0.18
    palette = [COLORS["espresso"], COLORS["mocha"], COLORS["taupe"], COLORS["sage"]]
    offset = (len(metrics) - 1) / 2
    for i, metric in enumerate(metrics):
        ax.bar(x + (i - offset) * width, frame[metric], width, label=metric.upper(),
               color=palette[i])
    ax.set_xticks(x)
    ax.set_xticklabels(frame["model"], fontsize=9)
    ax.set_ylim(0, 1)
    ax.set_ylabel("Out-of-fold score")
    ax.set_title("Model comparison on out-of-fold predictions", fontsize=14, loc="left", pad=16)
    ax.legend(frameon=False, ncol=4, fontsize=8, loc="upper center", bbox_to_anchor=(0.5, -0.12))
    save_fig(fig, "model_comparison.png")


def plot_curves(curves: dict):
    fig, ax = plt.subplots(figsize=(6.2, 5.2))
    inline_svg_background(fig, ax)
    palette = [COLORS["espresso"], COLORS["mocha"], COLORS["taupe"], COLORS["sage"]]
    for (name, data), color in zip(curves["roc"].items(), palette):
        points = data["points"]
        ax.plot([p["x"] for p in points], [p["y"] for p in points], color=color, lw=2, label=f"{name} · {data['auc']:.3f}")
    ax.plot([0, 1], [0, 1], color="#D9CCBB", ls="--", lw=1)
    ax.set_xlabel("False positive rate")
    ax.set_ylabel("True positive rate")
    ax.set_title("ROC curves · held-out test set", fontsize=14, loc="left", pad=16)
    ax.legend(frameon=False, fontsize=8, loc="lower right")
    save_fig(fig, "roc_curves.png")

    fig, ax = plt.subplots(figsize=(6.2, 5.2))
    inline_svg_background(fig, ax)
    for (name, data), color in zip(curves["pr"].items(), palette):
        points = data["points"]
        ax.plot([p["x"] for p in points], [p["y"] for p in points], color=color, lw=2, label=f"{name} · {data['ap']:.3f}")
    baseline = curves.get("baseline", 0.265)
    ax.axhline(baseline, color="#D9CCBB", ls="--", lw=1)
    ax.set_xlabel("Recall")
    ax.set_ylabel("Precision")
    ax.set_ylim(0, 1.02)
    ax.set_title("Precision–recall curves · held-out test set", fontsize=14, loc="left", pad=16)
    ax.legend(frameon=False, fontsize=8, loc="lower left")
    save_fig(fig, "pr_curves.png")


def plot_final_diagnostics(metrics: dict, calibration: dict):
    cm = metrics["confusion_matrix"]
    matrix = np.array([[cm["tn"], cm["fp"]], [cm["fn"], cm["tp"]]])
    fig, ax = plt.subplots(figsize=(5, 4.2))
    inline_svg_background(fig, ax)
    sns.heatmap(matrix, annot=True, fmt=",d", cmap="YlOrBr", cbar=False, ax=ax,
                xticklabels=["Predicted stay", "Predicted churn"],
                yticklabels=["Actual stay", "Actual churn"],
                linewidths=2, linecolor=COLORS["ivory"])
    ax.set_title("Final model confusion matrix", fontsize=14, loc="left", pad=16)
    save_fig(fig, "confusion_matrix.png")

    fig, ax = plt.subplots(figsize=(6, 5.2))
    inline_svg_background(fig, ax)
    points = calibration["points"]
    ax.plot([0, 1], [0, 1], ls="--", color="#D9CCBB", lw=1)
    ax.plot([p["predicted"] for p in points], [p["observed"] for p in points],
            marker="o", ms=5, color=COLORS["mocha"], lw=2)
    ax.set_xlabel("Mean predicted probability")
    ax.set_ylabel("Observed churn fraction")
    ax.set_title(f"Calibration · Brier {calibration['brier']:.3f}", fontsize=14, loc="left", pad=16)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    save_fig(fig, "calibration.png")


def plot_shap(importance: list[dict], beeswarm: dict):
    top = importance[:12]
    fig, ax = plt.subplots(figsize=(7.6, 4.9))
    inline_svg_background(fig, ax)
    labels = [item["feature"] for item in reversed(top)]
    values = [item["mean_abs_shap"] for item in reversed(top)]
    ax.barh(labels, values, color=COLORS["mocha"])
    ax.set_xlabel("Mean |SHAP value| (log-odds)")
    ax.set_title("Global feature importance", fontsize=14, loc="left", pad=16)
    save_fig(fig, "shap_importance.png")

    features = beeswarm["features"][:7]
    if features:
        fig, ax = plt.subplots(figsize=(8.2, 5.4))
        inline_svg_background(fig, ax)
        cmap = matplotlib.colors.LinearSegmentedColormap.from_list("warm", ["#C7AA8B", "#96745A", "#493629"])
        for row_idx, feature in enumerate(reversed(features)):
            xs = [p["x"] for p in feature["points"]]
            ys = [row_idx + p["y"] * 0.55 for p in feature["points"]]
            colors = [p["color"] for p in feature["points"]]
            ax.scatter(xs, ys, c=colors, cmap=cmap, s=13, alpha=0.8, linewidths=0)
        ax.set_yticks(range(len(features)))
        ax.set_yticklabels([f["feature"] for f in reversed(features)])
        ax.axvline(0, color="#D9CCBB", lw=1)
        ax.set_xlabel("SHAP value (impact on log-odds of churn)")
        ax.set_title("SHAP summary · held-out sample", fontsize=14, loc="left", pad=16)
        save_fig(fig, "shap_beeswarm.png")


def train() -> dict:
    started = time.time()
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)

    if not RAW_DATA_PATH.exists():
        raise FileNotFoundError(
            f"Dataset missing at {RAW_DATA_PATH}. Run the download command in the README."
        )

    dataset_hash = hashlib.sha256(RAW_DATA_PATH.read_bytes()).hexdigest()
    raw = pd.read_csv(RAW_DATA_PATH)
    df = clean_raw_data(raw)
    raw_rows = len(raw)
    churn_count = int(df[TARGET].sum())
    churn_rate = float(df[TARGET].mean())
    missing_total = int(pd.to_numeric(raw["TotalCharges"], errors="coerce").isna().sum())

    print(f"Loaded {len(df):,} customers · churn {churn_count:,} ({churn_rate:.2%})")
    run_eda(df)

    # customerID travels with the split for reporting, but the pipeline's
    # FeatureEngineer selects only model inputs and ignores it.
    X = df[["customerID"] + RAW_FEATURES + PROTECTED_FEATURES].copy()
    y = df[TARGET].to_numpy()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
    )
    X_train_raw = X_train.reset_index(drop=True)
    X_test_raw = X_test.reset_index(drop=True)

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    specs = model_specs(cv)
    results = []
    fitted = {}
    oof_probabilities = {}
    curves = {"roc": {}, "pr": {}}
    baseline_rate = float(np.mean(y_test))
    curves["baseline"] = round(baseline_rate, 4)

    for name, spec in specs.items():
        print(f"\nTraining {name}…")
        if spec["search"] is GridSearchCV:
            search = GridSearchCV(spec["pipeline"], spec["params"], **spec["search_params"])
        else:
            search = RandomizedSearchCV(spec["pipeline"], spec["params"], **spec["search_params"])
        search.fit(X_train_raw, y_train)
        best = search.best_estimator_
        best_params = {
            key.replace("classifier__", ""): (value if isinstance(value, (str, int, float, type(None))) else str(value))
            for key, value in search.best_params_.items()
        }

        # Out-of-fold predictions are the only validation signal used to compare
        # models. The holdout is not touched in this loop.
        oof = cross_val_predict(
            best, X_train_raw, y_train, cv=cv, method="predict_proba", n_jobs=-1
        )[:, 1]
        oof_probabilities[name] = oof
        oof_calibration = calibration_table(
            y_train,
            oof,
            dataset_label="out-of-fold training predictions",
        )
        validation = {
            "pr_auc": round(float(average_precision_score(y_train, oof)), 4),
            "roc_auc": round(float(roc_auc_score(y_train, oof)), 4),
            "brier": round(float(brier_score_loss(y_train, oof)), 4),
            "ece": oof_calibration["ece"],
            "log_loss": round(float(log_loss(y_train, oof, labels=[0, 1])), 4),
            "n": int(len(y_train)),
            "observed_churn_rate": round(float(np.mean(y_train)), 4),
        }

        results.append(
            {
                "model": name,
                "algorithm": type(best.named_steps["classifier"]).__name__,
                "best_params": best_params,
                "validation": validation,
                "selection_metric": "pr_auc",
                "selection_score": validation["pr_auc"],
                "cv_roc_auc_mean": round(float(search.cv_results_["mean_test_score"][search.best_index_]), 4),
                "cv_roc_auc_std": round(float(search.cv_results_["std_test_score"][search.best_index_]), 4),
            }
        )
        fitted[name] = best
        print(f"  best params: {best_params}")
        print(
            f"  OOF PR-AUC {validation['pr_auc']:.4f} · ROC-AUC {validation['roc_auc']:.4f} · "
            f"Brier {validation['brier']:.4f} · ECE {validation['ece']:.4f} · "
            f"LogLoss {validation['log_loss']:.4f}"
        )

    # Pre-declared selection rule: highest OOF PR-AUC, with Brier and ROC-AUC
    # only as deterministic tie-breakers. No holdout data is used here.
    comparison = sorted(
        results,
        key=lambda item: (
            -item["selection_score"],
            item["validation"]["brier"],
            -item["validation"]["roc_auc"],
        ),
    )
    chosen = comparison[0]
    final_name = chosen["model"]
    final_pipeline = fitted[final_name]
    final_oof = oof_probabilities[final_name]
    final_threshold = choose_threshold(y_train, final_oof, beta=1.5)
    final_validation = classification_metrics(y_train, final_oof, final_threshold)
    final_validation.update(
        {
            "pr_auc": chosen["validation"]["pr_auc"],
            "ece": chosen["validation"]["ece"],
            "log_loss": chosen["validation"]["log_loss"],
        }
    )
    print(f"\nSelected {final_name} by highest out-of-fold PR-AUC (not holdout data).")
    print(f"  tuned F1.5 threshold: {final_threshold:.2f}")

    # One-time holdout read, after model selection. These rows are reported for
    # transparency; they never re-rank the candidates.
    for item in comparison:
        model_proba = fitted[item["model"]].predict_proba(X_test_raw)[:, 1]
        model_calibration = calibration_table(y_test, model_proba)
        item["test"] = {
            "roc_auc": round(float(roc_auc_score(y_test, model_proba)), 4),
            "pr_auc": round(float(average_precision_score(y_test, model_proba)), 4),
            "brier": round(float(brier_score_loss(y_test, model_proba)), 4),
            "ece": model_calibration["ece"],
            "log_loss": round(float(log_loss(y_test, model_proba, labels=[0, 1])), 4),
            "n": int(len(y_test)),
            "observed_churn_rate": round(float(np.mean(y_test)), 4),
        }
        fpr, tpr, _ = roc_curve(y_test, model_proba)
        precision, recall, _ = precision_recall_curve(y_test, model_proba)
        curves["roc"][item["model"]] = {
            "auc": round(float(roc_auc_score(y_test, model_proba)), 4),
            "points": downsample(fpr, tpr),
        }
        curves["pr"][item["model"]] = {
            "ap": round(float(average_precision_score(y_test, model_proba)), 4),
            "points": downsample(recall[::-1], precision[::-1]),
        }

    # Final one-time evaluation on the untouched holdout.
    test_proba = final_pipeline.predict_proba(X_test_raw)[:, 1]
    test_metrics = classification_metrics(y_test, test_proba, final_threshold)
    test_metrics["pr_auc"] = round(float(average_precision_score(y_test, test_proba)), 4)
    test_metrics["ece"] = calibration_table(y_test, test_proba)["ece"]
    majority_baseline_accuracy = round(max(baseline_rate, 1.0 - baseline_rate), 4)
    calibration = calibration_table(y_test, test_proba)
    fairness = fairness_report(X_test_raw, y_test, test_proba, final_threshold)
    drift = drift_report(X_train_raw, X_test_raw)
    auc_ci = bootstrap_auc_ci(y_test, test_proba)

    # Segmentation is unsupervised and fitted on the training rows only. Labels
    # are assigned to every customer for visualization, but cluster IDs are not
    # model inputs and cannot leak into the churn classifier.
    train_mask = df["customerID"].isin(X_train_raw["customerID"])
    train_frame = df.loc[train_mask].reset_index(drop=True)
    segmentation = fit_segmentation(
        train_frame,
        train_frame[TARGET],
        fit_rows=int(len(train_frame)),
    )
    print("Segments:", ", ".join(f"{p['name']} ({p['n']})" for p in segmentation["profiles"]))

    # Global SHAP on a reproducible sample of the holdout.
    rng = np.random.default_rng(RANDOM_STATE)
    sample_n = min(500, len(X_test_raw))
    sample_idx = rng.choice(len(X_test_raw), sample_n, replace=False)
    X_sample = X_test_raw.iloc[sample_idx].reset_index(drop=True)
    explainer = ChurnExplainer(final_pipeline, background=X_train_raw.sample(min(200, len(X_train_raw)), random_state=RANDOM_STATE))
    _, grouped, engineered_sample = explainer.explain_rows(X_sample)
    importance = global_importance(grouped, FEATURE_LABELS)
    beeswarm = beeswarm_payload(grouped, X_sample, engineered_sample, top_n=8)
    plot_shap(importance, beeswarm)

    # Persist predictions for every customer using the final model.
    all_proba = final_pipeline.predict_proba(X)[:, 1]
    segment_ids, segment_names = (None, None)
    from .segmentation import assign_segments

    segment_ids, segment_names = assign_segments(X, segmentation)
    predictions = pd.DataFrame(
        {
            "customerID": df["customerID"],
            "gender": df["gender"],
            "SeniorCitizen": df["SeniorCitizen"],
            "Partner": df["Partner"],
            "Dependents": df["Dependents"],
            "tenure": df["tenure"].astype(int),
            "PhoneService": df["PhoneService"],
            "MultipleLines": df["MultipleLines"],
            "InternetService": df["InternetService"],
            "OnlineSecurity": df["OnlineSecurity"],
            "OnlineBackup": df["OnlineBackup"],
            "DeviceProtection": df["DeviceProtection"],
            "TechSupport": df["TechSupport"],
            "StreamingTV": df["StreamingTV"],
            "StreamingMovies": df["StreamingMovies"],
            "Contract": df["Contract"],
            "PaperlessBilling": df["PaperlessBilling"],
            "PaymentMethod": df["PaymentMethod"],
            "MonthlyCharges": df["MonthlyCharges"],
            "TotalCharges": df["TotalCharges"],
            "actual_churn": df[TARGET].astype(int),
            "predicted_probability": np.round(all_proba, 6),
            "predicted_label": (all_proba >= final_threshold).astype(int),
            "risk_band": [risk_band(float(p), final_threshold) for p in all_proba],
            "segment_id": segment_ids,
            "segment_name": segment_names,
        }
    )
    predictions["split"] = np.where(
        df["customerID"].isin(X_test["customerID"]), "test", "train"
    )
    predictions.to_csv(PROCESSED_DIR / "customer_predictions.csv", index=False)

    # Persist everything the API needs.
    joblib.dump(final_pipeline, MODELS_DIR / "churn_pipeline.joblib")
    shap_background = X_train_raw.sample(min(200, len(X_train_raw)), random_state=RANDOM_STATE)
    joblib.dump(shap_background, MODELS_DIR / "shap_background.joblib")

    plot_model_comparison(comparison)
    plot_curves(curves)
    plot_final_diagnostics(test_metrics, calibration)

    trained_at = datetime.now(timezone.utc).isoformat()
    version = f"churn-{final_name.lower().replace(' ', '-')}-{dataset_hash[:6]}-v2.0"
    dataset_stats = {
        "name": "IBM Telco Customer Churn",
        "source": "https://github.com/IBM/telco-customer-churn-on-icp4d",
        "raw_rows": raw_rows,
        "rows_after_cleaning": int(len(df)),
        "duplicate_customer_ids_removed": int(raw_rows - len(df)),
        "churn_count": churn_count,
        "churn_rate": round(churn_rate, 4),
        "missing_total_charges": missing_total,
        "train_rows": int(len(X_train_raw)),
        "test_rows": int(len(X_test_raw)),
        "test_churn_rate": round(float(np.mean(y_test)), 4),
        "sha256": dataset_hash,
    }
    limitations = [
        "The IBM Telco dataset is a public, cross-sectional sample without event timestamps; it does not represent any specific company's live customer base.",
        "Predictions are statistical associations and must not be read as causal effects or guaranteed outcomes.",
        "Gender and senior-citizen status are excluded from model features. Fairness metrics are observational; large gaps can reflect genuine base-rate differences and correlated proxy features, and require review rather than being dismissed as noise.",
        "The model is trained on one historical snapshot and needs periodic recalibration and drift review before production use.",
        "Feedback is stored separately and never automatically retrained into the production model; retraining requires a reviewed pipeline run.",
        "Revenue and ROI calculations are hypothetical scenarios driven by user assumptions, not measured business savings.",
        "The model is a decision-support aid. Retention actions should remain human-reviewed and compliant with local policy.",
    ]
    metadata = {
        "project": {
            "name": "CHURNÉ",
            "tagline": "Customer Intelligence & Retention",
            "model_version": version,
            "api_model_version": "1.0.0",
            "trained_at": trained_at,
            "training_date_display": datetime.now(timezone.utc).strftime("%d %B %Y"),
            "random_state": RANDOM_STATE,
            "python": platform.python_version(),
            "scikit_learn": sklearn.__version__,
            "pandas": pd.__version__,
            "numpy": np.__version__,
        },
        "dataset": dataset_stats,
        "model": {
            "name": final_name,
            "algorithm": type(final_pipeline.named_steps["classifier"]).__name__,
            "threshold": final_threshold,
            "threshold_method": "F1.5-optimal on out-of-fold training predictions; beta=1.5 leans toward recall.",
            "selection_method": "Highest out-of-fold PR-AUC (average precision) across 5-fold StratifiedKFold predictions. ROC-AUC, Brier score, ECE and log loss are reported alongside it; the holdout was not used to select the model.",
            "selection_note": "PR-AUC is the pre-declared primary selection metric because it focuses on the minority churn class. The holdout is read once after selection; a model with a slightly higher holdout ROC-AUC is not retroactively selected.",
            "selection_metric": "OOF PR-AUC",
            "selection_score": chosen["selection_score"],
            "best_params": chosen["best_params"],
            "input_features": RAW_FEATURES,
            "excluded_sensitive_features": PROTECTED_FEATURES,
            "n_input_features": len(RAW_FEATURES),
            "n_transformed_features": int(len(explainer.feature_names)),
            "risk_bands": risk_bands_for_threshold(final_threshold),
            "majority_class_accuracy": majority_baseline_accuracy,
            "test_metrics": test_metrics,
            "validation_metrics": final_validation,
            "roc_auc_ci": auc_ci,
            "calibration": calibration,
            "calibration_method": (
                "No post-hoc calibration wrapper. class_weight='balanced' was removed from "
                "all candidate estimators so predicted probabilities preserve the observed "
                "base rate. Out-of-fold ECE is reported for the selected model; if it had "
                "exceeded 0.05, a CalibratedClassifierCV would be fitted inside CV and the "
                "base tree estimator retained for SHAP."
            ),
            "fairness": fairness,
            "drift": drift,
            "limitations": limitations,
            "plots": {
                "churn_distribution": "churn_distribution.png",
                "contract_churn": "contract_churn.png",
                "tenure_churn": "tenure_churn.png",
                "monthly_charges_churn": "monthly_charges_churn.png",
                "correlation_heatmap": "correlation_heatmap.png",
                "support_services_churn": "support_services_churn.png",
                "model_comparison": "model_comparison.png",
                "roc_curves": "roc_curves.png",
                "pr_curves": "pr_curves.png",
                "confusion_matrix": "confusion_matrix.png",
                "calibration": "calibration.png",
                "shap_importance": "shap_importance.png",
                "shap_beeswarm": "shap_beeswarm.png",
            },
        },
        "segmentation": {
            key: value for key, value in segmentation.items() if key not in {"scaler", "kmeans"}
        },
    }
    metrics_payload = {
        "comparison": comparison,
        "curves": curves,
        "final_model": final_name,
        "selection_metric": "OOF PR-AUC",
        "selection_note": metadata["model"]["selection_note"],
        "threshold": final_threshold,
        "final_validation": final_validation,
        "final_test": test_metrics,
        "majority_class_accuracy": majority_baseline_accuracy,
        "baseline_churn_rate": round(baseline_rate, 4),
    }
    shap_payload = {"importance": importance, "beeswarm": beeswarm}
    (MODELS_DIR / "model_metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    (MODELS_DIR / "metrics.json").write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")
    (MODELS_DIR / "shap.json").write_text(json.dumps(shap_payload, indent=2), encoding="utf-8")

    elapsed = time.time() - started
    metadata["training_duration_seconds"] = round(elapsed, 1)
    (MODELS_DIR / "model_metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    write_model_card(metadata, metrics_payload)
    print(f"\nDone in {elapsed/60:.1f} min. Model artifacts written to {MODELS_DIR}")
    return metadata


def write_model_card(metadata: dict, metrics: dict) -> None:
    m = metadata["model"]
    d = metadata["dataset"]
    test = m["test_metrics"]
    fairness_rows = "\n".join(
        f"| {g['attribute']} | {g['group']} | {g['n']:,} | {g['observed_churn_rate']:.1%} | "
        f"{g['predicted_positive_rate']:.1%} | {g['recall']:.3f} | {g['f1']:.3f} |"
        for g in m["fairness"]["groups"]
    )
    disparity_rows = "\n".join(
        f"| {disp['attribute']} | {disp['demographic_parity_difference']:.1%} | "
        f"{disp['equal_opportunity_difference']:.1%} | {disp['flag']} |"
        for disp in m["fairness"]["disparities"]
    )
    comparison_rows = "\n".join(
        f"| {row['model']} | {row['validation']['pr_auc']:.3f} | {row['validation']['roc_auc']:.3f} | "
        f"{row['validation']['brier']:.3f} | {row['validation']['ece']:.3f} | "
        f"{row['validation']['log_loss']:.3f} | {row['test']['roc_auc']:.3f} |"
        for row in metrics["comparison"]
    )
    card = f"""# Model Card — CHURNÉ Customer Retention Risk Model

**Version:** `{metadata['project']['model_version']}`  
**Trained:** {metadata['project']['training_date_display']}  
**Algorithm:** {m['algorithm']}  
**Selection metric:** {m['selection_metric']} ({m['selection_score']:.4f})  
**Decision threshold:** {m['threshold']:.2f}  
**Dataset:** IBM Telco Customer Churn ({d['rows_after_cleaning']:,} rows; {d['churn_rate']:.2%} observed churn)  
**Dataset SHA-256:** `{d['sha256']}`

> This model is a portfolio demonstration trained on a public dataset. It is not a validated production credit, pricing or employment decision system.

## Intended use

Prioritise customers for human-reviewed retention outreach and support. Predictions support triage; they do not determine eligibility, pricing or service access.

## Out-of-scope use

- Automated denial of service, discriminatory targeting or pricing.
- Use as proof of causal impact.
- Deployment on a different population without validation and drift monitoring.
- Replacing human judgement in regulated decisions.

## Model inputs

The model uses {m['n_input_features']} raw customer attributes: contract, tenure, charges, internet/phone services, support and streaming services, payment method, household flags and paperless billing.

**Excluded protected attributes:** gender and senior-citizen status. These are retained only for post-hoc fairness auditing and display.

## Validation results (held-out 20%)

| Metric | Value |
|---|---|
| ROC-AUC | {test['roc_auc']:.3f} |
| PR-AUC | {test['pr_auc']:.3f} |
| Accuracy | {test['accuracy']:.3f} |
| Majority-class accuracy baseline | {m['majority_class_accuracy']:.3f} |
| Precision | {test['precision']:.3f} |
| Recall | {test['recall']:.3f} |
| F1 | {test['f1']:.3f} |
| Brier score | {test['brier']:.3f} |
| Expected calibration error (ECE) | {test['ece']:.3f} |
| Log loss | {test['log_loss']:.3f} |
| Threshold | {test['threshold']:.2f} |

The majority-class baseline (always predict "stay") reaches {m['majority_class_accuracy']:.1%} accuracy but catches zero churners. The tuned F1.5 policy deliberately sacrifices some accuracy to recover recall, because a missed churner is weighted 2.25× more heavily than a false positive in the threshold rule.

### Model comparison (selection uses out-of-fold validation, not the holdout)

| Model | OOF PR-AUC | OOF ROC-AUC | OOF Brier | OOF ECE | OOF Log loss | Holdout ROC-AUC |
|---|---|---|---|---|---|---|
{comparison_rows}

The final model was selected strictly by highest out-of-fold PR-AUC. The holdout column is shown for transparency after selection and was not used to re-rank the models. Brier, ECE and log loss are calibration diagnostics, not selection criteria.

## Calibration

Brier score: **{m['calibration']['brier']:.3f}**; expected calibration error: **{m['calibration']['ece']:.3f}** (10 quantile bins, held-out set). {m['calibration_method']}

## Risk bands and action cutoff

Risk bands are aligned to the tuned threshold: low `< {m['threshold']:.2f}`, medium `{m['threshold']:.2f}–{m['risk_bands']['high']['min']:.2f}`, high `≥ {m['risk_bands']['high']['min']:.2f}`. A medium or high band therefore always corresponds to a positive binary action at the tuned cutoff.

## Fairness audit

Fairness is observational on the held-out test set at threshold {m['fairness']['threshold']:.2f}. Sensitive attributes are not model inputs.

| Attribute | Group | n | Observed churn | Predicted positive | Recall | F1 |
|---|---|---|---|---|---|---|
{fairness_rows}

| Attribute | Demographic-parity gap | Equal-opportunity gap | Review flag |
|---|---:|---:|---|
{disparity_rows}

{m['fairness']['tolerance_note']}

{m['fairness']['base_rate_context']}

## Drift monitoring

The public dataset has no event timestamp. PSI is computed between the training split (reference) and held-out split (monitoring window) to demonstrate the method; it is **not** a live production drift signal.

## Limitations

""" + "\n".join(f"- {item}" for item in m["limitations"]) + f"""

## Ethical considerations

- SHAP values describe model associations, not causes.
- Recommendations are deterministic business rules and do not guarantee retention.
- All ROI figures are hypothetical scenarios based on user-entered assumptions.
- Feedback used for future retraining must be reviewed; the production model is never retrained automatically.

## Reproducibility

Random seed `{metadata['project']['random_state']}`, stratified 80/20 split, 5-fold cross-validation, and pinned library versions in `requirements.txt`. `TotalCharges` missing values are imputed inside the pipeline by `TotalChargesImputer` (0.0 for `tenure == 0`, otherwise `MonthlyCharges * tenure`). K-Means is fitted on the training rows only and its cluster IDs are not classifier inputs. Rebuild with `python -m ml.train`.
"""
    (Path(__file__).resolve().parents[1] / "docs" / "MODEL_CARD.md").write_text(card, encoding="utf-8")


if __name__ == "__main__":
    train()
