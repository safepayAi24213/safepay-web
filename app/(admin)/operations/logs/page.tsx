"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  audit,
  formatRelative,
  type AuditAction,
  type AuditLogDTO,
} from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { EmptyState } from "@/components/ui/empty-state";
import { compliance } from "@/lib/compliance-api";

// ─── Constants & Meta for Audit Logs ────────────────────────────────────────

const ACTION_META: Record<
  AuditAction,
  { label: string; tone: "primary" | "warning" | "danger" | "success" | "muted"; group: "access" | "governance" | "investigation" | "data" }
> = {
  "user.role_changed": { label: "Role changed", tone: "warning", group: "access" },
  "user.activated": { label: "User activated", tone: "success", group: "access" },
  "user.deactivated": { label: "User disabled", tone: "danger", group: "access" },
  "auth.password_changed": { label: "Password changed", tone: "primary", group: "access" },
  "auth.totp_reset": { label: "TOTP reset", tone: "warning", group: "access" },
  "auth.session_revoked": { label: "Session revoked", tone: "muted", group: "access" },
  "alert.status_changed": { label: "Alert verdict", tone: "primary", group: "investigation" },
  "alert.assigned": { label: "Alert assigned", tone: "muted", group: "investigation" },
  "case.opened": { label: "Case opened", tone: "primary", group: "investigation" },
  "case.updated": { label: "Case updated", tone: "muted", group: "investigation" },
  "case.closed": { label: "Case closed", tone: "success", group: "investigation" },
  "rule.created": { label: "Rule created", tone: "primary", group: "governance" },
  "rule.updated": { label: "Rule updated", tone: "warning", group: "governance" },
  "rule.deleted": { label: "Rule deleted", tone: "danger", group: "governance" },
  "rule.activated": { label: "Rule activated", tone: "success", group: "governance" },
  "rule.deactivated": { label: "Rule deactivated", tone: "warning", group: "governance" },
  "scoring.threshold_changed": { label: "Thresholds changed", tone: "warning", group: "governance" },
  "scoring.model_promoted": { label: "Model promoted", tone: "danger", group: "governance" },
  "subscriber.viewed": { label: "Subscriber viewed", tone: "muted", group: "data" },
  "compliance.data_exported": { label: "Data exported", tone: "warning", group: "governance" },
  "compliance.report_generated": { label: "Report generated", tone: "primary", group: "governance" },
};

const TONE_CLASS = {
  primary: "bg-primary",
  warning: "bg-warning",
  danger: "bg-danger",
  success: "bg-success",
  muted: "bg-text-muted",
} as const;

const ACTION_OPTIONS: { value: "" | AuditAction; label: string }[] = [
  { value: "", label: "All actions" },
  ...(Object.entries(ACTION_META) as [AuditAction, typeof ACTION_META[AuditAction]][]).map(
    ([value, m]) => ({ value, label: m.label }),
  ),
];

function GavelIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 13l-7.5 7.5a2.121 2.121 0 1 1-3-3L11 10" />
      <path d="M16 16l4-4" />
      <path d="M12 12l4-4" />
      <path d="M14 6l4 4" />
      <path d="M18 2l4 4" />
      <line x1="3" y1="22" x2="21" y2="22" />
    </svg>
  );
}

