"""Deterministic, auditable retention rules and ROI arithmetic."""
from __future__ import annotations

from typing import Any

from .config import risk_band


def build_recommendations(
    customer: dict[str, Any],
    probability: float,
    factors: list[dict] | None = None,
    action_threshold: float = 0.30,
) -> dict:
    """Create business recommendations from profile, risk and SHAP factors.

    Every rule is explicit and testable. SHAP factors are used as *model
    associations* only; the text never claims causality or guaranteed
    retention. Sensitive attributes are not read by this function.
    """
    factors = factors or []
    band = risk_band(probability, action_threshold)
    tenure = float(customer.get("tenure", 0) or 0)
    monthly = float(customer.get("MonthlyCharges", 0) or 0)
    contract = str(customer.get("Contract", ""))
    payment = str(customer.get("PaymentMethod", ""))
    internet = str(customer.get("InternetService", ""))
    tech_support = str(customer.get("TechSupport", ""))
    online_security = str(customer.get("OnlineSecurity", ""))
    support_count = sum(
        1
        for col in ["OnlineSecurity", "OnlineBackup", "DeviceProtection", "TechSupport"]
        if str(customer.get(col)) == "Yes"
    )
    top_keys = {item["key"] for item in factors[:5]}

    recommendations: list[dict] = []

    def add(
        rule_id: str,
        title: str,
        category: str,
        priority: str,
        reason: str,
        action: str,
    ) -> None:
        recommendations.append(
            {
                "id": rule_id,
                "title": title,
                "category": category,
                "priority": priority,
                "reason": reason,
                "action": action,
                "evidence": "Model association, not a causal claim",
            }
        )

    if band == "high" and contract == "Month-to-month":
        add(
            "RULE-CONTRACT-01",
            "Open a contract flexibility conversation",
            "Contract",
            "High",
            "Month-to-month billing is the customer's current contract and is "
            "one of the strongest associations with elevated churn risk in this profile.",
            "Present one-year options with transparent pricing and an exit-friendly "
            "trial period. Confirm the customer's actual needs before proposing a change.",
        )

    if tenure <= 12:
        add(
            "RULE-TENURE-01",
            "Structured early-life onboarding",
            "Engagement",
            "High" if band == "high" else "Medium",
            f"The customer has only {int(tenure)} month(s) of tenure. Early-tenure "
            "customers are a historically higher-risk group in the training data.",
            "Schedule a 15-minute setup check-in, confirm expectations and share the "
            "support channel with the customer.",
        )

    if payment == "Electronic check":
        add(
            "RULE-BILLING-01",
            "Review billing method and payment friction",
            "Billing",
            "Medium",
            "Electronic check was associated with higher churn in the training data. "
            "This is an association, not evidence that changing the method prevents churn.",
            "Ask whether automatic payment would reduce friction and explain the options "
            "without changing the account unilaterally.",
        )

    if band in {"high", "medium"} and monthly >= 70:
        add(
            "RULE-PRICING-01",
            "Pricing and value review",
            "Pricing",
            f"High" if band == "high" else "Medium",
            f"The customer pays ${monthly:,.2f} per month. Higher monthly charges appear "
            "among the model's risk associations, and price sensitivity can amplify other risks.",
            "Review the current package against usage, identify unused add-ons and offer "
            "a right-sized alternative. Do not promise a discount before approval.",
        )

    if internet == "Fiber optic":
        add(
            "RULE-SERVICE-01",
            "Proactive technical quality check",
            "Service quality",
            "Medium",
            "Fiber optic customers have a distinct churn pattern in the training data. "
            "Service experience is a plausible operational lever; it is not a causal claim.",
            "Check for open tickets and recent service issues before the next renewal "
            "conversation, and route unresolved cases to technical support.",
        )

    if tech_support == "No" or online_security == "No":
        add(
            "RULE-SUPPORT-01",
            "Introduce support and security services",
            "Support",
            "Medium" if band != "low" else "Low",
            "The customer does not currently use all available support or security "
            "services, which are associated with lower churn in the training data.",
            "Explain the available support/security services and their value. Offer a "
            "no-obligation walkthrough rather than an automatic upsell.",
        )

    if band == "high" and support_count >= 2 and tenure >= 24:
        add(
            "RULE-VALUE-01",
            "Prioritise a human retention conversation",
            "Outreach",
            "High",
            "The customer has meaningful tenure and existing support services but the "
            "model still estimates high risk, so a generic campaign is poorly targeted.",
            "Assign a named specialist for a personal check-in and document the outcome "
            "as feedback for future evaluation.",
        )

    if band == "low" and tenure >= 24:
        add(
            "RULE-LOYALTY-01",
            "Loyalty recognition (low priority)",
            "Loyalty",
            "Low",
            "The model estimates low churn probability and the customer has an established "
            "relationship. No costly intervention is indicated by risk alone.",
            "Include the customer in a light-touch loyalty communication and monitor "
            "for changes at the next review.",
        )

    if band == "medium":
        add(
            "RULE-NURTURE-01",
            "Targeted nurture and education",
            "Engagement",
            "Medium",
            "The estimated risk is in the watchlist band, so proportionate engagement is "
            "more appropriate than a high-cost retention offer.",
            "Send use-case guidance and invite the customer to a support clinic. Revisit "
            "the risk estimate at the next scoring cycle.",
        )

    if not recommendations:
        add(
            "RULE-BASELINE-01",
            "Monitor at the next scoring cycle",
            "Monitoring",
            "Low",
            "No specific risk pattern triggered a higher-priority rule for this profile.",
            "Keep the customer in normal service. Re-score when new data is available.",
        )

    priority_order = {"High": 0, "Medium": 1, "Low": 2}
    recommendations.sort(key=lambda item: priority_order.get(item["priority"], 3))
    recommendations = recommendations[:5]

    top_factors = factors[:3]
    if top_factors:
        factor_text = ", ".join(
            f"{item['feature']} ({item['value']}; {item['direction']} risk)"
            for item in top_factors
        )
        summary = (
            f"Estimated churn probability is {probability:.1%} ({band} risk). The strongest "
            f"model associations for this profile are {factor_text}. The recommended focus "
            f"is {recommendations[0]['title'].lower()}. These are decision-support suggestions, "
            "not guarantees of retention."
        )
    else:
        summary = (
            f"Estimated churn probability is {probability:.1%} ({band} risk). The recommended "
            f"focus is {recommendations[0]['title'].lower()}. These are decision-support "
            "suggestions, not guarantees of retention."
        )

    if top_keys:
        evidence_note = (
            "Recommendation rules were prioritised using the customer profile and the "
            "top SHAP feature associations. SHAP values describe model behaviour, not "
            "cause and effect."
        )
    else:
        evidence_note = (
            "Recommendation rules were prioritised using the customer profile. These are "
            "decision-support suggestions, not guarantees of retention."
        )

    return {
        "probability": round(probability, 6),
        "risk_band": band,
        "recommendations": recommendations,
        "summary": summary,
        "disclaimer": (
            "Recommendations are deterministic business rules using model associations. "
            "They do not establish causality and cannot guarantee retention."
        ),
        "evidence_note": evidence_note,
    }


