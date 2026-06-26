/**
 * Typed client helpers for the anomaly-detection endpoints
 * (/api/v1/admin/anomalies*).
 *
 * Self-contained: re-declares the small response shapes locally so this file
 * can be consumed before the stitch step re-exports it from @/lib/api.
 */

import { API_BASE_URL, ApiError, getToken, type AdminAlert } from "@/lib/api";

export type AnomalyMode = "" | "rule" | "ml";

export type AnomalyListResponse = {
  items: AdminAlert[];
  total: number;
  by_code: Record<string, number>;
  rule_count: number;
  ml_count: number;
};

export type FalsePositiveResponse = {
  alert_id: string;
  feedback_id: string;
  new_status: string;
  recorded_at: string;
};

type ListParams = {
  status?: string;
  level?: string;
  mode?: AnomalyMode;
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
};

async function jsonRequest<T>(
  path: string,
  init: RequestInit & { signal?: AbortSignal } = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body !== undefined && !("Content-Type" in headers)) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch (err) {
    throw new ApiError(`Network error reaching ${path}`, 0, err);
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
    throw new ApiError(message, res.status, parsed);
  }
  return parsed as T;
}

export const anomalies = {
  list(params: ListParams = {}) {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.level) qs.set("level", params.level);
    if (params.mode) qs.set("mode", params.mode);
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    const q = qs.toString();
    return jsonRequest<AnomalyListResponse>(
      `/api/v1/admin/anomalies${q ? `?${q}` : ""}`,
      { method: "GET", signal: params.signal },
    );
  },

  markFalsePositive(alertId: string, note?: string) {
    return jsonRequest<FalsePositiveResponse>(
      `/api/v1/admin/anomalies/${encodeURIComponent(alertId)}/false-positive`,
      {
        method: "POST",
        body: JSON.stringify({ note: note ?? null }),
      },
    );
  },
};
