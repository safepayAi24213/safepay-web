"use client";

import { useEffect, useMemo, useState } from "react";

import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { compliance, type ReportRange, type ReportSummary } from "@/lib/compliance-api";
import { formatRWF } from "@/lib/api";

const PRESETS = [7, 30, 90];

export default function ReportsPage() {
  const [days, setDays] = useState(30);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");
  const [riskLevel, setRiskLevel] = useState("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<"" | "pdf" | "audit" | "decisions">("");

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  const usingCustom = !!(from || to);
  const isCustomComplete = !!(from && to);
  const isCustomValid = isCustomComplete && from <= to;
  const isRangeInvalid = usingCustom && (!isCustomComplete || !isCustomValid);

  // A custom from/to range wins; otherwise the preset day count.
  const range: ReportRange = useMemo(() => {
    const baseRange = usingCustom
      ? { from: from || undefined, to: to || undefined }
      : { days };
    return {
      ...baseRange,
      status: status || undefined,
      risk_level: riskLevel || undefined,
      q: debouncedQ || undefined,
    };
  }, [from, to, days, usingCustom, status, riskLevel, debouncedQ]);

  useEffect(() => {
    let active = true;

    if (usingCustom && !isCustomComplete) {
      setTimeout(() => {
        if (active) {
          setReport(null);
          setLoading(false);
          setError(null);
        }
      }, 0);
      return () => { active = false; };
    }
    if (usingCustom && !isCustomValid) {
      setTimeout(() => {
        if (active) {
          setReport(null);
          setLoading(false);
          setError("Start date must be before or equal to the end date.");
        }
      }, 0);
      return () => { active = false; };
    }

    // Set loading asynchronously to avoid synchronous setState in effect warning
    const timer = setTimeout(() => {
      if (active) {
        setLoading(true);
        setError(null);
      }
    }, 0);

    compliance.reportSummary(range)
      .then((data) => {
        if (active) {
          setReport(data);
          setError(null);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Failed to load the report.");
          setReport(null);
        }
      })
      .finally(() => {
        if (active) {
          clearTimeout(timer);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [range, usingCustom, isCustomComplete, isCustomValid]);

  async function generatePdf() {
    if (isRangeInvalid) return;
    setDownloading("pdf");
    setError(null);
    try {
      await compliance.downloadReportPdf(range);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate the PDF.");
    } finally {
      setDownloading("");
    }
  }

  const canGeneratePdf = !loading && !isRangeInvalid && downloading === "";

  return (
    <div>
      <PageHeader
        title="Reports"
        subtitle="Generate an operational & compliance report for any period — as a PDF."
        action={
          <button
            onClick={generatePdf}
            disabled={!canGeneratePdf}
            className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-[#0B1220] transition hover:bg-primary-deep disabled:opacity-50"
          >
            {downloading === "pdf" ? "Generating…" : "Generate PDF"}
          </button>
        }
      />

      {/* Period and Filter controls */}
      <MotionCard index={0} className="overflow-hidden mb-5">
        <div className="p-5 pb-4 flex flex-wrap items-end gap-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
              Quick range
            </div>
            <div className="flex gap-1.5">
              {PRESETS.map((d) => {
                const active = !usingCustom && days === d;
                return (
                  <button
                    key={d}
                    onClick={() => { setFrom(""); setTo(""); setDays(d); }}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-bg-elevated text-text-secondary hover:text-text"
                    }`}
                  >
                    {d}d
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-9 w-px bg-border" />

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
              From
            </div>
            <input
              type="date"
              value={from}
              max={to || todayStr}
              onChange={(e) => setFrom(e.target.value)}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text"
            />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
              To
            </div>
            <input
              type="date"
              value={to}
              min={from || undefined}
              max={todayStr}
              onChange={(e) => setTo(e.target.value)}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text"
            />
          </div>

          {usingCustom && (
            <button
              onClick={() => { setFrom(""); setTo(""); }}
              className="h-10 self-end rounded-lg border border-border px-3 text-sm font-semibold text-text-secondary hover:text-text"
            >
              Clear dates
            </button>
          )}
        </div>

        <div className="border-t border-border/60" />

        <div className="p-5 pt-4 flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[260px]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
              Search transaction
            </div>
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search sender, recipient, reference…"
              className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
              Status
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition min-w-[140px]"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
              <option value="blocked">Blocked</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
              Risk Level
            </div>
            <select
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value)}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition min-w-[140px]"
            >
              <option value="">All Risks</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="blocked">Blocked</option>
            </select>
          </div>

          {(status || riskLevel || q) && (
            <button
              onClick={() => { setStatus(""); setRiskLevel(""); setQ(""); }}
              className="h-10 rounded-lg border border-border px-3 text-sm font-semibold text-text-secondary hover:text-text hover:bg-surface transition-colors"
            >
              Reset filters
            </button>
          )}
        </div>
      </MotionCard>

      {error && (
        <div className="mb-5 rounded-lg border border-danger/40 bg-danger-soft px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      <MotionCard index={1} className="overflow-hidden mb-5">
        <div className="px-5 pt-5 pb-3 border-b border-border">
          <h3 className="text-base font-bold text-text">Summary</h3>
          <p className="text-xs text-text-muted mt-0.5">
            {report
              ? `${report.period_from} → ${report.period_to} (${report.period_days} days) · ML model ${report.ml_loaded ? "active" : "not loaded"}`
              : loading
              ? "Loading report summary…"
              : usingCustom && !isCustomComplete
              ? "Awaiting date selection…"
              : usingCustom && !isCustomValid
              ? "Invalid period"
              : "No report loaded."}
          </p>
        </div>
        {loading ? (
          <div className="p-5">
            <Skeleton className="h-24 w-full rounded" />
          </div>
        ) : usingCustom && !isCustomComplete ? (
          <EmptyState
            title="Incomplete date range"
            description="Please specify both start (From) and end (To) dates to load the summary report."
          />
        ) : usingCustom && !isCustomValid ? (
          <EmptyState
            title="Invalid date range"
            description="The start date (From) cannot be after the end date (To)."
          />
        ) : !report ? (
          <EmptyState
            title="No data available"
            description="Select a range or days preset to load the summary report."
          />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-border">
            <Stat label="Transactions" value={report.transactions_total.toLocaleString()} />
            <Stat label="Total amount" value={`RWF ${formatRWF(Number(report.amount_total))}`} />
            <Stat label="Active accounts" value={report.active_accounts.toLocaleString()} />
            <Stat label="Fraud rate" value={`${report.fraud_rate_pct}%`} tone="warning" />
            <Stat label="Completed" value={report.transactions_completed.toLocaleString()} tone="success" />
            <Stat label="Blocked" value={report.transactions_blocked.toLocaleString()} tone="danger" />
            <Stat label="Alerts (reported)" value={report.alerts_reported.toLocaleString()} tone="danger" />
            <Stat label="Alerts (confirmed safe)" value={report.alerts_confirmed.toLocaleString()} tone="success" />
          </div>
        )}
      </MotionCard>

      {/* Exports */}
      <MotionCard index={2} className="overflow-hidden">
        <div className="px-5 pt-5 pb-3 border-b border-border">
          <h3 className="text-base font-bold text-text">Downloads</h3>
          <p className="text-xs text-text-muted mt-0.5">
            The report downloads as PDF. It is audit-logged.
          </p>
        </div>
        <div className="p-5 flex flex-col sm:flex-row gap-3">
          <ExportBtn
            label="Download Operational Report (PDF)"
            busy={downloading === "pdf"}
            onClick={generatePdf}
            primary
            disabled={isRangeInvalid}
          />
        </div>
      </MotionCard>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "primary",
}: {
  label: string;
  value: string;
  tone?: "primary" | "success" | "warning" | "danger";
}) {
  const color = { primary: "text-text", success: "text-success", warning: "text-warning", danger: "text-danger" }[tone];
  return (
    <div className="bg-surface px-5 py-4">
      <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</div>
      <div className={`mt-1 text-xl font-extrabold num-tabular ${color}`}>{value}</div>
    </div>
  );
}

function ExportBtn({
  label,
  busy,
  onClick,
  primary,
  disabled = false,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy || disabled}
      className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
        primary
          ? "bg-primary text-[#0B1220] hover:bg-primary-deep"
          : "border border-border bg-bg-elevated text-text hover:bg-surface"
      }`}
    >
      {busy ? "Preparing…" : label}
    </button>
  );
}