def calculate_roi(
    customers: int,
    monthly_revenue_per_customer: float,
    churn_probability: float,
    campaign_cost_per_customer: float,
    expected_retention_rate: float,
    clv_months: float,
) -> dict:
    """Transparent what-if arithmetic. All assumptions are echoed back."""
    customers = max(int(customers), 0)
    monthly_revenue_per_customer = max(float(monthly_revenue_per_customer), 0.0)
    churn_probability = min(max(float(churn_probability), 0.0), 1.0)
    campaign_cost_per_customer = max(float(campaign_cost_per_customer), 0.0)
    expected_retention_rate = min(max(float(expected_retention_rate), 0.0), 1.0)
    clv_months = max(float(clv_months), 0.0)

    at_risk_customers = customers * churn_probability
    monthly_revenue_at_risk = at_risk_customers * monthly_revenue_per_customer
    revenue_at_risk = monthly_revenue_at_risk * clv_months
    intervention_cost = customers * campaign_cost_per_customer
    retained_customers = at_risk_customers * expected_retention_rate
    retained_monthly_value = retained_customers * monthly_revenue_per_customer
    retained_value = retained_monthly_value * clv_months
    net_benefit = retained_value - intervention_cost
    roi_ratio = net_benefit / intervention_cost if intervention_cost > 0 else None
    break_even_rate = (
        intervention_cost / revenue_at_risk if revenue_at_risk > 0 else None
    )
    payback_months = (
        intervention_cost / retained_monthly_value if retained_monthly_value > 0 else None
    )

    return {
        "assumptions": {
            "customers": customers,
            "monthly_revenue_per_customer": round(monthly_revenue_per_customer, 2),
            "churn_probability": round(churn_probability, 4),
            "campaign_cost_per_customer": round(campaign_cost_per_customer, 2),
            "expected_retention_rate": round(expected_retention_rate, 4),
            "clv_months": round(clv_months, 2),
        },
        "at_risk_customers": round(at_risk_customers, 2),
        "monthly_revenue_at_risk": round(monthly_revenue_at_risk, 2),
        "revenue_at_risk": round(revenue_at_risk, 2),
        "intervention_cost": round(intervention_cost, 2),
        "retained_customers": round(retained_customers, 2),
        "retained_value": round(retained_value, 2),
        "net_benefit": round(net_benefit, 2),
        "roi_ratio": round(roi_ratio, 4) if roi_ratio is not None else None,
        "break_even_retention_rate": (
            round(break_even_rate, 4)
            if break_even_rate is not None and break_even_rate <= 1
            else None
        ),
        "break_even_display": (
            f"{break_even_rate:.1%}" if break_even_rate is not None and break_even_rate <= 1 else "Not reachable under these assumptions"
        ),
        "payback_months": round(payback_months, 2) if payback_months is not None else None,
        "disclaimer": (
            "These are hypothetical estimates based on the assumptions entered above. "
            "They are not actual savings and do not guarantee retention outcomes."
        ),
    }
