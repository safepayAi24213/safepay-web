"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  admin,
  formatRelative,
  formatRWF,
  type AdminAlert,
  type AlertCaseFile,
  type AlertDecisionAction,
} from "@/lib/api";
import { RiskBadge, StatusBadge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

const STATUS_OPTS = ["", "pending", "confirmed", "reported", "auto_blocked"] as const;
const LEVEL_OPTS = ["", "low", "medium", "high", "blocked"] as const;

function ShieldIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function SearchGlyph({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

export default function AlertsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<AdminAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0); // bump to refetch tiles + table

  // ─── Period filter (Today / This month / Custom) ─────────────────
  const [period, setPeriod] = useState<"today" | "month" | "custom">("today");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const now0 = new Date();
  const todayStr = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, "0")}-${String(now0.getDate()).padStart(2, "0")}`;

  const range = useMemo(() => {
    const now = new Date();
    if (period === "today") {
      const s = new Date(now);
      s.setHours(0, 0, 0, 0);
      return { start: s.toISOString(), end: now.toISOString(), label: "Today" };
    }
    if (period === "month") {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: s.toISOString(), end: now.toISOString(), label: "This month" };
    }
    if (customStart && customEnd) {
      const s = new Date(`${customStart}T00:00:00`);
      const e = new Date(`${customEnd}T23:59:59`);
      return { start: s.toISOString(), end: e.toISOString(), label: "Custom range" };
    }
    return null;
  }, [period, customStart, customEnd]);

  // Period-scoped sample for the overview tiles (independent of status/level/search).
  const [all, setAll] = useState<AdminAlert[]>([]);
  const [allTotal, setAllTotal] = useState(0);
  useEffect(() => {
    if (!range) return;
    let cancelled = false;
    admin
      .alerts({ start: range.start, end: range.end, limit: 200 })
      .then((r) => {
        if (cancelled) return;
        setAll(r.items);
        setAllTotal(r.total);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [range, reloadKey]);

  const stats = useMemo(() => {
    const pending = all.filter((a) => a.status === "pending").length;
    const highRisk = all.filter((a) => a.level === "high" || a.level === "blocked").length;
    const confirmed = all.filter(
      (a) => a.status === "confirmed" || a.status === "reported" || a.status === "auto_blocked",
    ).length;
    return { total: allTotal, pending, highRisk, confirmed };
  }, [all, allTotal]);

  // Filtered list for the table (period + status + level).
  useEffect(() => {
    if (!range) return; // custom range without both dates — handled in render
    let cancelled = false;
    admin
      .alerts({ status, level, start: range.start, end: range.end, limit: 100 })
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status, level, range, reloadKey]);

  // Client-side text search over the loaded rows (summary + subscriber).
  const visibleItems = useMemo(() => {
    if (!range) return [];
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (a) =>
        a.summary.toLowerCase().includes(s) ||
        (a.user_name ?? "").toLowerCase().includes(s) ||
        (a.user_phone ?? "").toLowerCase().includes(s) ||
        (a.user_email ?? "").toLowerCase().includes(s),
    );
  }, [items, q, range]);

  const filtersActive = !!(status || level || q.trim());
  const clearFilters = () => {
    setStatus("");
    setLevel("");
    setQ("");
  };

  // ─── Quick-view modal ────────────────────────────────────────────
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AlertCaseFile | null>(null);
  const [busy, setBusy] = useState<AlertDecisionAction | null>(null);
  const [note, setNote] = useState("");

  const openAlert = (id: string) => {
    setOpenId(id);
    setDetail(null);
    setNote("");
  };
  const closeModal = () => setOpenId(null);

  useEffect(() => {
    if (!openId) return;
    let cancelled = false;
    admin
      .alertDetail(openId)
      .then((d) => !cancelled && setDetail(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [openId]);

  const decide = async (action: AlertDecisionAction) => {
    if (!openId || busy) return;
    setBusy(action);
    try {
      await admin.alertDecision(openId, action, note.trim() || undefined);
      const fresh = await admin.alertDetail(openId);
      setDetail(fresh);
      setReloadKey((k) => k + 1); // refresh the table + tiles behind the modal
    } catch {
      // surfaced via the alert stays open; keep it simple for now
    } finally {
      setBusy(null);
    }
  };

  const columns: DataTableColumn<AdminAlert>[] = [
    { key: "level", header: "Level", render: (a) => <RiskBadge level={a.level} /> },
    {
      key: "summary",
      header: "Alert",
      render: (a) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-text">{a.summary}</div>
          <div className="mt-0.5 truncate text-xs text-text-muted">
            {a.user_name ?? a.user_phone ?? a.user_email ?? "unknown user"}
          </div>
        </div>
      ),
    },
    {
      key: "score",
      header: "Score",
      align: "right",
      numeric: true,
      render: (a) => <span className="text-text">{parseFloat(a.score).toFixed(0)}</span>,
    },
    {
      key: "confidence",
      header: "Confidence",
      align: "right",
      numeric: true,
      render: (a) => {
        const c = parseFloat(a.confidence);
        return <span className="text-text-secondary">{Math.round(c > 1 ? c : c * 100)}%</span>;
      },
    },
    { key: "status", header: "Status", render: (a) => <StatusBadge status={a.status} /> },
    {
      key: "when",
      header: "When",
      render: (a) => <span className="text-xs text-text-muted">{formatRelative(a.created_at)}</span>,
    },
    {
      key: "action",
      header: "",
      align: "right",
      render: (a) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            openAlert(a.id);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-primary transition hover:border-primary/40 hover:bg-surface"
        >
          View
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header + period filter */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-text">Fraud alerts</h1>
          <p className="mt-2 text-sm text-text-secondary">
            Review and resolve everything the detection engine has flagged
            {range ? ` · ${range.label.toLowerCase()}` : ""}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
            {(["today", "month", "custom"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  period === p ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                }`}
              >
                {p === "today" ? "Today" : p === "month" ? "This month" : "Custom"}
              </button>
            ))}
          </div>
          {period === "custom" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                max={customEnd || todayStr}
                onChange={(e) => setCustomStart(e.target.value)}
                style={{ colorScheme: "dark" }}
                className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs text-text outline-none focus:border-primary"
              />
              <span className="text-text-muted">–</span>
              <input
                type="date"
                value={customEnd}
                min={customStart || undefined}
                max={todayStr}
                onChange={(e) => setCustomEnd(e.target.value)}
                style={{ colorScheme: "dark" }}
                className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs text-text outline-none focus:border-primary"
              />
            </div>
          )}
        </div>
      </div>

      {/* Overview tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Total alerts" value={stats.total} />
        <Tile
          label="Pending review"
          value={stats.pending}
          tone={stats.pending > 0 ? "warning" : "muted"}
        />
        <Tile
          label="High-risk"
          value={stats.highRisk}
          tone={stats.highRisk > 0 ? "danger" : "muted"}
        />
        <Tile label="Confirmed" value={stats.confirmed} tone="ai" />
      </div>

      {/* Custom range with missing dates */}
      {period === "custom" && !range ? (
        <div className="rounded-xl border border-dashed border-border bg-surface/40 px-4 py-10 text-center text-sm text-text-muted">
          Choose a start and end date to see the alerts for that range.
        </div>
      ) : (
      /* Filters + table */
      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
          <div className="relative">
            <SearchGlyph className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search summary or subscriber…"
              className="h-8 w-56 rounded-lg border border-border bg-bg-elevated pl-8 pr-2 text-xs text-text outline-none placeholder:text-text-muted focus:border-primary"
            />
          </div>
          <Pills label="Status" value={status} onChange={setStatus} options={STATUS_OPTS} />
          <Pills label="Level" value={level} onChange={setLevel} options={LEVEL_OPTS} />
          {filtersActive && (
            <button
              onClick={clearFilters}
              className="ml-auto rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-text-secondary hover:text-text"
            >
              Clear filters
            </button>
          )}
        </div>

        <DataTable
          rows={visibleItems}
          columns={columns}
          rowKey={(a) => a.id}
          onRowClick={(a) => openAlert(a.id)}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<ShieldIcon />}
              title="No alerts in this view"
              description="Nothing matches these filters — clear them or wait for the next flag."
            />
          }
        />
      </MotionCard>
      )}

      {/* Quick-view modal */}
      {openId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={closeModal}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            {!detail ? (
              <div className="grid h-64 place-items-center text-sm text-text-muted">Loading…</div>
            ) : (
              <AlertModalBody
                data={detail}
                note={note}
                setNote={setNote}
                busy={busy}
                onDecide={decide}
                onClose={closeModal}
                onOpenFull={() => {
                  closeModal();
                  router.push(`/alerts/${openId}`);
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AlertModalBody({
  data,
  note,
  setNote,
  busy,
  onDecide,
  onClose,
  onOpenFull,
}: {
  data: AlertCaseFile;
  note: string;
  setNote: (v: string) => void;
  busy: AlertDecisionAction | null;
  onDecide: (a: AlertDecisionAction) => void;
  onClose: () => void;
  onOpenFull: () => void;
}) {
  const { alert, subscriber, transaction } = data;
  const score = Math.round(parseFloat(alert.score));
  const confRaw = parseFloat(alert.confidence);
  const conf = Math.round(confRaw > 1 ? confRaw : confRaw * 100);
  const resolved = alert.status !== "pending" && alert.status !== "auto_blocked";

  return (
    <>
      {/* ── Header (fixed) ── */}
      <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge level={alert.level} />
            <StatusBadge status={alert.status} />
            <span className="text-xs text-text-muted">
              #{alert.id.slice(0, 8).toUpperCase()} · {formatRelative(alert.created_at)}
            </span>
          </div>
          <h2 className="mt-2 text-lg font-bold tracking-tight text-text">{alert.summary}</h2>
        </div>
        <button
          onClick={onClose}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-text-muted transition hover:bg-surface hover:text-text"
          aria-label="Close"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* ── Body (scrolls) ── */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        {/* Score band */}
        <div className="grid grid-cols-2 gap-3">
          <Metric label="Risk score" value={`${score}`} suffix="/100" tone={alert.level} />
          <Metric label="Confidence" value={`${conf}`} suffix="%" tone={alert.level} />
        </div>

        {/* Two columns: transaction + subscriber */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Panel title="Triggering transaction">
            {transaction ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                <Field label="Amount" value={`RWF ${formatRWF(transaction.amount, { hideSign: true })}`} strong />
                <Field label="Source" value={transaction.source} />
                <Field label="Recipient" value={transaction.recipient_name} />
                <Field label="Phone" value={transaction.recipient_phone} />
              </dl>
            ) : (
              <p className="text-sm text-text-muted">No transaction linked.</p>
            )}
          </Panel>

          <Panel title="Subscriber">
            <div className="text-sm font-semibold text-text">{subscriber.full_name}</div>
            {subscriber.phone && <div className="text-xs text-text-muted">{subscriber.phone}</div>}
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 text-center">
              <MiniStat label="Txns" value={subscriber.total_transactions} />
              <MiniStat label="Alerts" value={subscriber.total_alerts} />
              <MiniStat
                label="Fraud"
                value={subscriber.prior_fraud_reports}
                danger={subscriber.prior_fraud_reports > 0}
              />
            </div>
          </Panel>
        </div>

        {/* Why flagged — full width */}
        {alert.signals.length > 0 && (
          <Panel title="Why it was flagged" className="mt-3">
            <ul className="space-y-2">
              {alert.signals.slice(0, 5).map((s) => {
                const max = Math.max(1, ...alert.signals.map((x) => Math.abs(x.weight)));
                const pct = Math.max(6, (Math.abs(s.weight) / max) * 100);
                return (
                  <li key={s.code} className="flex items-center gap-3">
                    <span className="w-40 shrink-0 truncate text-sm text-text">{s.label}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg-elevated">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="w-10 shrink-0 text-right text-xs num-tabular text-text-secondary">
                      {s.weight.toFixed(2)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </div>

      {/* ── Footer / decision (fixed) ── */}
      <div className="border-t border-border bg-surface/40 px-6 py-4">
        {resolved && (
          <div className="mb-3 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-secondary">
            Resolved as <b className="text-text">{alert.status}</b> — you can still override below.
          </div>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a note for the audit trail (optional)…"
            className="h-10 flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
          />
          <div className="flex items-center gap-2">
            <button
              onClick={() => onDecide("confirm_fraud")}
              disabled={!!busy}
              className="h-10 rounded-lg bg-danger px-4 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {busy === "confirm_fraud" ? "…" : "Confirm fraud"}
            </button>
            <button
              onClick={() => onDecide("release")}
              disabled={!!busy}
              className="h-10 rounded-lg bg-success px-4 text-sm font-semibold text-[#0B1220] transition hover:brightness-110 disabled:opacity-50"
            >
              {busy === "release" ? "…" : "Release"}
            </button>
            <button
              onClick={() => onDecide("escalate")}
              disabled={!!busy}
              className="h-10 rounded-lg border border-warning px-4 text-sm font-semibold text-warning transition hover:bg-warning/10 disabled:opacity-50"
            >
              {busy === "escalate" ? "…" : "Escalate"}
            </button>
          </div>
        </div>
        <button
          onClick={onOpenFull}
          className="mt-3 text-xs font-semibold text-primary hover:underline"
        >
          Open full case file →
        </button>
      </div>
    </>
  );
}

function Metric({
  label,
  value,
  suffix,
  tone,
}: {
  label: string;
  value: string;
  suffix?: string;
  tone: "low" | "medium" | "high" | "blocked";
}) {
  const color =
    tone === "high" || tone === "blocked"
      ? "text-danger"
      : tone === "medium"
        ? "text-warning"
        : "text-success";
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</div>
      <div className={`mt-1 text-3xl font-bold tracking-tight ${color}`}>
        {value}
        {suffix && <span className="text-base text-text-muted">{suffix}</span>}
      </div>
    </div>
  );
}

function Panel({
  title,
  children,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-border bg-surface p-4 ${className}`}>
      <div className="mb-3 text-[10px] font-bold uppercase tracking-wider text-text-muted">{title}</div>
      {children}
    </div>
  );
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wider text-text-muted">{label}</dt>
      <dd className={`mt-0.5 text-sm ${strong ? "font-bold text-text" : "text-text-secondary"}`}>
        {value}
      </dd>
    </div>
  );
}

function MiniStat({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div>
      <div className={`text-lg font-bold ${danger ? "text-danger" : "text-text"}`}>{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-text-muted">{label}</div>
    </div>
  );
}

function Tile({
  label,
  value,
  tone = "primary",
}: {
  label: string;
  value: number;
  tone?: "primary" | "warning" | "danger" | "ai" | "muted";
}) {
  const accent =
    tone === "warning"
      ? "text-warning"
      : tone === "danger"
        ? "text-danger"
        : tone === "ai"
          ? "text-ai"
          : tone === "muted"
            ? "text-text"
            : "text-primary";
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </div>
      <div className={`mt-1.5 text-2xl font-bold tracking-tight ${accent}`}>
        {value.toLocaleString()}
      </div>
    </div>
  );
}

function Pills({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">{label}</span>
      <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
        {options.map((o) => {
          const active = value === o;
          const display = o === "" ? "all" : o.replace(/_/g, " ");
          return (
            <button
              key={o || "all"}
              onClick={() => onChange(o)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition ${
                active ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
              }`}
            >
              {display}
            </button>
          );
        })}
      </div>
    </div>
  );
}
