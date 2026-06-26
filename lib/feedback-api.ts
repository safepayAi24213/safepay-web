/**
 * Feedback & Learning admin API client.
 *
 * Self-contained: re-implements the minimal request layer + duplicates the
 * DTO types it needs so the stitch step can later consolidate without
 * breaking this module if @/lib/api.ts changes shape.
 */

import { API_BASE_URL, getToken } from "@/lib/api";

class FeedbackApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

async function feedbackRequest<T>(
  path: string,
  init: {
    method?: "GET" | "POST";
    body?: unknown;
  } = {},
): Promise<T> {
  const { method = "GET", body } = init;
  const token = getToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload: string | undefined;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const url = `${API_BASE_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: payload });
  } catch (err) {
    throw new FeedbackApiError(`Network error reaching ${url}`, 0, err);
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
    throw new FeedbackApiError(message, res.status, parsed);
  }
  return parsed as T;
}

// ─── Types ────────────────────────────────────────────────────────────────

export type FeedbackAlertDTO = {
  id: string;
  user_id: string;
  user_email: string | null;
  transaction_id: string | null;
  level: "low" | "medium" | "high" | "blocked";
  score: string;
  confidence: string;
  summary: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
};

export type FeedbackCasesResponse = {
  reported: FeedbackAlertDTO[];
  confirmed: FeedbackAlertDTO[];
  reported_total: number;
  confirmed_total: number;
};

export type ProgressPoint = {
  date: string;
  reported_count: number;
  confirmed_count: number;
};

export type ProgressResponse = {
  series: ProgressPoint[];
  reported_total: number;
  confirmed_total: number;
};

export type ModelVersion = {
  version: string;
  is_current: boolean;
  loaded: boolean;
  trained_at: string | null;
  note: string;
};

export type VersionsResponse = {
  current_version: string;
  ml_loaded: boolean;
  versions: ModelVersion[];
  trigger_count: number;
  last_triggered_at: string | null;
};

export type RetrainResponse = {
  triggered: boolean;
  version: string;
  triggered_at: string;
  trigger_count: number;
  note: string;
};

// ─── Client ───────────────────────────────────────────────────────────────

export const feedback = {
  cases: () => feedbackRequest<FeedbackCasesResponse>("/api/v1/admin/feedback/cases"),
  progress: () =>
    feedbackRequest<ProgressResponse>("/api/v1/admin/feedback/progress"),
  versions: () =>
    feedbackRequest<VersionsResponse>("/api/v1/admin/feedback/versions"),
  retrain: () =>
    feedbackRequest<RetrainResponse>("/api/v1/admin/feedback/retrain", {
      method: "POST",
    }),
  markFraud: (alertId: string) =>
    feedbackRequest<FeedbackAlertDTO>("/api/v1/admin/feedback/mark-fraud", {
      method: "POST",
      body: { alert_id: alertId },
    }),
};

export { FeedbackApiError };
