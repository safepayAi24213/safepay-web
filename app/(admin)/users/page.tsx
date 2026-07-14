"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { admin, formatRelative, type AdminUser } from "@/lib/api";
import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

const STATUS_FILTERS = ["", "pending_review", "approved", "rejected"] as const;
const ACCOUNT_FILTERS = ["", "active", "suspended"] as const;
const SORT_OPTIONS = [
  { value: "joined:desc", label: "Newest first" },
  { value: "joined:asc", label: "Oldest first" },
  { value: "name:asc", label: "Name A–Z" },
  { value: "name:desc", label: "Name Z–A" },
  { value: "status:asc", label: "Review status" },
] as const;

function UsersEmptyIcon() {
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
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export default function UsersPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [account, setAccount] = useState<string>("");
  const [sort, setSort] = useState<string>("joined:desc");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const PAGE_SIZE = 20;

  useEffect(() => {
    const id = setTimeout(() => {
      setLoading(true);
      setDebouncedQ(q);
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    admin
      .users({
        q: debouncedQ,
        role: "user", // Subscribers page — mobile customers only, never staff.
        registration_status: statusFilter || undefined,
        is_active: account === "" ? undefined : account === "active",
        sort: sort.split(":")[0],
        order: sort.split(":")[1],
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      })
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
        setTotal(r.total);
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQ, statusFilter, account, sort, page]);

  const columns: DataTableColumn<AdminUser>[] = [
    {
      key: "user",
      header: "User",
      render: (u) => (
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-secondary/30 text-secondary text-sm font-bold border border-secondary/40">
            {u.full_name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <div className="font-medium text-text">{u.full_name}</div>
            <div className="font-mono text-xs text-text-muted">{u.phone ?? "—"}</div>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => {
        const reg = u.registration_status || "approved";
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              tone={
                reg === "approved" ? "success" : reg === "pending_review" ? "warning" : "danger"
              }
            >
              {reg === "pending_review" ? "pending" : reg}
            </Badge>
            {!u.is_active && <Badge tone="danger">suspended</Badge>}
            {u.is_verified && u.is_active && reg === "approved" && (
              <span title="KYC verified" className="text-success">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "joined",
      header: "Joined",
      render: (u) => (
        <span className="text-xs text-text-muted">{formatRelative(u.created_at)}</span>
      ),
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
    <div className="relative min-h-screen">
      <PageHeader title="Subscribers" subtitle={`${total} mobile ${total === 1 ? "subscriber" : "subscribers"}.`} />

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-col gap-3 px-5 py-4 border-b border-border bg-bg-elevated/20">
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
            placeholder="Search name or phone…"
            className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
          />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <FilterPills
              label="Review status"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(0);
              }}
              options={STATUS_FILTERS}
            />
            <FilterPills
              label="Account"
              value={account}
              onChange={(v) => {
                setAccount(v);
                setPage(0);
              }}
              options={ACCOUNT_FILTERS}
            />
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Sort
              </span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(0);
                }}
                style={{ colorScheme: "dark" }}
                className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs font-semibold text-text outline-none focus:border-primary"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(u) => u.id}
          onRowClick={(u) => router.push(`/users/${u.id}`)}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<UsersEmptyIcon />}
              title="No subscribers match"
              description="Try clearing the search or switching filters."
            />
          }
        />

        {total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
            <span className="text-xs text-text-muted">
              {total === 0 ? 0 : page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of{" "}
              <span className="font-semibold text-text">{total}</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-secondary transition hover:text-text disabled:opacity-40"
              >
                ← Prev
              </button>
              <span className="text-xs text-text-muted">
                Page {page + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
              </span>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={(page + 1) * PAGE_SIZE >= total}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-secondary transition hover:text-text disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </MotionCard>
    </div>
  );
}

function FilterPills({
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
      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</span>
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
