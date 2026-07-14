/**
 * Typed HTTP client for the SafePayAI admin/analyst (web) endpoints.
 * Reads token from localStorage (set after login).
 */

export const API_BASE_URL =
  (process.env.NEXT_PUBLIC_API_URL as string | undefined) ?? "http://127.0.0.1:8000";

const TOKEN_KEY = "safepay.admin.token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

type RequestOpts = {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  body?: unknown;
  form?: Record<string, string>;
  token?: string | null;
  signal?: AbortSignal;
};

async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { method = "GET", body, form, signal } = opts;
  const token = opts.token ?? getToken();

  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload: BodyInit | undefined;
  if (form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    payload = new URLSearchParams(form).toString();
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const url = `${API_BASE_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: payload, signal });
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

// ─── Types ───────────────────────────────────────────────────────────────

export type UserRole = "user" | "analyst" | "admin" | "compliance" | string;

export type UserDTO = {
  id: string;
  email: string | null;
  full_name: string;
  phone: string | null;
  role: UserRole;
  registration_status?: string;
  rejection_reason?: string | null;
  id_document_url?: string | null;
  id_document_back_url?: string | null;
  id_type?: string | null;
  national_id?: string | null;
  id_verified_at?: string | null;
  is_active: boolean;
  is_verified: boolean;
  is_super_admin: boolean;
  mfa_enrolled?: boolean;
  avatar_url?: string | null;
  created_at: string;
};

export type TokenDTO = {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: UserDTO;
  mfa_required: boolean;
  mfa_enrolled: boolean;
  mfa_verified: boolean;
};

export type TotpSetupDTO = {
  enrolled: boolean;
  secret: string;
  otpauth_uri: string;
  qr_svg: string;
  account: string;
  issuer: string;
};

export type NotificationPrefsDTO = {
  push_enabled: boolean;
  sms_enabled: boolean;
  email_enabled: boolean;
  txn_alerts: boolean;
  fraud_alerts: boolean;
  marketing: boolean;
};

export type TotpVerifyDTO = {
  verified: boolean;
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  mfa_enrolled: boolean;
};

export type OverviewKPIs = {
  users_total: number;
  users_new_24h: number;
  transactions_today: number;
  transactions_total: number;
  volume_today: string;
  alerts_pending: number;
  alerts_total: number;
  blocked_today: number;
};

export type TrendPoint = {
  date: string;
  transactions: number;
  alerts: number;
  volume: string;
};

export type OverviewResponse = {
  kpis: OverviewKPIs;
  trend_14d: TrendPoint[];
};

export type AdminUser = UserDTO;

export type StatementTxn = {
  id: string;
  reference: string;
  created_at: string;
  kind: string;
  recipient_name: string;
  recipient_phone: string;
  source: string;
  amount: string;
  fee: string;
  total: string;
  status: string;
  direction: "in" | "out";
  counterparty: string;
};

export type UserStatement = {
  subscriber: {
    id: string;
    full_name: string;
    phone: string | null;
    registration_status: string;
    is_verified: boolean;
    national_id: string | null;
    member_since: string;
  };
  start: string;
  end: string;
  transactions: StatementTxn[];
  summary: { count: number; total_in: string; total_out: string; total_fees: string; net: string };
};

export type RoleDTO = {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
};

export type AdminTransaction = {
  id: string;
  reference: string;
  sender_id: string;
  sender_name: string | null;
  kind: string;
  recipient_name: string;
  recipient_phone: string;
  source: string;
  amount: string;
  fee: string;
  total: string;
  status: string;
  risk_score: string | null;
  risk_level: string | null;
  created_at: string;
};

export type AdminAlert = {
  id: string;
  user_id: string;
  user_email: string | null;
  user_name: string | null;
  user_phone: string | null;
  transaction_id: string | null;
  level: "low" | "medium" | "high" | "blocked";
  score: string;
  confidence: string;
  summary: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
};

export type AlertSignal = { code: string; label: string; weight: number };

export type AdminAlertDetail = AdminAlert & { signals: AlertSignal[] };

export type CaseSubscriber = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  total_transactions: number;
  total_alerts: number;
  prior_fraud_reports: number;
};

export type AlertCaseFile = {
  alert: AdminAlertDetail;
  subscriber: CaseSubscriber;
  transaction: AdminTransaction | null;
  recent_transactions: AdminTransaction[];
  prior_alerts: AdminAlert[];
};

export type AlertDecisionAction = "confirm_fraud" | "release" | "escalate";

export type AlertDecisionResponse = {
  alert: AdminAlertDetail;
  case_id: string | null;
  message: string;
};

export type RiskAttribution = { code: string; label: string; weight: number };

export type RiskExplanation = {
  transaction: AdminTransaction;
  level: "low" | "medium" | "high" | "blocked";
  score: number;
  confidence: number;
  summary: string;
  rule_score: number | null;
  ml_probability: number | null;
  signals: RiskAttribution[];
};

export type MetricSet = { precision: number; recall: number; f1: number; accuracy: number };
export type ConfusionMatrix = {
  true_positive: number;
  false_positive: number;
  false_negative: number;
  true_negative: number;
};
export type CalibrationBin = { band: string; predicted: number; observed: number; count: number };
export type DriftSignal = { code: string; label: string; recent: number; prior: number; delta_pct: number };
export type ChallengerComparison = {
  name: string;
  description: string;
  metrics: MetricSet;
  alerts: number;
};
export type PromotionGate = { label: string; value: number; threshold: number; passed: boolean };

export type ModelPerformance = {
  window_days: number;
  engine_version: string;
  decided_outcomes: number;
  confusion: ConfusionMatrix;
  champion: MetricSet;
  challenger: ChallengerComparison;
  calibration: CalibrationBin[];
  latency_ms: Record<string, number>;
  drift: DriftSignal[];
  promotion_gates: PromotionGate[];
  promotion_ready: boolean;
};

export type SearchResultItem = {
  kind: "user" | "transaction" | "alert";
  id: string;
  label: string;
  detail: string | null;
  href: string;
};

export type SearchResponse = {
  query: string;
  results: SearchResultItem[];
  counts: { user: number; transaction: number; alert: number };
};

export type AdminLoginEvent = {
  id: string;
  user_id: string | null;
  user_email: string | null;
  email_attempted: string | null;
  status: "success" | "failure" | "blocked";
  device_name: string | null;
  platform: string | null;
  ip_address: string | null;
  location: string | null;
  reason: string | null;
  created_at: string;
};

// ─── Auth ────────────────────────────────────────────────────────────────

export const auth = {
  login(username: string, password: string) {
    return request<TokenDTO>("/api/v1/auth/login", {
      method: "POST",
      form: { username, password },
    });
  },
  me() {
    return request<UserDTO>("/api/v1/auth/me");
  },
  totpSetup() {
    return request<TotpSetupDTO>("/api/v1/auth/totp/setup", { method: "POST" });
  },
  totpVerify(code: string) {
    return request<TotpVerifyDTO>("/api/v1/auth/totp/verify", {
      method: "POST",
      body: { code },
    });
  },
  totpReset() {
    return request<TotpSetupDTO>("/api/v1/auth/totp/reset", { method: "POST" });
  },
  totpDisable() {
    return request<{ changed: boolean }>("/api/v1/auth/totp/disable", { method: "POST" });
  },
  changePassword(current_password: string, new_password: string) {
    return request<{ changed: boolean }>("/api/v1/auth/change-password", {
      method: "POST",
      body: { current_password, new_password },
    });
  },
  updateMe(fullName: string, phone: string | null) {
    return request<UserDTO>("/api/v1/users/me", {
      method: "PATCH",
      body: { full_name: fullName, phone },
    });
  },
  getNotifications() {
    return request<NotificationPrefsDTO>("/api/v1/users/me/notifications");
  },
  updateNotifications(payload: Partial<NotificationPrefsDTO>) {
    return request<NotificationPrefsDTO>("/api/v1/users/me/notifications", {
      method: "PUT",
      body: payload,
    });
  },
  uploadAvatar(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${API_BASE_URL}/api/v1/users/me/avatar`, {
      method: "POST",
      headers,
      body: formData,
    }).then(async (res) => {
      if (!res.ok) {
        const txt = await res.text();
        let msg = `Upload failed (${res.status})`;
        try {
          const parsed = JSON.parse(txt);
          if (parsed && typeof parsed === "object" && "detail" in parsed) {
            msg = parsed.detail;
          }
        } catch {}
        throw new Error(msg);
      }
      return res.json() as Promise<UserDTO>;
    });
  },
  deleteAvatar() {
    return request<UserDTO>("/api/v1/users/me/avatar", {
      method: "DELETE",
    });
  },
  // ── Self-service security panel data ────────────────────────────────
  sessions() {
    return request<{ items: AuthSession[] }>("/api/v1/auth/sessions");
  },
  revokeSession(sessionId: string) {
    return request<AuthSession>(`/api/v1/auth/sessions/${sessionId}`, {
      method: "DELETE",
    });
  },
  loginHistory(limit = 50) {
    return request<{ items: AuthLoginEvent[] }>(
      `/api/v1/auth/login-history?limit=${limit}`,
    );
  },
  devices() {
    return request<{ items: TrustedDevice[] }>("/api/v1/auth/devices");
  },
  revokeDevice(devicePk: string) {
    return request<TrustedDevice>(`/api/v1/auth/devices/${devicePk}`, {
      method: "DELETE",
    });
  },
};

