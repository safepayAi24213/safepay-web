"use client";

import { useEffect, useMemo, useState } from "react";

import {
  cases,
  formatRelative,
  type CaseDTO,
  type CasePriority,
  type CaseStatus,
} from "@/lib/api";
import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

const STATUS_OPTS: { value: "" | CaseStatus; label: string }[] = [
  { value: "", label: "all" },
  { value: "open", label: "open" },
  { value: "under_review", label: "under review" },
  { value: "escalated", label: "escalated" },
  { value: "closed", label: "closed" },
];

const PRIORITY_TONE: Record<CasePriority, "muted" | "primary" | "warning" | "danger" | "critical"> = {
  low: "muted",
  medium: "primary",
  high: "warning",
  critical: "critical",
};

const STATUS_TONE: Record<CaseStatus, "primary" | "warning" | "danger" | "success"> = {
  open: "primary",
  under_review: "warning",
  escalated: "danger",
  closed: "success",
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
  const [status, setStatus] = useState<string>("");
  const [assignedToMe, setAssignedToMe] = useState(false);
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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    cases
      .list({
        status: (status as CaseStatus) || undefined,
        assigned_to_me: assignedToMe || undefined,
        q: debouncedQ || undefined,
        limit: 200,
      })
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
        setTotal(r.total);
        setByStatus(r.by_status);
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
  }, [status, assignedToMe, debouncedQ, reloadKey]);

  const advance = async (c: CaseDTO, next: CaseStatus) => {
    setBusyId(c.id);
    setError(null);
    try {
      await cases.update(c.id, { status: next });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update");
    } finally {
      setBusyId(null);
    }
  };

  // Pick a sensible "next" status for the inline workflow button.
  const nextStatus = (c: CaseDTO): { label: string; status: CaseStatus } | null => {
    switch (c.status) {
      case "open":
        return { label: "Start review", status: "under_review" };
      case "under_review":
        return { label: "Close", status: "closed" };
      case "escalated":
        return { label: "Close", status: "closed" };
      case "closed":
        return { label: "Reopen", status: "open" };
      default:
        return null;
    }
  };

  const summary = useMemo(
    () =>
      `${total} total · ${byStatus.open} open · ${byStatus.under_review} under review · ${byStatus.escalated} escalated`,
    [total, byStatus],
  );

  const columns: DataTableColumn<CaseDTO>[] = [
    {
      key: "title",
      header: "Case",
      render: (c) => (
        <div className="min-w-0">
          <div className="font-medium text-text truncate">{c.title}</div>
          <div className="text-xs text-text-muted truncate">
            {c.subject_user_name ?? "Unknown subject"} · {c.subject_user_email ?? "—"}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (c) => <Badge tone={STATUS_TONE[c.status]}>{c.status.replace("_", " ")}</Badge>,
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
        <span className="text-xs text-text-secondary truncate">
          {c.assigned_to_email ?? "unassigned"}
        </span>
      ),
    },
    {
      key: "opened",
      header: "Opened",
      render: (c) => (
        <span className="text-xs text-text-muted">{formatRelative(c.created_at)}</span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (c) => {
        const ns = nextStatus(c);
        if (!ns) return null;
        return (
          <button
            onClick={() => advance(c, ns.status)}
            disabled={busyId === c.id}
            className="px-2.5 py-1 rounded-md border border-border bg-surface text-[11px] font-semibold text-text-secondary hover:text-text hover:border-primary/40 transition disabled:opacity-50"
          >
            {ns.label}
          </button>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader title="Case Files" subtitle={summary} />

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-border">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search case title or summary…"
            className="h-10 min-w-[260px] flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
          />

          <label className="inline-flex items-center gap-2 text-xs text-text-secondary select-none">
            <input
              type="checkbox"
              checked={assignedToMe}
              onChange={(e) => setAssignedToMe(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            Assigned to me
          </label>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Status
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
              {STATUS_OPTS.map((o) => {
                const active = status === o.value;
                return (
                  <button
                    key={o.value || "all"}
                    onClick={() => setStatus(o.value)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition ${
                      active
                        ? "bg-primary text-[#0B1220]"
                        : "text-text-secondary hover:text-text"
                    }`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <div className="px-5 py-2 border-b border-border bg-danger-soft text-danger text-sm">
            {error}
          </div>
        )}

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(c) => c.id}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<FolderIcon />}
              title={status ? "No cases in this state" : "No cases yet"}
              description={
                status
                  ? "Switch tabs to see cases in other states."
                  : "Cases get opened from the Alerts page when an analyst escalates a flagged transaction."
              }
            />
          }
        />
      </MotionCard>
    </div>
  );
}
