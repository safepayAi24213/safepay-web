"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { admin, formatRelative, type AdminAlert } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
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

export default function AlertsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [items, setItems] = useState<AdminAlert[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    admin
      .alerts({ status, level, limit: 100 })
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
  }, [status, level]);

  const columns: DataTableColumn<AdminAlert>[] = [
    {
      key: "level",
      header: "Level",
      render: (a) => <RiskBadge level={a.level} />,
    },
    {
      key: "summary",
      header: "Alert",
      render: (a) => (
        <div className="min-w-0">
          <div className="text-sm text-text font-semibold truncate">{a.summary}</div>
          <div className="mt-0.5 text-xs text-text-muted truncate">
            {a.user_email ?? "unknown user"}
          </div>
        </div>
      ),
    },
    {
      key: "score",
      header: "Score",
      align: "right",
      numeric: true,
      render: (a) => (
        <span className="text-text">{parseFloat(a.score).toFixed(0)}</span>
      ),
    },
    {
      key: "confidence",
      header: "Confidence",
      align: "right",
      numeric: true,
      render: (a) => (
        <span className="text-text-secondary">
          {Math.round(parseFloat(a.confidence) * 100)}%
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (a) => <StatusBadge status={a.status} />,
    },
    {
      key: "when",
      header: "When",
      render: (a) => (
        <span className="text-xs text-text-muted">{formatRelative(a.created_at)}</span>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Fraud alerts"
        subtitle={`${total} alerts recorded · review and resolve.`}
      />

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-border">
          <Pills label="Status" value={status} onChange={setStatus} options={STATUS_OPTS} />
          <Pills label="Level" value={level} onChange={setLevel} options={LEVEL_OPTS} />
        </div>

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(a) => a.id}
          onRowClick={(a) => router.push(`/alerts/${a.id}`)}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<ShieldIcon />}
              title="No alerts in this view yet"
              description="As soon as we flag a risky transaction it shows up here."
            />
          }
        />
      </MotionCard>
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
      <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
        {options.map((o) => {
          const active = value === o;
          const display = o === "" ? "all" : o.replace(/_/g, " ");
          return (
            <button
              key={o || "all"}
              onClick={() => onChange(o)}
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
  );
}
