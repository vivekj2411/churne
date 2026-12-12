const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

export type RiskBand = 'low' | 'medium' | 'high'

export interface Customer {
  customerID: string
  gender: string
  SeniorCitizen: number
  Partner: string
  Dependents: string
  tenure: number
  PhoneService: string
  MultipleLines: string
  InternetService: string
  OnlineSecurity: string
  OnlineBackup: string
  DeviceProtection: string
  TechSupport: string
  StreamingTV: string
  StreamingMovies: string
  Contract: string
  PaperlessBilling: string
  PaymentMethod: string
  MonthlyCharges: number
  TotalCharges: number | null
  actual_churn: boolean
  predicted_probability: number
  predicted_label: number
  risk_band: RiskBand
  risk_label: string
  segment_id: number | null
  segment_name: string | null
  split: string
}

export interface CustomerList {
  items: Customer[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface ShapFactor {
  feature: string
  key: string
  value: string
  shap: number
  direction: 'increases' | 'decreases'
}

export interface Prediction {
  probability: number
  predicted_label: number
  risk_band: RiskBand
  risk_label: string
  threshold: number
  model_version: string
  top_factors: ShapFactor[]
  base_value?: number
}

export interface Explanation extends Prediction {
  base_value: number
  output_space: string
  factors: ShapFactor[]
  caveat: string
}

export interface Recommendation {
  id: string
  title: string
  category: string
  priority: 'High' | 'Medium' | 'Low'
  reason: string
  action: string
  evidence: string
}

export interface RecommendationsResponse {
  probability: number
  risk_band: RiskBand
  recommendations: Recommendation[]
  summary: string
  disclaimer: string
  evidence_note: string
  top_factors?: ShapFactor[]
  customerID?: string
}

export interface CustomerDetail {
  customer: Customer
  prediction: Prediction
  explanation: Explanation
  recommendations: RecommendationsResponse
}

export interface SimulationChange {
  field: string
  label: string
  from: string | number | null
  to: string | number
}

export interface SimulationResponse {
  customerID: string | null
  original_probability: number
  simulated_probability: number
  delta: number
  delta_percentage_points: number
  original_risk_band: RiskBand
  simulated_risk_band: RiskBand
  original_risk_label: string
  simulated_risk_label: string
  changed_attributes: SimulationChange[]
  simulated_features: Record<string, string | number>
  top_factors: ShapFactor[]
  threshold: number
  model_version: string
  disclaimer: string
}

export interface RiskRow {
  risk_band: RiskBand
  label: string
  count: number
  share: number
  churn_rate: number
  avg_probability: number
  avg_monthly: number
  monthly_revenue: number
}

export interface SegmentRow {
  segment_id: number
  name: string
  n: number
  churn_rate: number
  avg_probability: number
  avg_monthly: number
  avg_tenure: number
}

export interface DashboardSummary {
  totals: {
    total_customers: number
    churned_customers: number
    observed_churn_rate: number
    avg_probability: number
    predicted_churners: number
    avg_monthly_charges: number
    total_monthly_revenue: number
    high_risk_monthly_revenue: number
    weighted_monthly_exposure: number
    feedback_records: number
  }
  risk_distribution: RiskRow[]
  contracts: Array<{
    contract: string
    n: number
    churn_rate: number
    avg_probability: number
    high_risk: number
  }>
  internet: Array<{
    service: string
    n: number
    churn_rate: number
    avg_probability: number
  }>
  tenure_bands: Array<{
    band: string
    n: number
    churn_rate: number
    avg_probability: number
  }>
  segments: SegmentRow[]
  top_risk: Customer[]
  model: {
    name: string
    algorithm: string
    version: string
    threshold: number
    test_metrics: Record<string, number | null>
    validation_metrics: Record<string, number | null>
    trained_at: string
    selection_note: string
    selection_metric?: string
    majority_class_accuracy?: number
    risk_bands: Record<string, { min: number; max: number; label: string }>
  }
  dataset: DatasetInfo
  segmentation: SegmentationProfile
}

export interface DatasetInfo {
  name: string
  source: string
  raw_rows: number
  rows_after_cleaning: number
  duplicate_customer_ids_removed: number
  churn_count: number
  churn_rate: number
  missing_total_charges: number
  train_rows: number
  test_rows: number
  test_churn_rate: number
  sha256: string
}

export interface SegmentationProfile {
  profiles: Array<{
    segment_id: number
    name: string
    n: number
    share: number
    churn_rate: number
    avg_tenure: number
    avg_monthly_charges: number
    avg_total_charges: number
    avg_support_services: number
    avg_streaming_services: number
    profile_hint: string
  }>
  silhouette: number
  n_clusters: number
  note: string
}

export interface ModelInfo {
  project: {
    name: string
    tagline: string
    model_version: string
    api_model_version: string
    trained_at: string
    training_date_display: string
    random_state: number
    python: string
    scikit_learn: string
    pandas: string
    numpy: string
  }
  model: {
    name: string
    algorithm: string
    threshold: number
    threshold_method: string
    selection_method: string
    selection_note: string
    selection_metric: string
    selection_score: number
    best_params: Record<string, string | number>
    input_features: string[]
    excluded_sensitive_features: string[]
    n_input_features: number
    n_transformed_features: number
    risk_bands: Record<string, { min: number; max: number; label: string }>
    majority_class_accuracy: number
    test_metrics: TestMetrics
    validation_metrics: TestMetrics
    roc_auc_ci: { low: number; high: number; method: string }
    calibration: Calibration
    calibration_method: string
    fairness: Fairness
    drift: Drift
    limitations: string[]
    plots: Record<string, string>
  }
  dataset: DatasetInfo
  segmentation: SegmentationProfile
  last_sync_at: string
  customer_count: number
}

export interface TestMetrics {
  threshold: number
  accuracy: number
  precision: number
  recall: number
  f1: number
  roc_auc: number | null
  pr_auc: number
  brier: number
  ece: number
  log_loss: number
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number }
  n: number
  observed_churn_rate: number
  predicted_positive_rate: number
}

export interface ValidationMetrics {
  pr_auc: number
  roc_auc: number
  brier: number
  ece: number
  log_loss: number
  n: number
  observed_churn_rate: number
}

export interface ComparisonTestMetrics {
  roc_auc: number
  pr_auc: number
  brier: number
  ece: number
  log_loss: number
  n: number
  observed_churn_rate: number
}

export interface Calibration {
  points: Array<{ predicted: number; observed: number; count: number }>
  brier: number
  ece: number
  note: string
}

export interface FairnessGroup {
  attribute: string
  group: string
  n: number
  observed_churn_rate: number
  predicted_positive_rate: number
  precision: number
  recall: number
  f1: number
  roc_auc: number | null
}

export interface Fairness {
  groups: FairnessGroup[]
  disparities: Array<{
    attribute: string
    demographic_parity_difference: number
    equal_opportunity_difference: number
    flag: string
  }>
  tolerance_note: string
  base_rate_context: string | null
  base_rate_gap_pp: number | null
  governance_note: string
  threshold: number
}

export interface Drift {
  reference_window: string
  monitoring_window: string
  production_status: string
  features: Array<{
    feature: string
    type: string
    psi: number
    status: string
  }>
  thresholds: Record<string, string>
  note: string
}

export interface ModelMetrics {
  comparison: Array<{
    model: string
    algorithm: string
    best_params: Record<string, string | number>
    validation: ValidationMetrics
    test: ComparisonTestMetrics
    selection_metric: string
    selection_score: number
    cv_roc_auc_mean: number
    cv_roc_auc_std: number
  }>
  curves: {
    roc: Record<string, { auc: number; points: Array<{ x: number; y: number }> }>
    pr: Record<string, { ap: number; points: Array<{ x: number; y: number }> }>
    baseline: number
  }
  final_model: string
  selection_metric: string
  selection_note: string
  threshold: number
  final_validation: TestMetrics
  final_test: TestMetrics
  majority_class_accuracy: number
  baseline_churn_rate: number
  calibration: Calibration
  roc_auc_ci: { low: number; high: number; method: string }
  selection_method: string
}

export interface ModelHealth {
  model_name: string
  model_version: string
  trained_at: string
  training_date_display: string
  dataset: DatasetInfo
  test_metrics: TestMetrics
  validation_metrics: TestMetrics
  majority_class_accuracy: number
  selection_metric: string
  selection_score: number
  calibration: Calibration
  calibration_method: string
  fairness: Fairness
  drift: Drift
  roc_auc_ci: { low: number; high: number; method: string }
  limitations: string[]
  protected_features_note: string
  threshold: number
  risk_bands: Record<string, { min: number; max: number; label: string }>
  environment: Record<string, string>
}

export interface GlobalFeature {
  key: string
  feature: string
  mean_abs_shap: number
  share: number
}

export interface BeeswarmPoint {
  x: number
  y: number
  color: number
  value: string | number
}

export interface BeeswarmFeature {
  key: string
  feature: string
  points: BeeswarmPoint[]
  min: number
  max: number
}

export interface Explainability {
  importance: GlobalFeature[]
  beeswarm: { features: BeeswarmFeature[]; sample_size: number }
  excluded_features: string[]
  caveat: string
  method: string
}

export interface FeatureProfile {
  numeric: Record<
    string,
    { min: number; max: number; q05: number; median: number; q95: number; mean: number }
  >
  categorical: Record<string, { values: string[]; default: string }>
  defaults: Record<string, string | number>
  labels: Record<string, string>
  risk_bands: Record<string, { min: number; max: number; label: string }>
  threshold: number
  customers: number
}

export interface UniverseResponse {
  customers: Customer[]
  counts: Record<RiskBand, number>
  sample_size: number
  model_version: string
  threshold: number
  risk_labels: Record<RiskBand, string>
}

export interface RoiResponse {
  assumptions: {
    customers: number
    monthly_revenue_per_customer: number
    churn_probability: number
    campaign_cost_per_customer: number
    expected_retention_rate: number
    clv_months: number
  }
  at_risk_customers: number
  monthly_revenue_at_risk: number
  revenue_at_risk: number
  intervention_cost: number
  retained_customers: number
  retained_value: number
  net_benefit: number
  roi_ratio: number | null
  break_even_retention_rate: number | null
  break_even_display: string
  payback_months: number | null
  disclaimer: string
}

export interface RoiCohort {
  high_risk_customers: number
  average_probability_high_risk: number
  average_monthly_charges_high_risk: number
  model_weighted_monthly_exposure: number
  high_risk_monthly_revenue: number
  note: string
  suggested_assumptions: {
    customers: number
    monthly_revenue_per_customer: number
    churn_probability: number
    campaign_cost_per_customer: number
    expected_retention_rate: number
    clv_months: number
  }
}

export interface FeedbackRecord {
  id: number
  customerID: string
  observed_churn: boolean
  notes: string | null
  prediction_probability: number
  predicted_label: number
  threshold: number
  model_version: string
  created_at: string
  updated_at: string
  segment_name?: string | null
  tenure?: number
  monthly_charges?: number
  risk_band?: RiskBand
}

export interface FeedbackPerformance {
  n: number
  current_model_test: TestMetrics
  model_version: string
  retraining: { feedback_records: number; note: string }
  note: string
  metrics: {
    accuracy: number
    precision: number
    recall: number
    f1: number
    roc_auc: number | null
    brier: number
  } | null
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number } | null
  class_balance: { churned: number; stayed: number }
  prediction_vs_observed: Array<{
    customerID: string
    prediction_probability: number
    predicted_label: number
    observed_churn: boolean
    correct: boolean
    risk_band: RiskBand
    segment_name: string | null
    updated_at: string
  }>
}

