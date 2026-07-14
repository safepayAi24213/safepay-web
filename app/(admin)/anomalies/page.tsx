"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";

import { formatRelative, type AdminAlert } from "@/lib/api";
import {
  anomalies,
  type AnomalyListResponse,
  type AnomalyMode,
} from "@/lib/anomalies-api";
import { CardHeader, PageHeader } from "@/components/page-header";
import { RiskBadge, StatusBadge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

const REFRESH_MS = 6_000;

const STATUS_OPTS = [
  "",
  "pending",
  "confirmed",
  "reported",
  "auto_blocked",
] as const;
const LEVEL_OPTS = ["", "low", "medium", "high", "blocked"] as const;
const MODE_OPTS: ReadonlyArray<{ value: AnomalyMode; label: string }> = [
  { value: "", label: "All" },
  { value: "rule", label: "Rule-based only" },
  { value: "ml", label: "ML-blended" },
];

type Tone =
  | "success"
  | "warning"
  | "danger"
  | "critical"
  | "primary"
  | "ai"
  | "muted";

function severityColor(score: number): { bar: string; text: string } {
  if (score >= 85) return { bar: "bg-critical", text: "text-critical" };
  if (score >= 70) return { bar: "bg-danger", text: "text-danger" };
  if (score >= 40) return { bar: "bg-warning", text: "text-warning" };
  return { bar: "bg-success", text: "text-success" };
}

function prettyCode(code: string): string {
  return code.replace(/[_-]+/g, " ").toLowerCase();
}

function AnomalyEmptyIcon() {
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
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  );
}

