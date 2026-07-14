"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";

import {
  admin,
  cases,
  formatRelative,
  type AdminUser,
  type CaseDTO,
  type CasePriority,
  type CaseStatus,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

const STATUSES: CaseStatus[] = ["open", "under_review", "escalated", "closed"];
const PRIORITIES: CasePriority[] = ["low", "medium", "high", "critical"];

type PeriodKey = "all" | "today" | "week" | "month" | "custom";
const STAFF_ROLES = ["analyst", "admin", "compliance", "super_admin"];

const SORT_OPTS: { value: "newest" | "oldest" | "priority" | "updated"; label: string }[] = [
  { value: "newest", label: "Newest opened" },
  { value: "oldest", label: "Oldest opened" },
  { value: "priority", label: "Priority (high→low)" },
  { value: "updated", label: "Recently updated" },
];

const DATE_BASIS_OPTS: { value: "opened" | "updated" | "closed"; label: string }[] = [
  { value: "opened", label: "Opened" },
  { value: "updated", label: "Updated" },
  { value: "closed", label: "Closed" },
];

const STATUS_LABEL: Record<CaseStatus, string> = {
  open: "Open",
  under_review: "Under review",
  escalated: "Escalated",
  closed: "Closed",
};

const STATUS_TONE: Record<CaseStatus, "primary" | "warning" | "danger" | "success"> = {
  open: "primary",
  under_review: "warning",
  escalated: "danger",
  closed: "success",
};

const STATUS_DOT: Record<CaseStatus, string> = {
  open: "#06B6D4",
  under_review: "#F59E0B",
  escalated: "#EF4444",
  closed: "#10B981",
};

const PRIORITY_TONE: Record<CasePriority, "muted" | "primary" | "warning" | "critical"> = {
  low: "muted",
  medium: "primary",
  high: "warning",
  critical: "critical",
};

// Allowed forward transitions per status (drives the workflow buttons).
const TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  open: ["under_review", "escalated", "closed"],
  under_review: ["escalated", "closed"],
  escalated: ["closed"],
  closed: ["open"],
};

const TRANSITION_LABEL: Record<CaseStatus, string> = {
  open: "Reopen",
  under_review: "Start review",
  escalated: "Escalate",
  closed: "Close case",
};

function FolderIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
      <line x1="3" y1="12" x2="21" y2="12" />
    </svg>
  );
}