export interface BulkPrediction {
  row: number
  customerID: string | null
  probability: number
  predicted_label: number
  risk_band: RiskBand
  risk_label: string
  segment_id: number | null
  segment_name: string | null
  MonthlyCharges: number | null
  tenure: number | null
  Contract: string | null
}

export interface BulkResponse {
  total_rows: number
  valid_rows: number
  invalid_rows: number
  summary: {
    average_probability: number
    expected_churners: number
    predicted_churners: number
    risk_counts: Record<RiskBand, number>
    average_monthly_charges: number
    expected_monthly_revenue_exposure: number
  } | null
  predictions: BulkPrediction[]
  errors: Array<{
    row: number
    customerID: string | null
    errors: Array<{ field: string; message: string }>
  }>
  threshold?: number
  model_version?: string
  note: string
}

export interface ProjectMeta {
  project: ModelInfo['project']
  dataset: DatasetInfo
  segmentation: SegmentationProfile
  model: {
    name: string
    algorithm: string
    threshold: number
    input_features: string[]
    excluded_sensitive_features: string[]
    limitations: string[]
  }
  attribution: { dataset: string; source: string; note: string }
  governance: {
    excluded_sensitive_features: string[]
    automatic_retraining: boolean
    explanation_caveat: string
    human_review_required: boolean
  }
  feedback_records: number
  docs_url: string
  api_prefix: string
}

