"use client";

import { useEffect, useState } from "react";

import { admin, formatRelative, type AdminLoginEvent } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { Badge, StatusBadge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

const STATUS_OPTS = ["", "success", "failure", "blocked"] as const;

function KeyIcon() {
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
      <circle cx="7.5" cy="15.5" r="3.5" />
      <path d="m21 2-9.6 9.6" />
      <path d="m15.5 7.5 3 3L22 7l-3-3" />
    </svg>
  );
}

export default function LoginEventsPage() {
  const [status, setStatus] = useState<string>("");
  const [items, setItems] = useState<AdminLoginEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    admin
      .loginEvents({ status, limit: 200 })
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

  const columns: DataTableColumn<AdminLoginEvent>[] = [
    {
      key: "when",
      header: "When",
      render: (e) => (
        <span className="text-xs text-text-muted">{formatRelative(e.created_at)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (e) => <StatusBadge status={e.status} />,
    },
    {
      key: "account",
      header: "Account",
      render: (e) => (
        <span className="text-text">
          {e.user_email ?? e.email_attempted ?? "—"}
        </span>
      ),
    },
    {
      key: "device",
      header: "Device",
      render: (e) =>
        e.device_name ? (
          <div>
            <div className="text-text">{e.device_name}</div>
            {e.platform && (
              <div className="text-xs text-text-muted">{e.platform}</div>
            )}
          </div>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
    {
      key: "ip",
      header: "IP",
      render: (e) => (
        <span className="font-mono text-xs text-text-secondary">
          {e.ip_address ?? "—"}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      render: (e) =>
        e.reason ? (
          <Badge tone="muted">{e.reason}</Badge>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Login events"
        subtitle={`${total} sign-in attempts across all users. Filter for incident review.`}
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
                const display = o === "" ? "all" : o;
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
          rowKey={(e) => e.id}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<KeyIcon />}
              title="No login events recorded"
              description="As soon as someone signs in, the attempt logs here."
            />
          }
        />
      </MotionCard>
    </div>
  );
}
