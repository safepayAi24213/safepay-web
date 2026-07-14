"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { admin, formatRelative, type AdminLoginEvent } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Badge, StatusBadge } from "@/components/badge";

function KeyIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="7.5" cy="15.5" r="3.5" />
      <path d="m21 2-9.6 9.6" />
      <path d="m15.5 7.5 3 3L22 7l-3-3" />
    </svg>
  );
}

export default function GlobalLoginsPage() {
  const [items, setItems] = useState<AdminLoginEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [emailSearch, setEmailSearch] = useState("");
  const [ipSearch, setIpSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLoginEvents = useCallback(() => {
    setLoading(true);
    setError(null);
    admin
      .loginEvents({ status: statusFilter, limit: 250 }) // increase limit slightly to support better client-side search
      .then((r) => {
        setItems(r.items);
        setTotal(r.total);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load login events");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [statusFilter]);

  useEffect(() => {
    loadLoginEvents();
  }, [loadLoginEvents]);

  // Client-side search filters
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const email = (item.user_email ?? item.email_attempted ?? "").toLowerCase();
      const ip = (item.ip_address ?? "").toLowerCase();
      
      const matchesEmail = email.includes(emailSearch.toLowerCase().trim());
      const matchesIp = ip.includes(ipSearch.toLowerCase().trim());
      
      return matchesEmail && matchesIp;
    });
  }, [items, emailSearch, ipSearch]);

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
        <span className="text-text font-medium">
          {e.user_email ?? e.email_attempted ?? "—"}
        </span>
      ),
    },
    {
      key: "device",
      header: "Device / Platform",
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
      header: "IP Address",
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

  const hasActiveFilters = statusFilter || emailSearch || ipSearch;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="System & Performance"
          subtitle="Global Logins"
        />
        <button
          onClick={loadLoginEvents}
          disabled={loading}
          className="h-10 px-4 rounded-lg border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text transition active:scale-98 disabled:opacity-50 cursor-pointer inline-flex items-center gap-2"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
          </svg>
          Refresh
        </button>
      </div>

      <MotionCard index={0} interactive={false} className="overflow-hidden border border-border/85 shadow-soft">
        {/* Filters Panel */}
        <div className="flex flex-wrap items-center gap-4 px-5 py-4 border-b border-border bg-surface/30">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
              Status
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-border bg-bg p-1">
              {["", "success", "failure", "blocked"].map((o) => {
                const active = statusFilter === o;
                const display = o === "" ? "all" : o;
                return (
                  <button
                    key={o || "all"}
                    onClick={() => setStatusFilter(o)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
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

          <div className="h-5 w-px bg-border/60 hidden md:block shrink-0" />

          {/* Email Filter */}
          <div className="flex-1 min-w-[200px] relative">
            <input
              type="text"
              value={emailSearch}
              onChange={(e) => setEmailSearch(e.target.value)}
              placeholder="Search by account email..."
              className="w-full h-9 rounded-lg border border-border bg-bg px-3 text-xs text-text outline-none placeholder:text-text-muted/65 focus:border-primary transition"
            />
          </div>

          {/* IP Filter */}
          <div className="flex-1 min-w-[150px] relative">
            <input
              type="text"
              value={ipSearch}
              onChange={(e) => setIpSearch(e.target.value)}
              placeholder="Search by IP address..."
              className="w-full h-9 rounded-lg border border-border bg-bg px-3 text-xs text-text outline-none placeholder:text-text-muted/65 focus:border-primary transition"
            />
          </div>

          {hasActiveFilters && (
            <button
              onClick={() => {
                setStatusFilter("");
                setEmailSearch("");
                setIpSearch("");
              }}
              className="text-[10px] font-semibold px-2.5 h-9 rounded-lg border border-border bg-surface hover:border-primary/40 text-text-secondary hover:text-text transition cursor-pointer shrink-0"
            >
              Clear Filters
            </button>
          )}

          {/* Filter Status Badge */}
          {hasActiveFilters && (
            <div className="text-[10px] text-text-muted font-mono shrink-0 ml-auto">
              Found {filteredItems.length} of {total} events
            </div>
          )}
        </div>

        {error && (
          <div className="px-5 py-2 border-b border-border bg-danger-soft text-danger text-sm">
            {error}
          </div>
        )}

        <DataTable
          rows={filteredItems}
          columns={columns}
          rowKey={(e) => e.id}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<KeyIcon />}
              title="No login events match"
              description="Security authentication attempts from staff or subscribers matching these filters will appear here."
            />
          }
        />
      </MotionCard>
    </div>
  );
}
