/**
 * Client for the detection-rules admin endpoints.
 * Self-contained: duplicates the request/auth logic from @/lib/api so the
 * stitch step can re-export `rules` from the main api module without
 * needing to import this file's internals.
 */

import { API_BASE_URL, getToken, ApiError } from "@/lib/api";

export type RuleAction = "allow" | "flag" | "block";
export type RuleCategory = "amount" | "velocity" | "location" | "time" | "other";

export type DetectionRuleDTO = {
  id: string;
  name: string;
  category: string;
  expression: string;
  action: string;
  priority: number;
  is_active: boolean;
  created_by: string | null;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
  match_count: number;
  decided_count: number;
  false_positive_rate: number;
};

export type RuleListResponse = {
  items: DetectionRuleDTO[];
  total: number;
};

export type RuleCreatePayload = {
  name: string;
  category: RuleCategory;
  expression: string;
  action: RuleAction;
  priority: number;
  is_active: boolean;
};

export type RuleUpdatePayload = Partial<RuleCreatePayload>;

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function rulesRequest<T>(
  path: string,
  method: Method = "GET",
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const url = `${API_BASE_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    throw new ApiError(`Network error reaching ${url}`, 0, err);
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

export const rules = {
  list: () => rulesRequest<RuleListResponse>("/api/v1/admin/rules"),
  create: (payload: RuleCreatePayload) =>
    rulesRequest<DetectionRuleDTO>("/api/v1/admin/rules", "POST", payload),
  update: (id: string, payload: RuleUpdatePayload) =>
    rulesRequest<DetectionRuleDTO>(`/api/v1/admin/rules/${id}`, "PATCH", payload),
  remove: (id: string) =>
    rulesRequest<null>(`/api/v1/admin/rules/${id}`, "DELETE"),
};