export default function CasesPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "analyst" || user?.role === "admin";

  const [status, setStatus] = useState<CaseStatus | "">("");
  const [priority, setPriority] = useState<CasePriority | "">("");
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [assignee, setAssignee] = useState<string>("");
  const [period, setPeriod] = useState<PeriodKey>("all");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [dateBasis, setDateBasis] = useState<"opened" | "updated" | "closed">("opened");
  const [sort, setSort] = useState<"newest" | "oldest" | "priority" | "updated">("newest");
  const [staff, setStaff] = useState<AdminUser[]>([]);
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");

  const [items, setItems] = useState<CaseDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [byStatus, setByStatus] = useState<Record<CaseStatus, number>>({
    open: 0,
    under_review: 0,
    escalated: 0,
    closed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [selected, setSelected] = useState<CaseDTO | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const now0 = new Date();
  const todayStr = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, "0")}-${String(now0.getDate()).padStart(2, "0")}`;

  const range = useMemo<{ start?: string; end?: string }>(() => {
    const now = new Date();
    if (period === "today") {
      const s = new Date(now);
      s.setHours(0, 0, 0, 0);
      return { start: s.toISOString(), end: now.toISOString() };
    }
    if (period === "week") {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      s.setHours(0, 0, 0, 0);
      return { start: s.toISOString(), end: now.toISOString() };
    }
    if (period === "month") {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: s.toISOString(), end: now.toISOString() };
    }
    if (period === "custom" && customStart && customEnd) {
      return { start: new Date(`${customStart}T00:00:00`).toISOString(), end: new Date(`${customEnd}T23:59:59`).toISOString() };
    }
    return {};
  }, [period, customStart, customEnd]);

  // Staff list for the assignee picker (fetched once).
  useEffect(() => {
    let cancelled = false;
    admin
      .users({ limit: 200 })
      .then((r) => {
        if (cancelled) return;
        setStaff(r.items.filter((u) => STAFF_ROLES.includes(u.role)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    cases
      .list({
        status: status || undefined,
        priority: priority || undefined,
        assigned_to_me: assignedToMe || undefined,
        assignee: !assignedToMe && assignee ? assignee : undefined,
        date_basis: period !== "all" ? dateBasis : undefined,
        start: range.start,
        end: range.end,
        sort,
        q: debouncedQ || undefined,
        limit: 200,
      })
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
        setTotal(r.total);
        setByStatus(r.by_status);
        setError(null);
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
  }, [status, priority, assignedToMe, assignee, dateBasis, period, range, sort, debouncedQ, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const onSaved = (updated: CaseDTO) => {
    setSelected(updated);
    setItems((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    reload();
  };

  const columns: DataTableColumn<CaseDTO>[] = [
    {
      key: "title",
      header: "Case",
      render: (c) => (
        <div className="flex items-center gap-3 min-w-0">
          <span className="block h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_DOT[c.status] }} />
          <div className="min-w-0">
            <div className="font-medium text-text truncate">{c.title}</div>
            <div className="text-xs text-text-muted truncate">
              {c.subject_user_name ?? "Unknown subject"}
              {c.subject_user_email ? ` · ${c.subject_user_email}` : ""}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (c) => <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>,
    },
    {
      key: "priority",
      header: "Priority",
      render: (c) => <Badge tone={PRIORITY_TONE[c.priority]}>{c.priority}</Badge>,
    },
    {
      key: "assigned",
      header: "Assignee",
      render: (c) => (
        <span className="text-xs text-text-secondary truncate">{c.assigned_to_email ?? "unassigned"}</span>
      ),
    },
    {
      key: "opened",
      header: "Opened",
      render: (c) => <span className="text-xs text-text-muted">{formatRelative(c.created_at)}</span>,
    },
    {
      key: "chevron",
      header: "",
      align: "right",
      render: () => (
        <span className="text-text-muted">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Case Files"
        subtitle={`${total} investigation${total === 1 ? "" : "s"} across the platform.`}
        action={
          canEdit ? (
            <button
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-[#0B1220] transition hover:brightness-110"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              New case
            </button>
          ) : undefined
        }
      />

      {/* Status KPIs — click to filter */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {STATUSES.map((s, i) => (
          <StatusKpi
            key={s}
            label={STATUS_LABEL[s]}
            count={byStatus[s]}
            color={STATUS_DOT[s]}
            active={status === s}
            index={i}
            onClick={() => setStatus((cur) => (cur === s ? "" : s))}
          />
        ))}
      </div>

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-col gap-3 px-5 py-4 border-b border-border">
          {/* Row 1 — search, priority, assigned to me */}
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search case title or summary…"
              className="h-10 min-w-[220px] flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Priority</span>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
                <button
                  onClick={() => setPriority("")}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition ${
                    priority === "" ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                  }`}
                >
                  all
                </button>
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    onClick={() => setPriority((cur) => (cur === p ? "" : p))}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition ${
                      priority === p ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-text-secondary select-none">
              <input
                type="checkbox"
                checked={assignedToMe}
                onChange={(e) => {
                  setAssignedToMe(e.target.checked);
                  if (e.target.checked) setAssignee("");
                }}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              Assigned to me
            </label>
          </div>

          {/* Row 2 — period, date basis, assignee, sort */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Period</span>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
                {(["all", "today", "week", "month", "custom"] as PeriodKey[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      period === p ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                    }`}
                  >
                    {p === "all" ? "All time" : p === "today" ? "Today" : p === "week" ? "7 days" : p === "month" ? "This month" : "Custom"}
                  </button>
                ))}
              </div>
            </div>

            {period === "custom" && (
              <div className="flex items-center gap-1">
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

            {period !== "all" && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">By</span>
                <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
                  {DATE_BASIS_OPTS.map((o) => (
                    <button
                      key={o.value}
                      onClick={() => setDateBasis(o.value)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        dateBasis === o.value ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Assignee</span>
              <select
                value={assignedToMe ? "" : assignee}
                disabled={assignedToMe}
                onChange={(e) => setAssignee(e.target.value)}
                style={{ colorScheme: "dark" }}
                className="h-8 max-w-[180px] rounded-lg border border-border bg-bg-elevated px-2 text-xs font-semibold text-text outline-none focus:border-primary disabled:opacity-50"
              >
                <option value="">Anyone</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Sort</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                style={{ colorScheme: "dark" }}
                className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs font-semibold text-text outline-none focus:border-primary"
              >
                {SORT_OPTS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {error && (
          <div className="px-5 py-2 border-b border-border bg-danger-soft text-danger text-sm">{error}</div>
        )}

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(c) => c.id}
          onRowClick={(c) => setSelected(c)}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<FolderIcon />}
              title={status || priority || debouncedQ ? "No cases match" : "No cases yet"}
              description={
                status || priority || debouncedQ
                  ? "Try clearing the filters or search."
                  : "Cases get opened from the Alerts page when an analyst escalates, or with New case."
              }
            />
          }
        />
      </MotionCard>

      <AnimatePresence>
        {selected && (
          <CaseDrawer
            key={selected.id}
            initial={selected}
            canEdit={canEdit}
            onClose={() => setSelected(null)}
            onSaved={onSaved}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {createOpen && (
          <CreateCaseModal
            onClose={() => setCreateOpen(false)}
            onCreated={(c) => {
              setCreateOpen(false);
              reload();
              setSelected(c);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Status KPI tile ────────────────────────────────────────────────────────

function StatusKpi({
  label,
  count,
  color,
  active,
  index,
  onClick,
}: {
  label: string;
  count: number;
  color: string;
  active: boolean;
  index: number;
  onClick: () => void;
}) {
  return (
    <motion.button
      onClick={onClick}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, type: "spring", stiffness: 220, damping: 22 }}
      className={`text-left rounded-xl border p-4 transition ${
        active ? "border-primary bg-primary/5" : "border-border bg-surface-elevated/60 hover:border-primary/40"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="block h-2 w-2 rounded-full" style={{ background: color }} />
        <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</span>
      </div>
      <div className="mt-1 text-2xl font-extrabold num-tabular text-text">{count}</div>
    </motion.button>
  );
}

// ─── Case detail drawer ─────────────────────────────────────────────────────

function CaseDrawer({
  initial,
  canEdit,
  onClose,
  onSaved,
}: {
  initial: CaseDTO;
  canEdit: boolean;
  onClose: () => void;
  onSaved: (c: CaseDTO) => void;
}) {
  const [c, setC] = useState<CaseDTO>(initial);
  const [summaryDraft, setSummaryDraft] = useState(initial.summary ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const patch = async (body: Parameters<typeof cases.update>[1]) => {
    setBusy(true);
    setErr(null);
    try {
      const updated = await cases.update(c.id, body);
      setC(updated);
      onSaved(updated);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const summaryDirty = (summaryDraft.trim() || null) !== (c.summary ?? null);

  return (
    <>
      <motion.div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        className="fixed right-0 top-0 z-50 h-full w-full max-w-xl overflow-y-auto border-l border-border bg-surface shadow-elevated"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-surface/95 backdrop-blur px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
              <Badge tone={PRIORITY_TONE[c.priority]}>{c.priority}</Badge>
            </div>
            <h2 className="mt-2 text-lg font-bold text-text">{c.title}</h2>
            <p className="text-xs text-text-muted">Case #{c.id.slice(0, 8).toUpperCase()}</p>
          </div>
          <button
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg border border-border text-text-muted hover:text-text"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-5 p-5">
          {err && (
            <div className="rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-sm text-danger">{err}</div>
          )}

          {/* Subject */}
          <section>
            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">Subject</h3>
            <div className="flex items-center gap-3 rounded-lg border border-border bg-bg-elevated/40 p-3">
              <div className="grid h-9 w-9 place-items-center rounded-full border border-secondary/40 bg-secondary/30 text-sm font-bold text-secondary">
                {(c.subject_user_name ?? "?").slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-medium text-text truncate">{c.subject_user_name ?? "Unknown subject"}</div>
                <div className="text-xs text-text-muted truncate">{c.subject_user_email ?? "—"}</div>
              </div>
              <Link
                href={`/users/${c.subject_user_id}`}
                className="ml-auto whitespace-nowrap rounded-md border border-border px-2.5 py-1 text-xs font-semibold text-text-secondary hover:border-primary hover:text-text"
              >
                Open profile →
              </Link>
            </div>
          </section>

          {/* Workflow */}
          <section>
            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">Workflow</h3>
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                {TRANSITIONS[c.status].map((next) => (
                  <button
                    key={next}
                    onClick={() => patch({ status: next })}
                    disabled={busy}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                      next === "closed"
                        ? "bg-success text-[#0B1220] hover:brightness-110"
                        : next === "escalated"
                          ? "bg-danger text-white hover:brightness-110"
                          : "border border-border text-text-secondary hover:border-primary hover:text-text"
                    }`}
                  >
                    {TRANSITION_LABEL[next]}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-text-muted">You have read-only access to cases.</p>
            )}
          </section>

          {/* Priority */}
          <section>
            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">Priority</h3>
            {canEdit ? (
              <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1 w-fit">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    onClick={() => p !== c.priority && patch({ priority: p })}
                    disabled={busy}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition disabled:opacity-50 ${
                      c.priority === p ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            ) : (
              <Badge tone={PRIORITY_TONE[c.priority]}>{c.priority}</Badge>
            )}
          </section>

          {/* Summary */}
          <section>
            <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">Summary</h3>
            {canEdit ? (
              <>
                <textarea
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  rows={4}
                  placeholder="Investigation notes…"
                  className="w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
                />
                {summaryDirty && (
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => patch({ summary: summaryDraft.trim() })}
                      disabled={busy}
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-[#0B1220] transition hover:brightness-110 disabled:opacity-50"
                    >
                      Save notes
                    </button>
                    <button
                      onClick={() => setSummaryDraft(c.summary ?? "")}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-secondary hover:text-text"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-text-secondary whitespace-pre-wrap">{c.summary || "No summary recorded."}</p>
            )}
          </section>

          {/* Links */}
          {(c.related_alert_id || c.related_transaction_id) && (
            <section>
              <h3 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">Linked records</h3>
              <div className="space-y-1.5 text-sm">
                {c.related_alert_id && (
                  <Link href={`/alerts/${c.related_alert_id}`} className="block text-primary hover:underline">
                    Alert #{c.related_alert_id.slice(0, 8).toUpperCase()} →
                  </Link>
                )}
                {c.related_transaction_id && (
                  <div className="font-mono text-xs text-text-secondary">
                    Txn #{c.related_transaction_id.slice(0, 8).toUpperCase()}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Meta */}
          <section className="grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
            <Meta label="Opened by" value={c.opened_by_email ?? "—"} />
            <Meta label="Assignee" value={c.assigned_to_email ?? "unassigned"} />
            <Meta label="Opened" value={formatRelative(c.created_at)} />
            <Meta label="Last updated" value={formatRelative(c.updated_at)} />
            {c.closed_at && <Meta label="Closed" value={formatRelative(c.closed_at)} />}
          </section>
        </div>
      </motion.aside>
    </>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</div>
      <div className="mt-0.5 text-text truncate">{value}</div>
    </div>
  );
}

// ─── Create case modal ──────────────────────────────────────────────────────

function CreateCaseModal({ onClose, onCreated }: { onClose: () => void; onCreated: (c: CaseDTO) => void }) {
  const [subjectQ, setSubjectQ] = useState("");
  const [results, setResults] = useState<AdminUser[]>([]);
  const [subject, setSubject] = useState<AdminUser | null>(null);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [priority, setPriority] = useState<CasePriority>("medium");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (subject) return;
    let cancelled = false;
    const id = setTimeout(() => {
      admin
        .users({ q: subjectQ, role: "user", limit: 6 })
        .then((r) => !cancelled && setResults(r.items))
        .catch(() => !cancelled && setResults([]));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [subjectQ, subject]);

  const submit = async () => {
    if (!subject || !title.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const created = await cases.create({
        subject_user_id: subject.id,
        title: title.trim(),
        summary: summary.trim() || undefined,
        priority,
      });
      onCreated(created);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to create case");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <motion.div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <div className="fixed inset-0 z-50 grid place-items-center p-4">
        <motion.div
          className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-surface shadow-elevated"
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ type: "spring", stiffness: 320, damping: 30 }}
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="text-base font-bold text-text">Open a new case</h2>
            <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg border border-border text-text-muted hover:text-text">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="space-y-4 p-5">
            {err && <div className="rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-sm text-danger">{err}</div>}

            {/* Subject */}
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-text-muted">Subject subscriber</label>
              {subject ? (
                <div className="flex items-center gap-3 rounded-lg border border-primary/40 bg-primary/5 p-3">
                  <div className="min-w-0">
                    <div className="font-medium text-text truncate">{subject.full_name}</div>
                    <div className="text-xs text-text-muted truncate">{subject.phone ?? subject.email ?? "—"}</div>
                  </div>
                  <button
                    onClick={() => {
                      setSubject(null);
                      setSubjectQ("");
                    }}
                    className="ml-auto text-xs font-semibold text-primary hover:underline"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <>
                  <input
                    value={subjectQ}
                    onChange={(e) => setSubjectQ(e.target.value)}
                    placeholder="Search subscriber by name or phone…"
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
                  />
                  {results.length > 0 && (
                    <ul className="mt-1.5 max-h-44 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                      {results.map((u) => (
                        <li key={u.id}>
                          <button
                            onClick={() => setSubject(u)}
                            className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-bg-elevated"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-text truncate">{u.full_name}</div>
                              <div className="text-xs text-text-muted truncate">{u.phone ?? u.email ?? "—"}</div>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>

            {/* Title */}
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-text-muted">Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Structuring: repeated sub-threshold transfers"
                className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
              />
            </div>

            {/* Summary */}
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-text-muted">Summary (optional)</label>
              <textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={3}
                placeholder="What triggered this case?"
                className="w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
              />
            </div>

            {/* Priority */}
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-text-muted">Priority</label>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1 w-fit">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    onClick={() => setPriority(p)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition ${
                      priority === p ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
            <button onClick={onClose} className="rounded-lg border border-border px-3.5 py-2 text-sm font-semibold text-text-secondary hover:text-text">
              Cancel
            </button>
            <button
              onClick={submit}
              disabled={busy || !subject || !title.trim()}
              className="rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-[#0B1220] transition hover:brightness-110 disabled:opacity-50"
            >
              {busy ? "Opening…" : "Open case"}
            </button>
          </div>
        </motion.div>
      </div>
    </>
  );
}