// Companion DTOs for the auth security panel ───────────────────────────
export type AuthSession = {
  id: string;
  device_name: string | null;
  platform: string | null;
  location: string | null;
  ip_address: string | null;
  is_current: boolean;
  created_at: string;
  last_seen_at: string;
  revoked_at: string | null;
};

export type AuthLoginEvent = {
  id: string;
  status: "success" | "failure" | "blocked";
  device_name: string | null;
  platform: string | null;
  location: string | null;
  ip_address: string | null;
  reason: string | null;
  created_at: string;
};

export type TrustedDevice = {
  id: string;
  device_id: string;
  device_name: string;
  platform: string | null;
  model: string | null;
  is_current: boolean;
  last_used_at: string;
  created_at: string;
  revoked_at: string | null;
};

// ─── Risk (score-preview workbench) ──────────────────────────────────────

export type Signal = { code: string; label: string; weight: number };
export type RiskLevel = "low" | "medium" | "high" | "blocked";

export type RiskScoreDTO = {
  level: RiskLevel;
  score: string;
  confidence: string;
  signals: Signal[];
  summary: string;
  ml_probability: string | null;
  rule_score: string | null;
};

export type MoneySource = "MTN MoMo" | "Airtel Money";
export type TxnKind = "send" | "bill";

export type ScorePreviewInput = {
  kind: TxnKind;
  recipient_name: string;
  recipient_phone: string;
  destination_label?: string;
  source: MoneySource;
  amount: number;
  note?: string;
};

