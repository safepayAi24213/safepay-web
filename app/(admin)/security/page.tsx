"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";

import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, formatRelative } from "@/lib/api";
import {
  security,
  type AuditCategory,
  type AuditEntry,
  type SessionsSummary,
} from "@/lib/security-api";

type LoadState = "idle" | "loading" | "ready" | "error";

type Role = "user" | "analyst" | "admin";

type Capability = {
  key: string;
  label: string;
  matrix: Record<Role, boolean>;
};

const CAPABILITIES: Capability[] = [
  {
    key: "login",
    label: "Log in",
    matrix: { user: true, analyst: true, admin: true },
  },
  {
    key: "view_txns",
    label: "View transactions",
    matrix: { user: false, analyst: true, admin: true },
  },
  {
    key: "view_alerts",
    label: "View fraud alerts",
    matrix: { user: false, analyst: true, admin: true },
  },
  {
    key: "configure_rules",
    label: "Configure detection rules",
    matrix: { user: false, analyst: false, admin: true },
  },
  {
    key: "change_roles",
    label: "Change user roles",
    matrix: { user: false, analyst: false, admin: true },
  },
  {
    key: "retrain_model",
    label: "Retrain risk model",
    matrix: { user: false, analyst: false, admin: true },
  },
];

const ROLES: Role[] = ["user", "analyst", "admin"];

const ROLE_TONES: Record<Role, string> = {
  user: "text-text-muted",
  analyst: "text-ai",
  admin: "text-primary",
};

type MfaRow = { label: string; value: string; tone: "ai" | "success" | "primary" };

const MFA_ROWS: MfaRow[] = [
  { label: "Passwords", value: "bcrypt hashed (cost 12)", tone: "success" },
  { label: "PINs", value: "bcrypt hashed (cost 12)", tone: "success" },
  { label: "JWT", value: "HS256 signed access tokens", tone: "primary" },
  { label: "DB at-rest", value: "Encryption managed by Postgres", tone: "ai" },
];

const COMPLIANCE_ITEMS: string[] = [
  "Customer data stored within Rwanda (Kigali region)",
  "PII minimisation — only required fields collected at signup",
  "All authentication events recorded in login_events for 12+ months",
  "Role-based access control enforced at every admin endpoint",
  "Automated fraud monitoring on every send / bill payment",
  "Quarterly review of detection rules and ML model performance",
];

const CATEGORY_FILTERS: { key: AuditCategory | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "login", label: "Logins" },
  { key: "login_failed", label: "Failures" },
  { key: "blocked", label: "Blocked" },
];

