"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import {
  admin,
  formatRWF,
  formatRelative,
  type AdminTransaction,
  type RiskExplanation,
} from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { RiskBadge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

export default function RiskScorePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-text-muted">Loading…</div>}>
      <RiskScoreInner />
    </Suspense>
  );
}

function RiskScoreInner() {
  const params = useSearchParams();
  const presetTxn = params.get("txn");

  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [rows, setRows] = useState<AdminTransaction[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(presetTxn);
  const [exp, setExp] = useState<RiskExplanation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  // Recent / searched transactions to pick from.
  useEffect(() => {
    let cancelled = false;
    admin
      .transactions({ q: debouncedQ, limit: 25 })
      .then((r) => {
        if (!cancelled) setRows(r.items);
      })
      .catch(() => {
        if (!cancelled) setRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQ]);

  // Explanation for the selected transaction.
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    admin
      .riskExplain(selectedId)
      .then((d) => {
        if (!cancelled) {
          setExp(d);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to score");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const columns: DataTableColumn<AdminTransaction>[] = [
    {
      key: "recipient",
      header: "Transaction",
      render: (t) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-text">{t.recipient_name}</div>
          <div className="truncate text-xs text-text-muted">{t.reference}</div>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      numeric: true,
      render: (t) => (
        <span className="tabular-nums text-text">RWF {formatRWF(t.amount, { hideSign: true })}</span>
      ),
    },
    { key: "level", header: "Verdict", render: (t) => <RiskBadge level={t.risk_level} /> },
    {
      key: "when",
      header: "When",
      render: (t) => <span className="text-xs text-text-muted">{formatRelative(t.created_at)}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Risk Score Explanation"
        subtitle="Transparent feature attributions for any scored transaction — which signals drove the verdict and by how much."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Picker */}
        <MotionCard index={0} interactive={false} className="overflow-hidden lg:col-span-1">
          <div className="border-b border-border p-4">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search recipient or reference…"
              className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />
          </div>
          <DataTable
            rows={rows}
            columns={columns.slice(0, 3)}
            rowKey={(t) => t.id}
            onRowClick={(t) => {
              setSelectedId(t.id);
              setLoading(true);
            }}
            empty={<EmptyState title="No transactions" description="Try a different search." />}
          />
        </MotionCard>

        {/* Explanation */}
        <div className="lg:col-span-2">
          {!selectedId ? (
            <MotionCard index={1} interactive={false} className="p-10">
              <EmptyState
                title="Pick a transaction"
                description="Select one on the left to see exactly how SafePay AI scored it."
              />
            </MotionCard>
          ) : loading && !exp ? (
            <div className="p-8 text-sm text-text-muted">Scoring…</div>
          ) : error ? (
            <MotionCard index={1} interactive={false} className="p-8">
              <p className="text-danger">{error}</p>
            </MotionCard>
          ) : exp ? (
            <Explanation exp={exp} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Explanation({ exp }: { exp: RiskExplanation }) {
  const totalWeight = Math.max(1, exp.signals.reduce((s, x) => s + Math.abs(x.weight), 0));
  const maxWeight = Math.max(1, ...exp.signals.map((s) => Math.abs(s.weight)));
  const verdictColor =
    exp.level === "high" || exp.level === "blocked"
      ? "text-danger"
      : exp.level === "medium"
        ? "text-warning"
        : "text-success";

  return (
    <div className="space-y-5">
      {/* Verdict */}
      <MotionCard index={1} interactive={false} className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className={`text-4xl font-bold tabular-nums ${verdictColor}`}>
                {Math.round(exp.score)}
                <span className="text-lg text-text-muted">/100</span>
              </span>
              <RiskBadge level={exp.level} />
            </div>
            <p className="mt-1 text-sm text-text-secondary">{exp.summary}</p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold tabular-nums text-text">
              {Math.round(exp.confidence)}%
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Model confidence
            </div>
          </div>
        </div>

        {/* Score composition */}
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
          <Composition label="Rule score" value={exp.rule_score != null ? `${Math.round(exp.rule_score)}/100` : "—"} />
          <Composition
            label="ML probability"
            value={exp.ml_probability != null ? `${Math.round(exp.ml_probability * 100)}%` : "n/a"}
          />
          <Composition label="Final (blended)" value={`${Math.round(exp.score)}/100`} strong />
        </div>
      </MotionCard>

      {/* Feature attributions */}
      <MotionCard index={2} interactive={false} className="p-5">
        <h2 className="text-sm font-semibold text-text">Feature attributions</h2>
        <p className="mt-0.5 text-xs text-text-muted">
          Each signal’s contribution to the rule score, ranked by impact.
        </p>
        <div className="mt-4 space-y-3">
          {exp.signals.map((s) => {
            const share = Math.round((Math.abs(s.weight) / totalWeight) * 100);
            return (
              <div key={s.code} className="flex items-center gap-3">
                <div className="w-52 shrink-0 text-sm text-text">{s.label}</div>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-bg-elevated">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.max(4, (Math.abs(s.weight) / maxWeight) * 100)}%` }}
                  />
                </div>
                <div className="w-24 shrink-0 text-right text-xs tabular-nums text-text-secondary">
                  +{s.weight} <span className="text-text-muted">({share}%)</span>
                </div>
              </div>
            );
          })}
        </div>
      </MotionCard>

      {/* Transaction context */}
      <MotionCard index={3} interactive={false} className="p-5">
        <h2 className="text-sm font-semibold text-text">Transaction</h2>
        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          <Field label="Amount" value={`RWF ${formatRWF(exp.transaction.amount, { hideSign: true })}`} strong />
          <Field label="Recipient" value={exp.transaction.recipient_name} />
          <Field label="Recipient phone" value={exp.transaction.recipient_phone} />
          <Field label="Source" value={exp.transaction.source} />
          <Field label="Type" value={exp.transaction.kind} />
          <Field label="Reference" value={exp.transaction.reference} />
        </div>
      </MotionCard>

      {/* Explainability / regulatory note */}
      <div className="rounded-lg border border-border bg-bg-elevated/40 px-4 py-3 text-xs text-text-muted">
        This breakdown is a transparent, reproducible record of how the verdict was reached — for
        analyst decisions, customer-dispute defensibility, and audit by the National Bank of Rwanda
        and similar regulators.
      </div>
    </div>
  );
}

function Composition({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <div className={`tabular-nums ${strong ? "text-lg font-bold text-text" : "text-base font-semibold text-text-secondary"}`}>
        {value}
      </div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
    </div>
  );
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
      <div className={`truncate text-sm ${strong ? "font-semibold text-text" : "text-text-secondary"}`}>
        {value}
      </div>
    </div>
  );
}
