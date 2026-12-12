# Model Card — CHURNÉ Customer Retention Risk Model

**Version:** `churn-gradient-boosting-16320c-v2.0`  
**Trained:** 12 December 2026  
**Algorithm:** GradientBoostingClassifier  
**Selection metric:** OOF PR-AUC (0.6629)  
**Decision threshold:** 0.19  
**Dataset:** IBM Telco Customer Churn (7,043 rows; 26.54% observed churn)  
**Dataset SHA-256:** `16320c9c1ec72448db59aa0a26a0b95401046bef5d02fd3aeb906448e3055e91`

> This model is a portfolio demonstration trained on a public dataset. It is not a validated production credit, pricing or employment decision system.

## Intended use

Prioritise customers for human-reviewed retention outreach and support. Predictions support triage; they do not determine eligibility, pricing or service access.

## Out-of-scope use

- Automated denial of service, discriminatory targeting or pricing.
- Use as proof of causal impact.
- Deployment on a different population without validation and drift monitoring.
- Replacing human judgement in regulated decisions.

## Model inputs

The model uses 17 raw customer attributes: contract, tenure, charges, internet/phone services, support and streaming services, payment method, household flags and paperless billing.

**Excluded protected attributes:** gender and senior-citizen status. These are retained only for post-hoc fairness auditing and display.

## Validation results (held-out 20%)

| Metric | Value |
|---|---|
| ROC-AUC | 0.846 |
| PR-AUC | 0.658 |
| Accuracy | 0.706 |
| Majority-class accuracy baseline | 0.735 |
| Precision | 0.470 |
| Recall | 0.853 |
| F1 | 0.607 |
| Brier score | 0.136 |
| Expected calibration error (ECE) | 0.015 |
| Log loss | 0.417 |
| Threshold | 0.19 |

The majority-class baseline (always predict "stay") reaches 73.5% accuracy but catches zero churners. The tuned F1.5 policy deliberately sacrifices some accuracy to recover recall, because a missed churner is weighted 2.25× more heavily than a false positive in the threshold rule.

### Model comparison (selection uses out-of-fold validation, not the holdout)

| Model | OOF PR-AUC | OOF ROC-AUC | OOF Brier | OOF ECE | OOF Log loss | Holdout ROC-AUC |
|---|---|---|---|---|---|---|
| Gradient Boosting | 0.663 | 0.848 | 0.134 | 0.015 | 0.414 | 0.846 |
| Random Forest | 0.659 | 0.846 | 0.135 | 0.011 | 0.415 | 0.845 |
| Logistic Regression | 0.657 | 0.846 | 0.135 | 0.009 | 0.415 | 0.840 |
| Decision Tree | 0.601 | 0.826 | 0.144 | 0.021 | 0.492 | 0.827 |

The final model was selected strictly by highest out-of-fold PR-AUC. The holdout column is shown for transparency after selection and was not used to re-rank the models. Brier, ECE and log loss are calibration diagnostics, not selection criteria.

## Calibration

Brier score: **0.136**; expected calibration error: **0.015** (10 quantile bins, held-out set). No post-hoc calibration wrapper. class_weight='balanced' was removed from all candidate estimators so predicted probabilities preserve the observed base rate. Out-of-fold ECE is reported for the selected model; if it had exceeded 0.05, a CalibratedClassifierCV would be fitted inside CV and the base tree estimator retained for SHAP.

## Risk bands and action cutoff

Risk bands are aligned to the tuned threshold: low `< 0.19`, medium `0.19–0.60`, high `≥ 0.60`. A medium or high band therefore always corresponds to a positive binary action at the tuned cutoff.

## Fairness audit

Fairness is observational on the held-out test set at threshold 0.19. Sensitive attributes are not model inputs.

| Attribute | Group | n | Observed churn | Predicted positive | Recall | F1 |
|---|---|---|---|---|---|---|
| Gender | Female | 687 | 28.1% | 48.0% | 0.834 | 0.616 |
| Gender | Male | 722 | 25.1% | 48.2% | 0.873 | 0.597 |
| Senior citizen status | Non-senior | 1,187 | 23.2% | 43.4% | 0.815 | 0.569 |
| Senior citizen status | Senior | 222 | 44.1% | 73.4% | 0.959 | 0.720 |

| Attribute | Demographic-parity gap | Equal-opportunity gap | Review flag |
|---|---:|---:|---|
| Gender | 0.2% | 3.9% | Within tolerance |
| Senior citizen status | 30.0% | 14.4% | Review |

Exploratory review rule: investigate when the demographic-parity or equal-opportunity gap exceeds 10 percentage points. Large gaps are not dismissed as noise; they require checking base rates, proxy features and the action policy.

Across the full dataset, Senior citizens churn at 41.68% (n=1,142) versus 23.61% (n=5,901) for non-seniors. On the holdout, Senior citizens churn at 44.14% (n=222) versus 23.25% (n=1,187) for non-seniors — a 20.9 percentage-point observed base-rate gap. That is not small-sample noise. With base rates this different, exact demographic parity is mathematically incompatible with a well-calibrated model: a model that tracks the observed outcome will predict more positives in the higher-base-rate group. SeniorCitizen is excluded from model inputs, but correlated proxies such as month-to-month contracts, fiber-optic service, electronic-check payment, tenure and charges still drive the higher predicted-positive rate and the equal-opportunity gap. The audit is a prompt for review and mitigation, not proof of intentional discrimination.

## Drift monitoring

The public dataset has no event timestamp. PSI is computed between the training split (reference) and held-out split (monitoring window) to demonstrate the method; it is **not** a live production drift signal.

## Limitations

- The IBM Telco dataset is a public, cross-sectional sample without event timestamps; it does not represent any specific company's live customer base.
- Predictions are statistical associations and must not be read as causal effects or guaranteed outcomes.
- Gender and senior-citizen status are excluded from model features. Fairness metrics are observational; large gaps can reflect genuine base-rate differences and correlated proxy features, and require review rather than being dismissed as noise.
- The model is trained on one historical snapshot and needs periodic recalibration and drift review before production use.
- Feedback is stored separately and never automatically retrained into the production model; retraining requires a reviewed pipeline run.
- Revenue and ROI calculations are hypothetical scenarios driven by user assumptions, not measured business savings.
- The model is a decision-support aid. Retention actions should remain human-reviewed and compliant with local policy.

## Ethical considerations

- SHAP values describe model associations, not causes.
- Recommendations are deterministic business rules and do not guarantee retention.
- All ROI figures are hypothetical scenarios based on user-entered assumptions.
- Feedback used for future retraining must be reviewed; the production model is never retrained automatically.

## Reproducibility

Random seed `42`, stratified 80/20 split, 5-fold cross-validation, and pinned library versions in `requirements.txt`. `TotalCharges` missing values are imputed inside the pipeline by `TotalChargesImputer` (0.0 for `tenure == 0`, otherwise `MonthlyCharges * tenure`). K-Means is fitted on the training rows only and its cluster IDs are not classifier inputs. Rebuild with `python -m ml.train`.
