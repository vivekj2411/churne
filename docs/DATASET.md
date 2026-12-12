# Dataset and attribution

## Source
IBM Telco Customer Churn dataset.

- Source URL: https://github.com/IBM/telco-customer-churn-on-icp4d
- Local file: `data/raw/Telco-Customer-Churn.csv`
- Rows: 7,043
- Observed churn: 1,869 customers (26.54%)
- Missing `TotalCharges`: 11 blank values, all with `tenure == 0`
- SHA-256: `16320c9c1ec72448db59aa0a26a0b95401046bef5d02fd3aeb906448e3055e91`
- Senior citizens: 1,142 customers, 41.68% observed churn
- Non-seniors: 5,901 customers, 23.61% observed churn
- Holdout audit split: 222 Senior citizens at 44.14% churn; 1,187 non-seniors at 23.25% churn

## Usage in this project
- Raw rows are deduplicated by `customerID` and coerced to numeric types.
- `TotalCharges` blanks remain missing through cleaning and are imputed inside the model pipeline by `TotalChargesImputer`: `0.0` when `tenure == 0`, otherwise `MonthlyCharges * tenure`. This replaces generic median imputation and avoids fitting a statistic to the target.
- EDA and cleaning happen before a stratified 80/20 split. Feature engineering, imputation and encoding are fitted inside the scikit-learn pipeline within cross-validation; the holdout is read once.
- `gender` and `SeniorCitizen` are retained for fairness auditing and display but are never model inputs.

## Attribution notes
- The dataset is a public sample and does not represent any specific company's live customer base.
- All statistics, metrics, segments and predictions shown in the app are computed from this dataset and the saved model artifacts.
- No customer records, testimonials or business outcomes are fabricated.

## Reproducibility
Run `python -m ml.train` from the project root. The training script writes `models/model_metadata.json`, `models/metrics.json`, `models/shap.json`, plots and `data/processed/customer_predictions.csv`.
