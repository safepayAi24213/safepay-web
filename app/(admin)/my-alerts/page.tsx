"use client";

import { useEffect, useMemo, useState } from "react";

import { admin, formatRelative, type AdminAlert } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge, RiskBadge, StatusBadge } from "@/components/badge";

const STATUS_OPTS = ["", "pending", "confirmed", "reported", "auto_blocked"] as const;

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

// SLA bucket — how long since the alert was raised
function sla(createdAt: string) {
  const ms = Date.now() - new Date(createdAt).getTime();
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 4) return { label: "fresh", tone: "success" as const };
  if (hours < 24) return { label: "today", tone: "primary" as const };
  if (hours < 72) return { label: "aging", tone: "warning" as const };
  return { label: "stale", tone: "danger" as const };
}

export default function MyAlertsPage() {
  const [status, setStatus] = useState<string>("pending");
  const [items, setItems] = useState<AdminAlert[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    admin
      .alerts({ status, mine: true, limit: 200 })
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
        setTotal(r.total);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status]);

  const pendingCount = useMemo(
    () => items.filter((a) => a.status === "pending").length,
    [items],
  );

  const columns: DataTableColumn<AdminAlert>[] = [
    {
      key: "when",
      header: "Raised",
      render: (a) => (
        <span className="text-xs text-text-muted">{formatRelative(a.created_at)}</span>
      ),
    },
    {
      key: "sla",
      header: "SLA",
      render: (a) => {
        const s = sla(a.created_at);
        return <Badge tone={s.tone}>{s.label}</Badge>;
      },
    },
    {
      key: "risk",
      header: "Risk",
      render: (a) => (
        <div className="flex items-center gap-2">
          <RiskBadge level={a.level} />
          <span className="text-xs font-mono text-text-muted num-tabular">
            {parseFloat(a.score).toFixed(0)}
          </span>
        </div>
      ),
    },
    {
      key: "summary",
      header: "Summary",
      render: (a) => <span className="text-text">{a.summary}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (a) => <StatusBadge status={a.status} />,
    },
  ];

  return (
    <div>
      <PageHeader
        title="My Alerts"
        subtitle={`${total} alerts in your queue · ${pendingCount} pending action.`}
      />

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-border">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Status
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
              {STATUS_OPTS.map((o) => {
                const active = status === o;
                const display = o === "" ? "all" : o.replace(/_/g, " ");
                return (
                  <button
                    key={o || "all"}
                    onClick={() => setStatus(o)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition ${
                      active
                        ? "bg-primary text-[#0B1220]"
                        : "text-text-secondary hover:text-text"
                    }`}
                  >
                    {display}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(a) => a.id}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<BellIcon />}
              title="Nothing in your queue"
              description={
                status === "pending"
                  ? "You're caught up. New alerts assigned to you will appear here."
                  : "Switch tabs to see alerts in other states."
              }
            />
          }
        />
      </MotionCard>
    </div>
  );
}