export default function AnomaliesPage() {
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [levelFilter, setLevelFilter] = useState<string>("");
  const [mode, setMode] = useState<AnomalyMode>("");
  const [data, setData] = useState<AnomalyListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const abortRef = useRef<AbortController | null>(null);
  // Track which alert IDs we've already seen so newly-arrived rows stagger,
  // but the existing rows don't re-animate on every poll.
  const seenIdsRef = useRef<Set<string>>(new Set());

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const r = await anomalies.list({
          status: statusFilter || undefined,
          level: levelFilter || undefined,
          mode: mode || undefined,
          limit: 100,
          signal,
        });
        if (signal?.aborted) return;
        setData(r);
        setError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof Error ? err.message : "Failed to load anomalies");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [statusFilter, levelFilter, mode],
  );

  // Reset the "seen" set on filter change so first 8 rows under new filters stagger in.
  useEffect(() => {
    seenIdsRef.current = new Set();
    setLoading(true);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    void load(ctrl.signal);
    return () => {
      ctrl.abort();
    };
  }, [load]);

  // Real-time polling every 6s.
  useEffect(() => {
    const id = window.setInterval(() => {
      void load();
      setNow(Date.now());
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [load]);

  const handleFalsePositive = useCallback(
    async (alert: AdminAlert) => {
      setBusyId(alert.id);
      try {
        await anomalies.markFalsePositive(alert.id);
        await load();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to record feedback",
        );
      } finally {
        setBusyId(null);
      }
    },
    [load],
  );

  const codeBars = useMemo(() => {
    if (!data) return [] as Array<[string, number]>;
    return Object.entries(data.by_code).sort((a, b) => b[1] - a[1]);
  }, [data]);

  const maxCode = codeBars[0]?.[1] ?? 0;
  const total = data?.total ?? 0;
  const showing = data?.items.length ?? 0;
  const ruleCount = data?.rule_count ?? 0;
  const mlCount = data?.ml_count ?? 0;

  // Build a stable index of which rows are "new" since last poll (for stagger).
  const items = data?.items ?? [];
  const animationIndex = new Map<string, number>();
  let newCount = 0;
  for (const item of items) {
    if (!seenIdsRef.current.has(item.id)) {
      animationIndex.set(item.id, newCount);
      newCount += 1;
    }
  }
  // After computing, mark all as seen so subsequent renders don't re-stagger
  // already-seen rows. Effect runs only when the data response object identity changes.
  useEffect(() => {
    if (!data) return;
    for (const item of data.items) {
      seenIdsRef.current.add(item.id);
    }
  }, [data]);

  return (
    <div>
      <PageHeader
        title="Anomaly Detection"
        subtitle={`Live fraud-signal feed · auto-refresh every ${REFRESH_MS / 1000}s · ${total} alerts indexed.`}
        action={<LivePulse now={now} />}
      />

      {error && (
        <div className="mb-5 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <MotionCard index={0} interactive={false} className="lg:col-span-2 overflow-hidden">
          <CardHeader
            title="Real-time anomaly feed"
            subtitle={`${showing} alerts shown · severity scored 0–100`}
            action={
              <div className="flex items-center gap-3">
                <ModePills value={mode} onChange={setMode} />
              </div>
            }
          />
          <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-border">
            <Pills
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={STATUS_OPTS}
            />
            <Pills
              label="Level"
              value={levelFilter}
              onChange={setLevelFilter}
              options={LEVEL_OPTS}
            />
          </div>

          {loading && !data ? (
            <ul className="divide-y divide-border">
              {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="px-5 py-4">
                  <Skeleton className="h-4 w-2/3 rounded" />
                  <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
                  <Skeleton className="mt-2 h-3 w-1/2 rounded" />
                </li>
              ))}
            </ul>
          ) : !loading && data && data.items.length === 0 ? (
            <EmptyState
              icon={<AnomalyEmptyIcon />}
              title="No anomalies match the current filters"
              description="Widen the filters or wait for the next live tick."
            />
          ) : (
            <ul className="divide-y divide-border">
              {data?.items.map((a) => (
                <AnomalyRow
                  key={a.id}
                  alert={a}
                  busy={busyId === a.id}
                  onFalsePositive={handleFalsePositive}
                  animationIndex={animationIndex.get(a.id)}
                />
              ))}
            </ul>
          )}
        </MotionCard>

        <div className="space-y-5">
          <MotionCard index={1}>
            <CardHeader
              title="Detection mode mix"
              subtitle="Rule engine vs ML-blended signals"
            />
            <div className="px-5 py-4 space-y-3">
              <ModeBar
                label="Rule-based only"
                count={ruleCount}
                total={ruleCount + mlCount}
                tone="primary"
              />
              <ModeBar
                label="ML-blended"
                count={mlCount}
                total={ruleCount + mlCount}
                tone="ai"
              />
            </div>
          </MotionCard>

          <MotionCard index={2}>
            <CardHeader
              title="Anomaly type classification"
              subtitle="Counts grouped by signal code"
            />
            <ul className="px-5 py-4 space-y-3">
              {codeBars.length === 0 && (
                <li className="text-sm text-text-muted text-center py-6 italic">
                  No signals fired yet.
                </li>
              )}
              {codeBars.map(([code, count], i) => {
                const pct =
                  maxCode > 0 ? Math.max(4, Math.round((count / maxCode) * 100)) : 0;
                return (
                  <li key={code}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-text font-medium capitalize">
                        {prettyCode(code)}
                      </span>
                      <span className="text-text-secondary font-mono text-xs num-tabular">
                        {count}
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-bg-elevated overflow-hidden">
                      <motion.div
                        className="h-full bg-primary"
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{
                          duration: 0.7,
                          delay: Math.min(0.3, i * 0.04),
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </MotionCard>
        </div>
      </div>
    </div>
  );
}

function AnomalyRow({
  alert,
  busy,
  onFalsePositive,
  animationIndex,
}: {
  alert: AdminAlert;
  busy: boolean;
  onFalsePositive: (alert: AdminAlert) => void | Promise<void>;
  animationIndex?: number;
}) {
  const score = parseFloat(alert.score);
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 0;
  const sev = severityColor(safeScore);
  const confRaw = parseFloat(alert.confidence);
  const confidence = Math.round(confRaw > 1 ? confRaw : confRaw * 100);
  const alreadyResolved =
    alert.status === "confirmed" || alert.status === "reported";

  // Only animate the first 8 freshly-arrived rows. After that, render statically.
  const shouldAnimate =
    typeof animationIndex === "number" && animationIndex < 8;

  const body = (
    <div className="flex items-start gap-4">
      <div className="flex-shrink-0 mt-1">
        <RiskBadge level={alert.level} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm text-text font-semibold truncate">
            {alert.summary}
          </div>
          <div className={`text-sm font-mono font-bold num-tabular ${sev.text}`}>
            {safeScore.toFixed(0)}
          </div>
        </div>

        <div className="mt-2 h-1.5 rounded-full bg-bg-elevated overflow-hidden">
          <motion.div
            className={`h-full ${sev.bar}`}
            initial={shouldAnimate ? { width: 0 } : false}
            animate={{ width: `${safeScore}%` }}
            transition={{
              duration: 0.6,
              ease: [0.22, 1, 0.36, 1],
              delay: shouldAnimate
                ? Math.min(0.25, (animationIndex ?? 0) * 0.03)
                : 0,
            }}
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
          <span>{alert.user_email ?? "unknown user"}</span>
          <span>·</span>
          <span>confidence {Number.isFinite(confidence) ? confidence : 0}%</span>
          <span>·</span>
          <span>{formatRelative(alert.created_at)}</span>
          <span>·</span>
          <StatusBadge status={alert.status} />
        </div>
      </div>
      <div className="flex-shrink-0">
        <button
          type="button"
          disabled={busy || alreadyResolved}
          onClick={() => onFalsePositive(alert)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
            alreadyResolved
              ? "border-border bg-bg-elevated text-text-muted cursor-not-allowed"
              : busy
                ? "border-border bg-bg-elevated text-text-muted cursor-wait"
                : "border-success/30 bg-success-soft text-success hover:border-success/60"
          }`}
          title={
            alreadyResolved
              ? "Already resolved"
              : "Mark this alert as a false positive"
          }
        >
          {busy ? "Saving…" : alreadyResolved ? "Resolved" : "False positive"}
        </button>
      </div>
    </div>
  );

  if (shouldAnimate) {
    return (
      <motion.li
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{
          type: "spring",
          stiffness: 220,
          damping: 22,
          mass: 0.8,
          delay: Math.min(0.25, (animationIndex ?? 0) * 0.03),
        }}
        className="px-5 py-4 hover:bg-surface transition"
      >
        {body}
      </motion.li>
    );
  }

  return <li className="px-5 py-4 hover:bg-surface transition">{body}</li>;
}

function ModeBar({
  label,
  count,
  total,
  tone,
}: {
  label: string;
  count: number;
  total: number;
  tone: Extract<Tone, "primary" | "ai">;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const bar = tone === "primary" ? "bg-primary" : "bg-ai";
  const text = tone === "primary" ? "text-primary" : "text-ai";
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-text font-medium">{label}</span>
        <span className={`font-mono text-xs num-tabular ${text}`}>
          {count} <span className="text-text-muted">({pct}%)</span>
        </span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-bg-elevated overflow-hidden">
        <motion.div
          className={`h-full ${bar}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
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
              type="button"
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

function ModePills({
  value,
  onChange,
}: {
  value: AnomalyMode;
  onChange: (v: AnomalyMode) => void;
}) {
  return (
    <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
      {MODE_OPTS.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value || "all"}
            type="button"
            onClick={() => onChange(o.value)}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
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
  );
}

function LivePulse({ now }: { now: number }) {
  // Use `now` to retrigger the indicator each refresh tick so the dot pulses.
  const tick = Math.floor(now / 1000) % 2;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-bg-elevated px-3 py-1.5">
      <span
        className={`h-2 w-2 rounded-full ${
          tick === 0 ? "bg-success" : "bg-success/40"
        } transition`}
      />
      <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
        Live
      </span>
    </div>
  );
}
