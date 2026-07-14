import { getToken, API_BASE_URL } from "@/lib/api";

export type CaseStatus = "open" | "under_review" | "escalated" | "closed";
export type CasePriority = "low" | "medium" | "high" | "critical";

export type CaseDTO = {
  id: string;
  subject_user_id: string;
  subject_user_email: string | null;
  subject_user_name: string | null;
  title: string;
  summary: string | null;
  status: CaseStatus;
  priority: CasePriority;
  opened_by_id: string | null;
  opened_by_email: string | null;
  assigned_to_id: string | null;
  assigned_to_email: string | null;
  related_alert_id: string | null;
  related_transaction_id: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
};

export type CaseListResponse = {
  items: CaseDTO[];
  total: number;
  by_status: Record<CaseStatus, number>;
};

export type CaseCreate = {
  subject_user_id: string;
  title: string;
  summary?: string;
  priority?: CasePriority;
  assigned_to_id?: string;
  related_alert_id?: string;
  related_transaction_id?: string;
};

export type CaseUpdate = Partial<{
  title: string;
  summary: string;
  status: CaseStatus;
  priority: CasePriority;
  assigned_to_id: string | null;
}>;

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.headers as Record<string, string>),
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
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

export const cases = {
  list: (params: {
    status?: CaseStatus;
    priority?: CasePriority;
    assigned_to_me?: boolean;
    assignee?: string;
    date_basis?: "opened" | "updated" | "closed";
    start?: string;
    end?: string;
    sort?: "newest" | "oldest" | "priority" | "updated";
    q?: string;
    limit?: number;
    offset?: number;
  } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== false) qs.set(k, String(v));
    });
    const q = qs.toString();
    return req<CaseListResponse>(`/api/v1/admin/cases${q ? `?${q}` : ""}`);
  },

  get: (id: string) => req<CaseDTO>(`/api/v1/admin/cases/${id}`),

  create: (input: CaseCreate) =>
    req<CaseDTO>("/api/v1/admin/cases", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  update: (id: string, patch: CaseUpdate) =>
    req<CaseDTO>(`/api/v1/admin/cases/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
};