export default function AuditLogsPage() {
  const [auditItems, setAuditItems] = useState<AuditLogDTO[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditAction, setAuditAction] = useState<"" | AuditAction>("");
  const [auditEntityType, setAuditEntityType] = useState("");
  const [auditActorEmail, setAuditActorEmail] = useState("");
  const [auditActorEmailDebounced, setAuditActorEmailDebounced] = useState("");
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"" | "audit" | "decisions">("");

  // ─── Debounce Audit Email Filter ────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => setAuditActorEmailDebounced(auditActorEmail.trim()), 250);
    return () => clearTimeout(t);
  }, [auditActorEmail]);

  // ─── Fetch Audit Logs ───────────────────────────────────────────────────
  const loadAuditLogs = useCallback(() => {
    setAuditLoading(true);
    setAuditError(null);
    audit
      .list({
        action: auditAction || undefined,
        entity_type: auditEntityType || undefined,
        actor_email: auditActorEmailDebounced || undefined,
        limit: 150,
      })
      .then((r) => {
        setAuditItems(r.items);
        setAuditTotal(r.total);
      })
      .catch((err) => {
        setAuditError(err instanceof Error ? err.message : "Failed to load audit trail");
      })
      .finally(() => {
        setAuditLoading(false);
      });
  }, [auditAction, auditEntityType, auditActorEmailDebounced]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  // ─── CSV Export handlers ────────────────────────────────────────────────
  async function handleExport(kind: "audit" | "decisions") {
    setExporting(kind);
    setAuditError(null);
    try {
      if (kind === "audit") await compliance.exportAuditLogs();
      else await compliance.exportDecisions();
    } catch (e) {
      setAuditError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting("");
    }
  }

  // ─── Audit Tallies ──────────────────────────────────────────────────────
  const auditCounts = useMemo(() => {
    const out = { access: 0, investigation: 0, governance: 0, data: 0 };
    for (const r of auditItems) {
      const meta = ACTION_META[r.action];
      if (meta) out[meta.group]++;
    }
    return out;
  }, [auditItems]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="System & Performance"
          subtitle="Audit Logs"
        />
        <div className="flex items-center gap-2">
          <button
            onClick={loadAuditLogs}
            disabled={auditLoading}
            className="h-10 px-4 rounded-lg border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text transition active:scale-98 disabled:opacity-50 cursor-pointer inline-flex items-center gap-2"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
            </svg>
            Refresh
          </button>
          <button
            onClick={() => handleExport("audit")}
            disabled={exporting !== ""}
            className="h-10 px-3 rounded-lg border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text disabled:opacity-50 transition active:scale-98 cursor-pointer"
          >
            {exporting === "audit" ? "Exporting…" : "Export audit CSV"}
          </button>
          <button
            onClick={() => handleExport("decisions")}
            disabled={exporting !== ""}
            className="h-10 px-3 rounded-lg border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text disabled:opacity-50 transition active:scale-98 cursor-pointer"
          >
            {exporting === "decisions" ? "Exporting…" : "Export decisions CSV"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tally label="Access & identity" value={auditCounts.access} tone="primary" />
        <Tally label="Investigation" value={auditCounts.investigation} tone="warning" />
        <Tally label="Governance" value={auditCounts.governance} tone="danger" />
        <Tally label="Data access" value={auditCounts.data} tone="muted" />
      </div>

      <MotionCard index={0} interactive={false} className="overflow-hidden border border-border/85">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-border bg-surface/30">
          <div className="flex items-center gap-2">
            <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
              Action
            </label>
            <select
              value={auditAction}
              onChange={(e) => setAuditAction(e.target.value as AuditAction | "")}
              className="h-9 rounded-lg border border-border bg-bg px-2 text-xs text-text outline-none focus:border-primary cursor-pointer"
            >
              {ACTION_OPTIONS.map((o) => (
                <option key={o.value || "all"} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
              Entity
            </label>
            <select
              value={auditEntityType}
              onChange={(e) => setAuditEntityType(e.target.value)}
              className="h-9 rounded-lg border border-border bg-bg px-2 text-xs text-text outline-none focus:border-primary cursor-pointer"
            >
              <option value="">all</option>
              <option value="user">user</option>
              <option value="case">case</option>
              <option value="rule">rule</option>
              <option value="risk_config">risk_config</option>
              <option value="session">session</option>
            </select>
          </div>

          <input
            value={auditActorEmail}
            onChange={(e) => setAuditActorEmail(e.target.value)}
            placeholder="Filter by actor email…"
            className="h-9 min-w-[240px] flex-1 rounded-lg border border-border bg-bg px-3 text-xs text-text outline-none placeholder:text-text-muted/65 focus:border-primary transition"
          />

          {(auditAction || auditEntityType || auditActorEmail) && (
            <button
              onClick={() => {
                setAuditAction("");
                setAuditEntityType("");
                setAuditActorEmail("");
              }}
              className="text-[10px] font-semibold px-2.5 h-8 rounded-lg border border-border bg-surface hover:border-primary/40 text-text-secondary hover:text-text transition cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>

        {auditError && (
          <div className="px-5 py-2 border-b border-border bg-danger-soft text-danger text-sm">
            {auditError}
          </div>
        )}

        {auditLoading && auditItems.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-text-muted animate-pulse">
            Loading audit trails...
          </div>
        ) : auditItems.length === 0 ? (
          <EmptyState
            icon={<GavelIcon />}
            title="No audit entries match"
            description="When privileged administrative actions occur, they are recorded and displayed here."
          />
        ) : (
          <ul className="divide-y divide-border/60">
            {auditItems.map((r) => {
              const meta = ACTION_META[r.action];
              const isOpen = expandedAuditId === r.id;
              return (
                <li key={r.id} className="px-5 py-3.5 hover:bg-bg-elevated/20 transition">
                  <button
                    onClick={() => setExpandedAuditId(isOpen ? null : r.id)}
                    className="w-full flex items-start gap-4 text-left cursor-pointer"
                  >
                    <span
                      className={`mt-2 block h-2 w-2 rounded-full shrink-0 ${
                        meta ? TONE_CLASS[meta.tone] : "bg-text-muted"
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-sm font-semibold text-text">
                          {meta?.label ?? r.action}
                        </span>
                        <span className="text-xs text-text-muted font-mono">
                          {r.entity_type ?? "—"}
                          {r.entity_id ? ` · ${r.entity_id.slice(0, 8)}` : ""}
                        </span>
                        <span className="text-xs text-text-muted ml-auto whitespace-nowrap num-tabular">
                          {formatRelative(r.created_at)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-text-secondary truncate">
                        by{" "}
                        <span className="text-text font-semibold">
                          {r.actor_email ?? "system"}
                          {r.actor_role && (
                            <span className="ml-1 text-[9px] uppercase tracking-wider text-text-muted">
                              ({r.actor_role})
                            </span>
                          )}
                        </span>
                        {r.ip_address && (
                          <span className="text-text-muted ml-2">· IP: {r.ip_address}</span>
                        )}
                      </div>
                    </div>
                    <span className="text-text-muted text-xs mt-1 select-none">
                      {isOpen ? "▾" : "▸"}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="mt-4 ml-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <DiffPanel title="Before" data={r.before} tone="muted" />
                      <DiffPanel title="After" data={r.after} tone="primary" />
                      {r.extra && (
                        <DiffPanel title="Context details" data={r.extra} tone="muted" />
                      )}
                      <div className="md:col-span-2 text-[10px] text-text-muted font-mono pt-1">
                        Event ID: {r.id} · Timestamp: {new Date(r.created_at).toLocaleString()}
                        {r.user_agent && (
                          <span className="block truncate mt-1">UA: {r.user_agent}</span>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </MotionCard>
    </div>
  );
}

// ─── Internal Tally & Diff Sub-components ──────────────────────────────────

function Tally({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "primary" | "warning" | "danger" | "muted";
}) {
  return (
    <div className="rounded-xl border border-border bg-surface-elevated/40 p-4">
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-text-muted font-bold">
        <span className={`block h-1.5 w-1.5 rounded-full ${TONE_CLASS[tone]}`} />
        {label}
      </div>
      <div className="mt-1 text-2xl font-bold text-text num-tabular">
        {value.toLocaleString()}
      </div>
    </div>
  );
}

function DiffPanel({
  title,
  data,
  tone,
}: {
  title: string;
  data: Record<string, unknown> | null;
  tone: "primary" | "muted";
}) {
  if (!data) {
    return (
      <div className="rounded-lg border border-border/80 bg-bg/20 p-3">
        <div
          className={`text-[9px] uppercase tracking-widest font-bold mb-1 ${
            tone === "primary" ? "text-primary" : "text-text-muted"
          }`}
        >
          {title}
        </div>
        <div className="text-xs text-text-muted font-mono">(empty payload)</div>
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-border/80 bg-bg/20 p-3">
      <div
        className={`text-[9px] uppercase tracking-widest font-bold mb-1.5 ${
          tone === "primary" ? "text-primary" : "text-text-muted"
        }`}
      >
        {title}
      </div>
      <dl className="space-y-1">
        {Object.entries(data).map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2 text-[11px]">
            <dt className="text-text-muted font-mono shrink-0 select-none">{k}</dt>
            <dd className="text-text font-mono break-all leading-normal">{formatValue(v)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}
