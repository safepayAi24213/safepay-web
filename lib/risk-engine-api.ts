/**
 * Typed client for the Risk Engine admin module.
 *
 * Self-contained: declares its own request helper that reads the same JWT
 * the main api.ts uses, so this module continues to work even if the
 * coordinator hasn't re-exported it yet.
 */

const API_BASE_URL =
  (process.env.NEXT_PUBLIC_API_URL as string | undefined) ?? "http://127.0.0.1:8000";

const TOKEN_KEY = "safepay.admin.token";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export class RiskEngineApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

type RequestOpts = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { method = "GET", body, signal } = opts;
  const token = getToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const url = `${API_BASE_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    throw new RiskEngineApiError(`Network error reaching ${url}`, 0, err);
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    const detail =
      parsed && typeof parsed === "object" && "detail" in parsed
        ? (parsed as { detail: unknown }).detail
        : parsed;
    const message =
      typeof detail === "string" ? detail : `Request failed (${res.status})`;
    throw new RiskEngineApiError(message, res.status, parsed);
  }
  return parsed as T;
}

// ─── Types ───────────────────────────────────────────────────────────────

export type RiskThresholds = {
  low: number;
  medium: number;
  high: number;
  blocked: number;
};

export type RiskConfigDTO = {
  thresholds: RiskThresholds;
  signal_weights: Record<string, number>;
  detectors: string[];
  updated_at: string | null;
  is_default: boolean;
};

export type RiskConfigUpdate = {
  thresholds: RiskThresholds;
  signal_weights: Record<string, number>;
};

export type RiskPerformanceDTO = {
  window_days: number;
  alerts_confirmed_30d: number;
  alerts_reported_30d: number;
  alerts_pending_30d: number;
  alerts_auto_blocked_30d: number;
  alerts_total_30d: number;
  false_positive_rate: number;
  true_positive_rate: number;
};

export type MlStatusDTO = { loaded: boolean };

export type MlFeature = {
  name: string;
  label: string;
  description: string;
  importance: number;
  importance_pct: number;
};

export type MlFeaturesDTO = {
  model_loaded: boolean;
  model_type: string;
  total_features: number;
  blend_rule_weight: number;
  blend_ml_weight: number;
  features: MlFeature[];
};

export type RetrainStatusDTO = {
  total_labeled_alerts: number;
  labels_since_last_retrain: number;
  retrain_threshold: number;
  last_retrain_at: string | null;
  current_version: number;
  ready_to_retrain: boolean;
};

// ─── Endpoints ───────────────────────────────────────────────────────────

export const riskengine = {
  getConfig: () => request<RiskConfigDTO>("/api/v1/admin/risk/config"),
  updateConfig: (payload: RiskConfigUpdate) =>
    request<RiskConfigDTO>("/api/v1/admin/risk/config", {
      method: "PUT",
      body: payload,
    }),
  performance: () =>
    request<RiskPerformanceDTO>("/api/v1/admin/risk/performance"),
  mlStatus: () => request<MlStatusDTO>("/api/v1/risk/ml/status"),
  mlReload: () =>
    request<MlStatusDTO>("/api/v1/risk/ml/reload", { method: "POST" }),
  mlFeatures: () => request<MlFeaturesDTO>("/api/v1/risk/ml/features"),
  mlRetrainStatus: () =>
    request<RetrainStatusDTO>("/api/v1/risk/ml/retrain-status"),
  mlRetrain: () =>
    request<{ status: string }>("/api/v1/risk/ml/retrain", { method: "POST" }),
};