export interface EndpointGroup {
  name: string
  endpoints: Array<{ method: string; path: string; purpose: string }>
}

export interface EndpointsResponse {
  api_prefix: string
  groups: EndpointGroup[]
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

function describeError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback
  const detail = (payload as { detail?: unknown }).detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === 'string') return item
        const obj = item as { msg?: string; loc?: string[] }
        return `${obj.loc?.slice(1).join('.') ?? 'input'}: ${obj.msg ?? 'invalid'}`
      })
      .join('; ')
  }
  if (detail && typeof detail === 'object') {
    const obj = detail as { message?: string; missing?: string[] }
    if (obj.message) {
      return obj.missing?.length
        ? `${obj.message}: ${obj.missing.join(', ')}`
        : obj.message
    }
  }
  return fallback
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    signal,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers ?? {}),
    },
  })
  if (!response.ok) {
    let payload: unknown = null
    try {
      payload = await response.json()
    } catch {
      payload = null
    }
    throw new ApiError(
      describeError(payload, `Request failed with status ${response.status}`),
      response.status,
    )
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value))
    }
  })
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const api = {
  getDashboard: () => request<DashboardSummary>('/dashboard/summary'),
  getCustomers: (params: Record<string, string | number | undefined | null> = {}) =>
    request<CustomerList>(`/customers${query(params)}`),
  getCustomer: (customerID: string) =>
    request<CustomerDetail>(`/customers/${encodeURIComponent(customerID)}`),
  getUniverse: (limit = 90) => request<UniverseResponse>(`/universe?limit=${limit}`),
  getSegments: () =>
    request<{
      segments: SegmentRow[]
      risk_distribution: RiskRow[]
      profile: { profiles: SegmentationProfile['profiles']; silhouette: number; note: string }
    }>('/segments'),
  getModelInfo: () => request<ModelInfo>('/model/info'),
  getModelMetrics: () => request<ModelMetrics>('/model/metrics'),
  getModelHealth: () => request<ModelHealth>('/model/health'),
  getExplainability: () => request<Explainability>('/model/explainability'),
  getFeatureProfile: () => request<FeatureProfile>('/model/features'),
  getProject: () => request<ProjectMeta>('/meta/project'),
  getEndpoints: () => request<EndpointsResponse>('/meta/endpoints'),
  getRoiCohort: () => request<RoiCohort>('/roi/cohort'),
  postRoi: (body: Record<string, number>) =>
    request<RoiResponse>('/roi', { method: 'POST', body: JSON.stringify(body) }),
  simulate: (
    body: { customerID?: string; base?: Record<string, string | number>; changes: Record<string, string | number> },
    signal?: AbortSignal,
  ) => request<SimulationResponse>('/simulate', { method: 'POST', body: JSON.stringify(body) }, signal),
  predict: (body: Record<string, string | number>) =>
    request<Prediction>('/predict', { method: 'POST', body: JSON.stringify(body) }),
  getRecommendations: (customerID: string) =>
    request<RecommendationsResponse>(`/customers/${encodeURIComponent(customerID)}/recommendations`),
  getFeedback: (limit = 100) => request<{ items: FeedbackRecord[]; count: number }>(`/feedback?limit=${limit}`),
  getFeedbackPerformance: () => request<FeedbackPerformance>('/feedback/performance'),
  getCustomerFeedback: (customerID: string) =>
    request<{ feedback: FeedbackRecord | null }>(`/feedback/customer/${encodeURIComponent(customerID)}`),
  submitFeedback: (body: { customerID: string; observed_churn: boolean; notes?: string }) =>
    request<{ feedback: FeedbackRecord; message: string }>('/feedback', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteFeedback: (id: number) => request<{ deleted: number }>(`/feedback/${id}`, { method: 'DELETE' }),
  clearFeedback: () => request<{ deleted: number; message: string }>('/feedback', { method: 'DELETE' }),
  bulkUpload: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<BulkResponse>('/predict/bulk', { method: 'POST', body: form })
  },
  exportFeedbackUrl: `${API_BASE}/feedback/export`,
  plotUrl: (name: string) => `${API_BASE}/model/plots/${encodeURIComponent(name)}`,
  docsUrl: '/docs',
}

export const REQUIRED_CSV_COLUMNS = [
  'customerID',
  'Partner',
  'Dependents',
  'tenure',
  'PhoneService',
  'MultipleLines',
  'InternetService',
  'OnlineSecurity',
  'OnlineBackup',
  'DeviceProtection',
  'TechSupport',
  'StreamingTV',
  'StreamingMovies',
  'Contract',
  'PaperlessBilling',
  'PaymentMethod',
  'MonthlyCharges',
  'TotalCharges',
]
