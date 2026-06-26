import { getToken, API_BASE_URL } from "@/lib/api";

export type AuditAction =
  | "user.role_changed"
  | "user.activated"
  | "user.deactivated"
  | "auth.password_changed"
  | "auth.totp_reset"
  | "auth.session_revoked"
  | "alert.status_changed"
  | "alert.assigned"
  | "case.opened"
  | "case.updated"
  | "case.closed"
  | "rule.created"
  | "rule.updated"
  | "rule.deleted"
  | "rule.activated"
  | "rule.deactivated"
  | "scoring.threshold_changed"
  | "scoring.model_promoted"
  | "subscriber.viewed"
  | "compliance.data_exported"
  | "compliance.report_generated";

export type AuditLogDTO = {
  id: string;
  actor_user_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: AuditAction;
  entity_type: string | null;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  extra: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

export type AuditLogListResponse = {
  items: AuditLogDTO[];
  total: number;
};

export type AuditQuery = {
  action?: AuditAction;
  entity_type?: string;
  entity_id?: string;
  actor_email?: string;
  since?: string;
  q?: string;
  limit?: number;
  offset?: number;
};

async function req<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE_URL}${path}`, { headers });
  const text = await res.text();
  const parsed = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const detail =
      parsed && typeof parsed === "object" && "detail" in parsed
        ? (parsed as { detail: unknown }).detail
        : parsed;
    throw new Error(typeof detail === "string" ? detail : `Request failed (${res.status})`);
  }
  return parsed as T;
}

export const audit = {
  list(params: AuditQuery = {}): Promise<AuditLogListResponse> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const q = qs.toString();
    return req<AuditLogListResponse>(`/api/v1/admin/audit-logs${q ? `?${q}` : ""}`);
  },
};
