"use client";

import { useEffect, useMemo, useState } from "react";

import { admin, formatRWF, formatRelative, type AdminTransaction } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { RiskBadge, StatusBadge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

const RISK_FILTERS = ["", "low", "medium", "high", "blocked"] as const;
const STATUS_FILTERS = ["", "pending", "completed", "blocked", "failed"] as const;

function TransactionEmptyIcon() {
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
      <path d="M3 12h18" />
      <path d="M3 6h18" />
      <path d="M3 18h12" />
      <circle cx="19" cy="19" r="2" />
    </svg>
  );
}

export default function TransactionsPage() {
  const [q, setQ] = useState("");
  const [risk, setRisk] = useState<string>("");
  const [statusF, setStatusF] = useState<string>("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [items, setItems] = useState<AdminTransaction[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [debouncedQ, setDebouncedQ] = useState("");

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;

    if (from && to && from > to) {
      const errTimer = setTimeout(() => {
        if (!cancelled) {
          setItems([]);
          setTotal(0);
          setLoading(false);
        }
      }, 0);
      return () => {
        cancelled = true;
        clearTimeout(errTimer);
      };
    }

    // Set loading asynchronously to avoid synchronous setState in effect warning
    const timer = setTimeout(() => {
      if (!cancelled) setLoading(true);
    }, 0);

    admin
      .transactions({
        q: debouncedQ,
        risk_level: risk,
        status: statusF,
        date_from: from || undefined,
        date_to: to || undefined,
        limit: 100,
      })
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
        setTotal(r.total);
      })
      .finally(() => {
        if (!cancelled) {
          clearTimeout(timer);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [debouncedQ, risk, statusF, from, to]);

  const columns: DataTableColumn<AdminTransaction>[] = [
    {
      key: "reference",
      header: "Reference",
      render: (t) => (
        <span className="font-mono text-xs text-text-secondary">{t.reference}</span>
      ),
    },
    {
      key: "sender",
      header: "Sender",
      render: (t) => <span className="text-text">{t.sender_name ?? "—"}</span>,
    },
    {
      key: "recipient",
      header: "Recipient",
      render: (t) => (
        <div className="text-text">
          <div className="truncate">{t.recipient_name}</div>
          <div className="text-xs text-text-muted">{t.recipient_phone}</div>
        </div>
      ),
    },
    {
      key: "source",
      header: "Source",
      render: (t) => (
        <span className="text-xs text-text-secondary">{t.source}</span>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      numeric: true,
      render: (t) => (
        <span className="font-semibold text-text">
          RWF {formatRWF(t.total, { hideSign: true })}
        </span>
      ),
    },
    {
      key: "risk",
      header: "Risk",
      render: (t) => (
        <div className="flex items-center gap-2">
          <RiskBadge level={t.risk_level} />
          {t.risk_score && (
            <span className="text-xs font-mono text-text-muted">
              {parseFloat(t.risk_score).toFixed(0)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (t) => <StatusBadge status={t.status} />,
    },
    {
      key: "when",
      header: "When",
      render: (t) => (
        <span className="text-xs text-text-muted">{formatRelative(t.created_at)}</span>
      ),
    },
  ];
  function handleExportCSV() {
    if (items.length === 0) return;

    const headers = [
      "Reference",
      "Sender Name",
      "Recipient Name",
      "Recipient Phone",
      "Source",
      "Amount Total",
      "Risk Level",
      "Risk Score",
      "Status",
      "Created At"
    ];

    const rows = items.map((t) => [
      t.reference,
      t.sender_name ?? "—",
      t.recipient_name,
      t.recipient_phone,
      t.source,
      t.total,
      t.risk_level ?? "—",
      t.risk_score ? parseFloat(t.risk_score).toFixed(0) : "—",
      t.status,
      t.created_at
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) =>
        row
          .map((value) => {
            const strValue = String(value);
            if (strValue.includes(",") || strValue.includes('"') || strValue.includes("\n")) {
              return `"${strValue.replace(/"/g, '""')}"`;
            }
            return strValue;
          })
          .join(",")
      )
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    
    const dateStamp = new Date().toISOString().split("T")[0];
    const statusPart = statusF ? `_${statusF}` : "";
    const filename = `safepay_transactions_report${statusPart}_${dateStamp}.csv`;

    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle={`${total} total · filter, search, drill into any reference.`}
        action={
          <button
            onClick={handleExportCSV}
            disabled={items.length === 0}
            className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-[#0B1220] transition hover:bg-primary-deep disabled:opacity-50"
          >
            Export CSV
          </button>
        }
      />

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 px-5 py-4 border-b border-border">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search recipient, phone, reference…"
            className="h-10 min-w-[260px] flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
          />
          <Pills label="Risk" value={risk} onChange={setRisk} options={RISK_FILTERS} />
          <Pills label="Status" value={statusF} onChange={setStatusF} options={STATUS_FILTERS} />
          
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              From
            </span>
            <input
              type="date"
              value={from}
              max={to || todayStr}
              onChange={(e) => setFrom(e.target.value)}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              To
            </span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              max={todayStr}
              onChange={(e) => setTo(e.target.value)}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />
          </div>
          {(from || to) && (
            <button
              onClick={() => { setFrom(""); setTo(""); }}
              className="h-10 rounded-lg border border-border px-3 text-xs font-semibold text-text-secondary hover:text-text hover:bg-surface transition-colors"
            >
              Clear dates
            </button>
          )}
        </div>

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(t) => t.id}
          loading={loading && items.length === 0}
          empty={
            from && to && from > to ? (
              <EmptyState
                icon={<TransactionEmptyIcon />}
                title="Invalid date range"
                description="The start date (From) cannot be after the end date (To)."
              />
            ) : (
              <EmptyState
                icon={<TransactionEmptyIcon />}
                title="No matches"
                description="Try widening filters or clearing the search."
              />
            )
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
          const display = o === "" ? "all" : o;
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
