"use client";

import { useEffect, useMemo, useState } from "react";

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

/**
 * Maps each audit action to (label, dot tone, group key).
 * Groups: 'access' (auth/role/session), 'governance' (rules/scoring),
 * 'investigation' (alerts/cases), 'data' (subscriber views).
 */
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

export default function AuditPage() {
  const [items, setItems] = useState<AuditLogDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState<"" | AuditAction>("");
  const [entityType, setEntityType] = useState("");
  const [actorEmail, setActorEmail] = useState("");
  const [actorEmailDebounced, setActorEmailDebounced] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"" | "audit" | "decisions">("");

  async function handleExport(kind: "audit" | "decisions") {
    setExporting(kind);
    setError(null);
    try {
      if (kind === "audit") await compliance.exportAuditLogs();
      else await compliance.exportDecisions();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting("");
    }
  }

  useEffect(() => {
    const t = setTimeout(() => setActorEmailDebounced(actorEmail.trim()), 250);
    return () => clearTimeout(t);
  }, [actorEmail]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    audit
      .list({
        action: action || undefined,
        entity_type: entityType || undefined,
        actor_email: actorEmailDebounced || undefined,
        limit: 200,
      })
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
        setTotal(r.total);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [action, entityType, actorEmailDebounced]);

  const counts = useMemo(() => {
    const out = { access: 0, investigation: 0, governance: 0, data: 0 };
    for (const r of items) {
      const meta = ACTION_META[r.action];
      if (meta) out[meta.group]++;
    }
    return out;
  }, [items]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Audit Trail"
        subtitle={`Every privileged action recorded — ${total.toLocaleString()} entries${
          actorEmailDebounced || action || entityType ? " (filtered)" : ""
        }.`}
        action={
          <div className="flex gap-2">
            <button
              onClick={() => handleExport("audit")}
              disabled={exporting !== ""}
              className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-text hover:bg-surface-elevated disabled:opacity-50"
            >
              {exporting === "audit" ? "Exporting…" : "Export audit CSV"}
            </button>
            <button
              onClick={() => handleExport("decisions")}
              disabled={exporting !== ""}
              className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-text hover:bg-surface-elevated disabled:opacity-50"
            >
              {exporting === "decisions" ? "Exporting…" : "Export decisions CSV"}
            </button>
          </div>
        }
      />

      {/* Group tallies */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tally label="Access & identity" value={counts.access} tone="primary" />
        <Tally label="Investigation" value={counts.investigation} tone="warning" />
        <Tally label="Governance" value={counts.governance} tone="danger" />
        <Tally label="Data access" value={counts.data} tone="muted" />
      </div>

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Action
            </label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as AuditAction | "")}
              className="h-9 rounded-lg border border-border bg-bg-elevated px-2 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            >
              {ACTION_OPTIONS.map((o) => (
                <option key={o.value || "all"} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Entity
            </label>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              className="h-9 rounded-lg border border-border bg-bg-elevated px-2 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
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
            value={actorEmail}
            onChange={(e) => setActorEmail(e.target.value)}
            placeholder="Filter by actor email…"
            className="h-9 min-w-[240px] flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
          />

          {(action || entityType || actorEmail) && (
            <button
              onClick={() => {
                setAction("");
                setEntityType("");
                setActorEmail("");
              }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-border bg-surface hover:border-primary/40 text-text-secondary hover:text-text transition"
            >
              Clear
            </button>
          )}
        </div>

        {error && (
          <div className="px-5 py-2 border-b border-border bg-danger-soft text-danger text-sm">
            {error}
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="px-5 py-8 text-sm text-text-muted">Loading…</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<GavelIcon />}
            title="No audit entries match these filters"
            description="Once admins, analysts, or compliance officers act on something, it lands here."
          />
        ) : (
          <ul className="divide-y divide-border">
            {items.map((r) => {
              const meta = ACTION_META[r.action];
              const isOpen = expandedId === r.id;
              return (
                <li key={r.id} className="px-5 py-3 hover:bg-bg-elevated/40 transition">
                  <button
                    onClick={() => setExpandedId(isOpen ? null : r.id)}
                    className="w-full flex items-start gap-4 text-left"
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
                        <span className="text-xs text-text-muted ml-auto whitespace-nowrap">
                          {formatRelative(r.created_at)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-text-secondary truncate">
                        by{" "}
                        <span className="text-text">
                          {r.actor_email ?? "system"}
                          {r.actor_role && (
                            <span className="ml-1 text-[10px] uppercase tracking-wider text-text-muted">
                              ({r.actor_role})
                            </span>
                          )}
                        </span>
                        {r.ip_address && (
                          <span className="text-text-muted ml-2">· from {r.ip_address}</span>
                        )}
                      </div>
                    </div>
                    <span className="text-text-muted text-xs mt-1 select-none">
                      {isOpen ? "▾" : "▸"}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="mt-3 ml-6 grid grid-cols-1 md:grid-cols-2 gap-3">
                      <DiffPanel title="Before" data={r.before} tone="muted" />
                      <DiffPanel title="After" data={r.after} tone="primary" />
                      {r.extra && (
                        <DiffPanel title="Context" data={r.extra} tone="muted" />
                      )}
                      <div className="md:col-span-2 text-[11px] text-text-muted font-mono">
                        Event ID {r.id} · {new Date(r.created_at).toLocaleString()}
                        {r.user_agent && (
                          <span className="block truncate">{r.user_agent}</span>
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
    <div className="rounded-xl border border-border bg-surface-elevated/60 p-4">
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-text-muted">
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
      <div className="rounded-lg border border-border bg-bg-elevated/40 p-3">
        <div
          className={`text-[10px] uppercase tracking-widest font-bold mb-1 ${
            tone === "primary" ? "text-primary" : "text-text-muted"
          }`}
        >
          {title}
        </div>
        <div className="text-xs text-text-muted">(empty)</div>
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-border bg-bg-elevated/40 p-3">
      <div
        className={`text-[10px] uppercase tracking-widest font-bold mb-1.5 ${
          tone === "primary" ? "text-primary" : "text-text-muted"
        }`}
      >
        {title}
      </div>
      <dl className="space-y-1">
        {Object.entries(data).map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2 text-xs">
            <dt className="text-text-muted font-mono shrink-0">{k}</dt>
            <dd className="text-text font-mono break-all">{formatValue(v)}</dd>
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
