/**
 * Typed client for the Security & Access admin endpoints.
 *
 * Self-contained: duplicates the minimal fetch + token bits so this module
 * can stand alone before the stitch step folds the `security` export into
 * the main api client.
 */

const API_BASE_URL =
  (process.env.NEXT_PUBLIC_API_URL as string | undefined) ?? "http://localhost:8000";

const TOKEN_KEY = "safepay.admin.token";

function readToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export type SessionsSummary = {
  active_sessions: number;
  revoked_sessions: number;
  total_devices: number;
};

export type AuditCategory = "login" | "login_failed" | "blocked";

export type AuditEntry = {
  id: string;
  when: string; // ISO datetime
  category: AuditCategory;
  subject: string;
  detail: string;
};

export type AuditList = {
  items: AuditEntry[];
  total: number;
};

async function authedJson<T>(path: string): Promise<T> {
  const token = readToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Request to ${path} failed (${res.status}): ${text.slice(0, 200)}`,
    );
  }
  return (await res.json()) as T;
}

export const security = {
  sessionsSummary: () =>
    authedJson<SessionsSummary>("/api/v1/admin/security/sessions/summary"),

  audit: (params: { limit?: number; category?: AuditCategory } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.category) qs.set("category", params.category);
    const q = qs.toString();
    return authedJson<AuditList>(`/api/v1/admin/security/audit${q ? `?${q}` : ""}`);
  },
};
