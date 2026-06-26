"use client";

import { useEffect, useMemo, useState } from "react";

import { admin, type AdminAlert } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";

// Buckets for the SLA breakdown
const SLA_BUCKETS = [
  { label: "< 4h", threshold: 4 * 3_600_000, color: "#10B981" },
  { label: "4–24h", threshold: 24 * 3_600_000, color: "#06B6D4" },
  { label: "1–3 days", threshold: 72 * 3_600_000, color: "#F59E0B" },
  { label: "> 3 days", threshold: Infinity, color: "#EF4444" },
];

export default function MyPerformancePage() {
  const [mine, setMine] = useState<AdminAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchedAt, setFetchedAt] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    admin
      .alerts({ mine: true, limit: 500 })
      .then((r) => {
        if (!cancelled) {
          setMine(r.items);
          setFetchedAt(Date.now());
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const metrics = useMemo(() => {
    const total = mine.length;
    const pending = mine.filter((a) => a.status === "pending").length;
    const handled = total - pending;
    const reported = mine.filter((a) => a.status === "reported").length;
    const confirmed = mine.filter((a) => a.status === "confirmed").length;
    const autoBlocked = mine.filter((a) => a.status === "auto_blocked").length;

    // Decision time = (resolved_at - created_at) for resolved cases.
    const decisions: number[] = [];
    for (const a of mine) {
      if (a.resolved_at) {
        const dt = new Date(a.resolved_at).getTime() - new Date(a.created_at).getTime();
        if (dt > 0 && dt < 30 * 24 * 3_600_000) decisions.push(dt);
      }
    }
    decisions.sort((a, b) => a - b);
    const avg = decisions.length
      ? decisions.reduce((s, x) => s + x, 0) / decisions.length
      : 0;
    const median = decisions.length
      ? decisions[Math.floor(decisions.length / 2)]
      : 0;

    // "Accuracy" — share of decided alerts that ended up being real fraud
    // (reported), not false-positive confirmed dismissals.
    const decided = reported + confirmed;
    const accuracy = decided > 0 ? Math.round((reported / decided) * 100) : 0;

    return {
      total,
      pending,
      handled,
      reported,
      confirmed,
      autoBlocked,
      avgMs: avg,
      medianMs: median,
      accuracy,
    };
  }, [mine]);

  const slaBreakdown = useMemo(() => {
    const counts = SLA_BUCKETS.map(() => 0);
    if (!fetchedAt) return counts;
    for (const a of mine) {
      const target = a.resolved_at
        ? new Date(a.resolved_at).getTime() - new Date(a.created_at).getTime()
        : fetchedAt - new Date(a.created_at).getTime();
      for (let i = 0; i < SLA_BUCKETS.length; i++) {
        if (target < SLA_BUCKETS[i].threshold) {
          counts[i]++;
          break;
        }
      }
    }
    return counts;
  }, [mine, fetchedAt]);

  const fmtDuration = (ms: number) => {
    if (!ms) return "—";
    const minutes = Math.round(ms / 60_000);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.round(hours / 24)}d`;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="My Performance"
        subtitle="How you're tracking on the alerts assigned to you — derived from your real alert history."
      />

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          label="Handled"
          value={metrics.handled}
          hint={`${metrics.pending} pending`}
          tone="primary"
          index={0}
        />
        <StatCard
          label="Confirmed fraud"
          value={metrics.reported}
          hint={`${metrics.accuracy}% accuracy`}
          tone="danger"
          index={1}
        />
        <StatCard
          label="False positives"
          value={metrics.confirmed}
          hint={"marked “yes me” by user"}
          tone="warning"
          index={2}
        />
        <StatCard
          label="Median decision time"
          value={fmtDuration(metrics.medianMs)}
          hint={`avg ${fmtDuration(metrics.avgMs)}`}
          tone="ai"
          index={3}
        />
      </div>

      {/* SLA breakdown */}
      <MotionCard index={4} interactive={false}>
        <div className="px-5 pt-5 pb-3 border-b border-border">
          <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted">
            SLA breakdown
          </div>
          <div className="mt-0.5 text-base font-bold text-text">
            Time to decision (or current age, if still pending)
          </div>
        </div>
        <div className="p-5">
          {loading && mine.length === 0 ? (
            <div className="text-sm text-text-muted">Loading…</div>
          ) : metrics.total === 0 ? (
            <EmptyState
              title="No alerts yet"
              description="Your performance metrics appear here once you start handling alerts."
            />
          ) : (
            <>
              {/* Stacked bar */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-bg-elevated">
                {SLA_BUCKETS.map((b, i) =>
                  slaBreakdown[i] > 0 ? (
                    <div
                      key={b.label}
                      style={{
                        flex: slaBreakdown[i],
                        backgroundColor: b.color,
                      }}
                    />
                  ) : null,
                )}
              </div>
              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                {SLA_BUCKETS.map((b, i) => (
                  <div
                    key={b.label}
                    className="rounded-lg border border-border bg-bg-elevated/40 p-3"
                  >
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-text-muted">
                      <span
                        className="block h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: b.color }}
                      />
                      {b.label}
                    </div>
                    <div className="mt-1 text-lg font-bold text-text num-tabular">
                      {slaBreakdown[i]}
                    </div>
                    <div className="text-[11px] text-text-muted">
                      {metrics.total
                        ? Math.round((slaBreakdown[i] / metrics.total) * 100)
                        : 0}
                      % of yours
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </MotionCard>
    </div>
  );
}
