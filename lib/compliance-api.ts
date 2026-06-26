/**
 * Compliance & reporting client — CSV exports and the operational report.
 *
 * CSV endpoints return a file (not JSON), so we fetch with the auth header and
 * trigger a browser download from the blob.
 */

import { API_BASE_URL, ApiError, getToken } from "./api";

export type ReportRange = {
  days?: number;
  from?: string;
  to?: string;
  status?: string;
  risk_level?: string;
  q?: string;
};

function rangeQuery(r: ReportRange): string {
  const qs = new URLSearchParams();
  if (r.from) qs.set("date_from", r.from);
  if (r.to) qs.set("date_to", r.to);
  if (!r.from && !r.to && r.days) qs.set("days", String(r.days));
  if (r.status) qs.set("status", r.status);
  if (r.risk_level) qs.set("risk_level", r.risk_level);
  if (r.q) qs.set("q", r.q);
  const s = qs.toString();
  return s ? `?${s}` : "";
}

async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const text = await res.text();
    throw new ApiError(`Export failed (${res.status})`, res.status, text);
  }
  // Prefer the server-provided filename from Content-Disposition.
  const cd = res.headers.get("content-disposition") || "";
  const match = cd.match(/filename="?([^"]+)"?/);
  const filename = match?.[1] || fallbackName;

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export type ReportSummary = {
  period_days: number;
  period_from: string;
  period_to: string;
  generated_at: string;
  transactions_total: number;
  transactions_completed: number;
  transactions_blocked: number;
  transactions_pending: number;
  amount_total: string;
  active_accounts: number;
  alerts_total: number;
  alerts_pending: number;
  alerts_confirmed: number;
  alerts_reported: number;
  alerts_auto_blocked: number;
  fraud_rate_pct: number;
  ml_loaded: boolean;
};

export const compliance = {
  exportAuditLogs: () =>
    downloadFile("/api/v1/admin/compliance/audit-logs.csv", "safepay_audit_logs.csv"),
  exportDecisions: () =>
    downloadFile("/api/v1/admin/compliance/decisions.csv", "safepay_decisions.csv"),
  /** Download the operational report as a PDF (preset days or custom range). */
  downloadReportPdf: (range: ReportRange = {}) =>
    downloadFile(`/api/v1/admin/reports/summary.pdf${rangeQuery(range)}`, "safepay_report.pdf"),
  async reportSummary(range: ReportRange = {}): Promise<ReportSummary> {
    const token = getToken();
    const res = await fetch(
      `${API_BASE_URL}/api/v1/admin/reports/summary${rangeQuery(range)}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    if (!res.ok) throw new ApiError(`Report failed (${res.status})`, res.status, await res.text());
    return res.json();
  },
};