export default function SecurityPage() {
  const [summary, setSummary] = useState<SessionsSummary | null>(null);
  const [summaryState, setSummaryState] = useState<LoadState>("idle");
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [auditItems, setAuditItems] = useState<AuditEntry[]>([]);
  const [auditTotal, setAuditTotal] = useState<number>(0);
  const [auditState, setAuditState] = useState<LoadState>("idle");
  const [auditError, setAuditError] = useState<string | null>(null);

  const [category, setCategory] = useState<AuditCategory | "all">("all");

  const loadSummary = useCallback(async () => {
    setSummaryState("loading");
    setSummaryError(null);
    try {
      const s = await security.sessionsSummary();
      setSummary(s);
      setSummaryState("ready");
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : "Failed to load sessions summary");
      setSummaryState("error");
    }
  }, []);

  const loadAudit = useCallback(async (cat: AuditCategory | "all") => {
    setAuditState("loading");
    setAuditError(null);
    try {
      const data = await security.audit({
        limit: 100,
        category: cat === "all" ? undefined : cat,
      });
      setAuditItems(data.items);
      setAuditTotal(data.total);
      setAuditState("ready");
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "Failed to load audit log");
      setAuditState("error");
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadAudit(category);
  }, [loadAudit, category]);

  const counts = useMemo(() => {
    let logins = 0;
    let failures = 0;
    let blocked = 0;
    for (const e of auditItems) {
      if (e.category === "login") logins += 1;
      else if (e.category === "login_failed") failures += 1;
      else if (e.category === "blocked") blocked += 1;
    }
    return { logins, failures, blocked };
  }, [auditItems]);

  const auditColumns: DataTableColumn<AuditEntry>[] = [
    {
      key: "when",
      header: "When",
      width: "180px",
      render: (e) => (
        <div>
          <div className="text-text text-sm">{formatRelative(e.when)}</div>
          <div className="text-[11px] font-mono text-text-muted">{formatDateTime(e.when)}</div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      width: "120px",
      render: (e) => <CategoryBadge category={e.category} />,
    },
    {
      key: "subject",
      header: "Subject",
      render: (e) => (
        <span className="text-text-secondary break-all">{e.subject}</span>
      ),
    },
    {
      key: "detail",
      header: "Detail",
      render: (e) => <span className="text-text-muted">{e.detail}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Security & Access"
        subtitle="Role permissions, encryption posture, active sessions and audit trail across SafePayAI."
        action={
          <motion.button
            type="button"
            onClick={() => {
              loadSummary();
              loadAudit(category);
            }}
            whileTap={{ scale: 0.97 }}
            className="h-10 rounded-lg border border-border bg-bg-elevated px-4 text-sm font-semibold text-text hover:bg-surface inline-flex items-center gap-2"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            Refresh
          </motion.button>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <StatCard
          label="Active sessions"
          value={summary?.active_sessions ?? 0}
          hint="auth_sessions live"
          tone="primary"
          index={0}
        />
        <StatCard
          label="Trusted devices"
          value={summary?.total_devices ?? 0}
          hint="known fingerprints"
          tone="ai"
          index={1}
        />
        <StatCard
          label="Logins (last 100)"
          value={counts.logins}
          hint={`${counts.failures} failed · ${counts.blocked} blocked`}
          tone="success"
          index={2}
        />
        <StatCard
          label="Audit events"
          value={auditTotal}
          hint="all-time records"
          tone="muted"
          index={3}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <MotionCard index={0} interactive={false} className="lg:col-span-2">
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">Role permission matrix</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Read-only — defined in the backend require_role gates.
            </p>
          </div>
          <div className="p-5">
            <div className="grid grid-cols-[1fr_repeat(3,_minmax(0,1fr))] gap-1.5">
              {/* Header row */}
              <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted px-3 py-2">
                Capability
              </div>
              {ROLES.map((r) => (
                <div
                  key={`h-${r}`}
                  className={`text-[11px] font-bold uppercase tracking-wider text-center px-3 py-2 rounded-md bg-bg-elevated/60 ${ROLE_TONES[r]}`}
                >
                  {r}
                </div>
              ))}

              {/* Body */}
              {CAPABILITIES.map((cap, capIdx) =>
                [
                  <motion.div
                    key={`${cap.key}-label`}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.22,
                      delay: Math.min(0.25, capIdx * 0.04),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="text-sm text-text-secondary px-3 py-3 rounded-md flex items-center"
                  >
                    {cap.label}
                  </motion.div>,
                  ...ROLES.map((r, ri) => {
                    const allowed = cap.matrix[r];
                    return (
                      <motion.div
                        key={`${cap.key}-${r}`}
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{
                          type: "spring",
                          stiffness: 240,
                          damping: 22,
                          delay: Math.min(
                            0.3,
                            capIdx * 0.04 + ri * 0.02,
                          ),
                        }}
                        whileHover={{ scale: 1.04 }}
                        className={`grid place-items-center px-3 py-3 rounded-md transition cursor-default ring-1 ${
                          allowed
                            ? "bg-success-soft ring-success/20 hover:ring-primary/60"
                            : "bg-bg-elevated/40 ring-border hover:ring-text-muted/40"
                        }`}
                        title={allowed ? `${r} can ${cap.label.toLowerCase()}` : `${r} cannot ${cap.label.toLowerCase()}`}
                      >
                        {allowed ? (
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="h-4 w-4 text-success"
                            aria-label="allowed"
                          >
                            <path d="M20 6L9 17l-5-5" />
                          </svg>
                        ) : (
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            className="h-4 w-4 text-text-muted/60"
                            aria-label="denied"
                          >
                            <line x1="5" y1="12" x2="19" y2="12" />
                          </svg>
                        )}
                      </motion.div>
                    );
                  }),
                ],
              )}
            </div>
          </div>
        </MotionCard>

        <MotionCard index={1} interactive={false}>
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
            <div>
              <h3 className="font-semibold text-text">MFA & encryption</h3>
              <p className="text-xs text-text-muted mt-0.5">Cryptographic posture.</p>
            </div>
            <Badge tone="ai">live</Badge>
          </div>
          <ul className="p-5 space-y-3">
            {MFA_ROWS.map((row, i) => (
              <motion.li
                key={row.label}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(0.25, i * 0.04),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-bg-elevated/40 p-3 hover:border-primary/30 transition"
              >
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    {row.label}
                  </div>
                  <div className="mt-0.5 text-sm text-text-secondary">{row.value}</div>
                </div>
                <Badge tone={row.tone}>secured</Badge>
              </motion.li>
            ))}
          </ul>
        </MotionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
        <MotionCard index={2} interactive={false}>
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
            <div>
              <h3 className="font-semibold text-text">Sessions snapshot</h3>
              <p className="text-xs text-text-muted mt-0.5">auth_sessions where revoked_at is null.</p>
            </div>
            <Badge tone={summaryState === "error" ? "critical" : "primary"}>
              {summaryState === "loading" ? "loading" : summaryState === "error" ? "error" : "live"}
            </Badge>
          </div>
          <div className="p-5 space-y-3">
            {summaryError && (
              <p className="text-sm text-danger">{summaryError}</p>
            )}
            {!summary && summaryState === "loading" ? (
              <>
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
              </>
            ) : (
              <>
                <SnapshotStat
                  label="Active sessions"
                  value={summary ? summary.active_sessions.toLocaleString() : "—"}
                  tone="primary"
                />
                <SnapshotStat
                  label="Revoked sessions"
                  value={summary ? summary.revoked_sessions.toLocaleString() : "—"}
                  tone="muted"
                />
                <SnapshotStat
                  label="Trusted devices"
                  value={summary ? summary.total_devices.toLocaleString() : "—"}
                  tone="ai"
                />
              </>
            )}
            <p className="text-xs text-text-muted leading-relaxed pt-1">
              Sessions are tracked per access token issued at login. Revoked sessions remain in the table for audit but cannot be used to authenticate.
            </p>
          </div>
        </MotionCard>

        <MotionCard index={3} interactive={false}>
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">Compliance checklist</h3>
            <p className="text-xs text-text-muted mt-0.5">Static commitments for the SafePayAI platform.</p>
          </div>
          <ul className="p-5 space-y-2.5">
            {COMPLIANCE_ITEMS.map((item, i) => (
              <motion.li
                key={item}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  type: "spring",
                  stiffness: 220,
                  damping: 22,
                  mass: 0.8,
                  delay: Math.min(0.3, 0.05 + i * 0.05),
                }}
                className="flex items-start gap-2.5 text-sm text-text-secondary"
              >
                <motion.span
                  initial={{ scale: 0, rotate: -90 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 320,
                    damping: 18,
                    delay: Math.min(0.4, 0.12 + i * 0.05),
                  }}
                  className="mt-0.5 inline-grid h-5 w-5 flex-shrink-0 place-items-center rounded-full bg-success-soft text-success border border-success/30"
                  aria-hidden
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </motion.span>
                <span>{item}</span>
              </motion.li>
            ))}
          </ul>
        </MotionCard>

        <MotionCard index={4} interactive={false}>
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">Audit snapshot (last 100)</h3>
            <p className="text-xs text-text-muted mt-0.5">Distribution by category.</p>
          </div>
          <div className="p-5 space-y-3">
            <SnapshotStat label="Successful logins" value={counts.logins.toLocaleString()} tone="success" />
            <SnapshotStat label="Failed attempts" value={counts.failures.toLocaleString()} tone="warning" />
            <SnapshotStat label="Blocked attempts" value={counts.blocked.toLocaleString()} tone="critical" />
            <p className="text-xs text-text-muted leading-relaxed pt-1 num-tabular">
              Showing {auditItems.length} of {auditTotal.toLocaleString()} total
              login events in the database.
            </p>
          </div>
        </MotionCard>
      </div>

      <MotionCard index={5} interactive={false} className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
          <div>
            <h3 className="font-semibold text-text">Audit log</h3>
            <p className="text-xs text-text-muted mt-0.5">Normalized auth events from login_events.</p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
            {CATEGORY_FILTERS.map((f) => {
              const active = category === f.key;
              return (
                <button
                  type="button"
                  key={f.key}
                  onClick={() => setCategory(f.key)}
                  className={`relative px-3 h-8 rounded-md text-xs font-bold uppercase tracking-wider transition-colors ${
                    active ? "text-[#0B1220]" : "text-text-secondary hover:text-text"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="audit-filter-pill"
                      transition={{ type: "spring", stiffness: 320, damping: 24 }}
                      className="absolute inset-0 rounded-md bg-primary"
                    />
                  )}
                  <span className="relative">{f.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {auditError && (
          <div className="px-5 py-4 text-sm text-danger">{auditError}</div>
        )}

        <DataTable
          rows={auditItems}
          columns={auditColumns}
          rowKey={(e) => e.id}
          loading={auditState === "loading" && auditItems.length === 0}
          empty={
            <EmptyState
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              }
              title="No audit events match the current filter"
              description="Switch the category filter or wait for new login attempts."
            />
          }
        />
      </MotionCard>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────

function SnapshotStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "primary" | "ai" | "success" | "warning" | "critical" | "muted";
}) {
  const toneCls: Record<typeof tone, string> = {
    primary: "text-primary",
    ai: "text-ai",
    success: "text-success",
    warning: "text-warning",
    critical: "text-critical",
    muted: "text-text",
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-bg-elevated/40 p-3 hover:border-primary/20 transition">
      <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      <span className={`font-mono text-lg font-bold num-tabular ${toneCls[tone]}`}>
        {value}
      </span>
    </div>
  );
}

function CategoryBadge({ category }: { category: AuditEntry["category"] }) {
  if (category === "login") return <Badge tone="success">login</Badge>;
  if (category === "blocked") return <Badge tone="critical">blocked</Badge>;
  return <Badge tone="warning">failed</Badge>;
}
