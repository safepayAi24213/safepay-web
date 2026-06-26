import { getToken, API_BASE_URL } from "@/lib/api";

export type SystemInfo = {
  app_name: string;
  environment: string;
  api_version: string;
  python_version: string;
  server_started_at: string | null;
  db_url_kind: "postgres" | "sqlite" | "other";
  debug: boolean;
  users_by_role: { user: number; analyst: number; admin: number; compliance: number };
  transactions_total: number;
  alerts_total: number;
  alerts_by_status: {
    pending: number;
    confirmed: number;
    reported: number;
    auto_blocked: number;
  };
  billers_active: number;
  rules_total: number;
  rules_active: number;
  bootstrap_admin_email: string;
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

export const system = {
  info: () => req<SystemInfo>("/api/v1/admin/system/info"),
};