export const risk = {
  scorePreview: (input: ScorePreviewInput) =>
    request<RiskScoreDTO>("/api/v1/risk/score-preview", {
      method: "POST",
      body: input,
    }),
};

// ─── Admin ───────────────────────────────────────────────────────────────

type Listed<T> = { items: T[]; total: number };

export type GeoPoint = {
  latitude: number;
  longitude: number;
  count: number;
  fraud_count: number;
  total_amount: number;
};
export type GeoResponse = { points: GeoPoint[]; total: number };

export type PeriodSummary = {
  start: string;
  end: string;
  transactions: number;
  volume: string;
  alerts: number;
  high_risk: number;
  new_users: number;
  flagged_rate: number;
  risk_dist: Record<string, number>;
  alerts_by_level: Record<string, number>;
  source_mix: { source: string; volume: string }[];
};

export type PeriodSeries = {
  bucket: "hour" | "day";
  points: { bucket: string; transactions: number; alerts: number; volume: string }[];
};

export const admin = {
  overview: () => request<OverviewResponse>("/api/v1/admin/overview"),

  geo: (startISO?: string, endISO?: string) => {
    const qs = new URLSearchParams();
    if (startISO) qs.set("start", startISO);
    if (endISO) qs.set("end", endISO);
    const q = qs.toString();
    return request<GeoResponse>(`/api/v1/admin/analytics/geo${q ? `?${q}` : ""}`);
  },

  periodSummary: (startISO: string, endISO: string) =>
    request<PeriodSummary>(
      `/api/v1/admin/analytics/period-summary?start=${encodeURIComponent(startISO)}&end=${encodeURIComponent(endISO)}`,
    ),

  periodSeries: (startISO: string, endISO: string, bucket: "hour" | "day") =>
    request<PeriodSeries>(
      `/api/v1/admin/analytics/period-series?start=${encodeURIComponent(startISO)}&end=${encodeURIComponent(endISO)}&bucket=${bucket}`,
    ),

  users: (params: { q?: string; role?: UserRole; registration_status?: string; is_active?: boolean; is_verified?: boolean; sort?: string; order?: string; limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.role) qs.set("role", params.role);
    if (params.registration_status) qs.set("registration_status", params.registration_status);
    if (params.is_active !== undefined) qs.set("is_active", String(params.is_active));
    if (params.is_verified !== undefined) qs.set("is_verified", String(params.is_verified));
    if (params.sort) qs.set("sort", params.sort);
    if (params.order) qs.set("order", params.order);
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.offset) qs.set("offset", String(params.offset));
    const q = qs.toString();
    return request<Listed<AdminUser>>(`/api/v1/admin/users${q ? `?${q}` : ""}`);
  },

  user: (id: string) => request<AdminUser>(`/api/v1/admin/users/${id}`),

  userStatement: (id: string, startISO: string, endISO: string) =>
    request<UserStatement>(
      `/api/v1/admin/users/${id}/statement?start=${encodeURIComponent(startISO)}&end=${encodeURIComponent(endISO)}`,
    ),

  createUser: (input: {
    email: string;
    full_name: string;
    phone?: string;
    national_id?: string;
    password: string;
    role: UserRole;
  }) =>
    request<AdminUser>("/api/v1/admin/users", {
      method: "POST",
      body: input,
    }),

  transactions: (
    params: {
      risk_level?: string;
      status?: string;
      kind?: string;
      q?: string;
      date_from?: string;
      date_to?: string;
      limit?: number;
      offset?: number;
    } = {},
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const q = qs.toString();
    return request<Listed<AdminTransaction>>(
      `/api/v1/admin/transactions${q ? `?${q}` : ""}`,
    );
  },

  alerts: (
    params: {
      status?: string;
      level?: string;
      mine?: boolean;
      start?: string;
      end?: string;
      limit?: number;
      offset?: number;
    } = {},
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== false) qs.set(k, String(v));
    });
    const q = qs.toString();
    return request<Listed<AdminAlert>>(`/api/v1/admin/alerts${q ? `?${q}` : ""}`);
  },

  alertDetail: (id: string) => request<AlertCaseFile>(`/api/v1/admin/alerts/${id}`),

  alertDecision: (id: string, action: AlertDecisionAction, note?: string) =>
    request<AlertDecisionResponse>(`/api/v1/admin/alerts/${id}/decision`, {
      method: "POST",
      body: { action, note },
    }),

  riskExplain: (txnId: string) =>
    request<RiskExplanation>(`/api/v1/admin/risk/explain/${txnId}`),

  modelPerformance: (windowDays = 30) =>
    request<ModelPerformance>(`/api/v1/admin/risk/model-performance?window_days=${windowDays}`),

  changeUserRole: (userId: string, newRole: UserRole) =>
    request<AdminUser>(
      `/api/v1/admin/users/${userId}/role?new_role=${encodeURIComponent(newRole)}`,
      { method: "POST" },
    ),

  setUserActive: (userId: string, isActive: boolean) =>
    request<AdminUser>(
      `/api/v1/admin/users/${userId}/activate?is_active=${isActive ? "true" : "false"}`,
      { method: "POST" },
    ),

  loginEvents: (params: { status?: string; limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const q = qs.toString();
    return request<Listed<AdminLoginEvent>>(
      `/api/v1/admin/login-events${q ? `?${q}` : ""}`,
    );
  },

  search: (q: string, limitPerKind = 5, signal?: AbortSignal) => {
    const qs = new URLSearchParams({ q, limit_per_kind: String(limitPerKind) });
    return request<SearchResponse>(`/api/v1/admin/search?${qs.toString()}`, { signal });
  },

  approveUser: (userId: string) =>
    request<AdminUser>(`/api/v1/admin/users/${userId}/approve`, { method: "POST" }),

  rejectUser: (userId: string, rejectionReason: string) =>
    request<AdminUser>(`/api/v1/admin/users/${userId}/reject`, {
      method: "POST",
      body: { rejection_reason: rejectionReason },
    }),

  listRoles: () => request<RoleDTO[]>("/api/v1/admin/roles"),

  createRole: (payload: { name: string; description?: string; permissions: string[] }) =>
    request<RoleDTO>("/api/v1/admin/roles", {
      method: "POST",
      body: payload,
    }),

  updateRole: (roleId: string, payload: { name: string; description?: string; permissions: string[] }) =>
    request<RoleDTO>(`/api/v1/admin/roles/${roleId}`, {
      method: "PUT",
      body: payload,
    }),

  deleteRole: (roleId: string) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/roles/${roleId}`, {
      method: "DELETE",
    }),

  listPermissions: () => request<string[]>("/api/v1/admin/permissions"),
};

// ─── Module re-exports ──────────────────────────────────────────────────

export { cases } from "@/lib/cases-api";
export type {
  CaseDTO,
  CaseListResponse,
  CaseStatus,
  CasePriority,
  CaseCreate,
  CaseUpdate,
} from "@/lib/cases-api";
export { system } from "@/lib/system-api";
export type { SystemInfo } from "@/lib/system-api";
export { audit } from "@/lib/audit-api";
export type {
  AuditAction,
  AuditLogDTO,
  AuditLogListResponse,
  AuditQuery,
} from "@/lib/audit-api";
export { profiles } from "@/lib/profiles-api";
export { anomalies } from "@/lib/anomalies-api";
export { riskengine } from "@/lib/risk-engine-api";
export { operations } from "@/lib/operations-api";
export type { OperationsHealth, ThroughputPoint, PingResult } from "@/lib/operations-api";
export { feedback } from "@/lib/feedback-api";
export { rules } from "@/lib/rules-api";
export { security } from "@/lib/security-api";

// ─── Helpers ────────────────────────────────────────────────────────────

const RWF_FMT = new Intl.NumberFormat("en-US");
export function formatRWF(value: string | number, opts: { hideSign?: boolean } = {}) {
  const n = typeof value === "string" ? parseFloat(value) : value;
  if (!Number.isFinite(n)) return "0";
  return RWF_FMT.format(Math.round(opts.hideSign ? Math.abs(n) : n));
}

export function formatRelative(iso: string): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString();
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString();
}
