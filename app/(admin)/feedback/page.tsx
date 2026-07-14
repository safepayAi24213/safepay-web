"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

import { formatDateTime, formatRelative } from "@/lib/api";
import {
  feedback,
  FeedbackApiError,
  type FeedbackAlertDTO,
  type FeedbackCasesResponse,
  type ModelVersion,
  type ProgressPoint,
  type ProgressResponse,
  type RetrainResponse,
  type VersionsResponse,
} from "@/lib/feedback-api";
import { PageHeader } from "@/components/page-header";
import { Badge, RiskBadge, StatusBadge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

type RetrainStage = "idle" | "confirm" | "loading" | "done";

export default function FeedbackPage() {
  const [cases, setCases] = useState<FeedbackCasesResponse | null>(null);
  const [progress, setProgress] = useState<ProgressResponse | null>(null);
  const [versions, setVersions] = useState<VersionsResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [markId, setMarkId] = useState("");
  const [markBusy, setMarkBusy] = useState(false);
  const [markMsg, setMarkMsg] = useState<string | null>(null);
  const [markErr, setMarkErr] = useState<string | null>(null);

  const [retrainStage, setRetrainStage] = useState<RetrainStage>("idle");
  const [lastRetrain, setLastRetrain] = useState<RetrainResponse | null>(null);
  const [retrainErr, setRetrainErr] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [c, p, v] = await Promise.all([
        feedback.cases(),
        feedback.progress(),
        feedback.versions(),
      ]);
      setCases(c);
      setProgress(p);
      setVersions(v);
      setError(null);
    } catch (err) {
      setError(
        err instanceof FeedbackApiError
          ? err.message
          : "Could not load feedback data",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  const handleMarkFraud = async () => {
    const id = markId.trim();
    if (!id || markBusy) return;
    setMarkBusy(true);
    setMarkErr(null);
    setMarkMsg(null);
    try {
      const result = await feedback.markFraud(id);
      setMarkMsg(`Alert ${result.id.slice(0, 8)}… marked as reported fraud.`);
      setMarkId("");
      await reload();
    } catch (err) {
      setMarkErr(
        err instanceof FeedbackApiError
          ? err.message
          : "Failed to mark alert as fraud",
      );
    } finally {
      setMarkBusy(false);
    }
  };

  const handleRetrainClick = () => {
    if (retrainStage === "confirm") {
      void doRetrain();
    } else if (retrainStage === "idle" || retrainStage === "done") {
      setRetrainStage("confirm");
    }
  };

  const doRetrain = async () => {
    setRetrainStage("loading");
    setRetrainErr(null);
    try {
      const result = await feedback.retrain();
      setLastRetrain(result);
      await reload();
      setRetrainStage("done");
      setTimeout(() => setRetrainStage("idle"), 2400);
    } catch (err) {
      setRetrainErr(
        err instanceof FeedbackApiError
          ? err.message
          : "Retraining trigger failed",
      );
      setRetrainStage("idle");
    }
  };

  const reportedTotal = cases?.reported_total ?? 0;
  const confirmedTotal = cases?.confirmed_total ?? 0;
  const ratioReported = reportedTotal + confirmedTotal > 0
    ? Math.round((reportedTotal / (reportedTotal + confirmedTotal)) * 100)
    : 0;

  const alertColumns: DataTableColumn<FeedbackAlertDTO>[] = [
    {
      key: "level",
      header: "Level",
      width: "80px",
      render: (a) => <RiskBadge level={a.level} />,
    },
    {
      key: "summary",
      header: "Summary",
      render: (a) => (
        <div className="min-w-0">
          <div className="text-sm font-semibold text-text truncate">{a.summary}</div>
          <div className="mt-0.5 text-[11px] text-text-muted">
            {a.user_email ?? "unknown user"}
            {a.transaction_id && (
              <>
                {" · "}
                <span className="font-mono">tx {a.transaction_id.slice(0, 8)}…</span>
              </>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "score",
      header: "Score",
      align: "right",
      numeric: true,
      width: "80px",
      render: (a) => (
        <span className="font-mono text-text">{parseFloat(a.score).toFixed(0)}</span>
      ),
    },
    {
      key: "conf",
      header: "Conf",
      align: "right",
      numeric: true,
      width: "70px",
      render: (a) => {
        const c = parseFloat(a.confidence);
        return (
          <span className="font-mono text-text-secondary">
            {Math.round(c > 1 ? c : c * 100)}%
          </span>
        );
      },
    },
    {
      key: "when",
      header: "When",
      width: "120px",
      render: (a) => (
        <div className="text-xs text-text-muted">
          <div>{formatRelative(a.created_at)}</div>
          {a.resolved_at && (
            <div className="text-text-muted/70">resolved {formatRelative(a.resolved_at)}</div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "right",
      width: "100px",
      render: (a) => <StatusBadge status={a.status} />,
    },
  ];

  const reportedAlerts = cases?.reported ?? [];
  const confirmedAlerts = cases?.confirmed ?? [];

  return (
    <div>
      <PageHeader
        title="Feedback & Learning"
        subtitle="Confirmed fraud, false positives, and model retraining."
        action={
          <motion.button
            onClick={handleRetrainClick}
            disabled={retrainStage === "loading"}
            whileTap={{ scale: 0.97 }}
            animate={
              retrainStage === "confirm"
                ? { backgroundColor: "var(--danger)" }
                : retrainStage === "done"
                  ? { backgroundColor: "var(--success)" }
                  : { backgroundColor: "var(--primary)" }
            }
            transition={{ duration: 0.2 }}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition disabled:opacity-70 disabled:cursor-wait"
            style={{ color: "#0B1220" }}
          >
            {retrainStage === "loading" && (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity="0.25" />
                <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            )}
            {retrainStage === "done" && (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M20 6L9 17l-5-5" />
              </svg>
            )}
            {retrainStage === "idle" && "Trigger retraining"}
            {retrainStage === "confirm" && "Click again to confirm"}
            {retrainStage === "loading" && "Triggering…"}
            {retrainStage === "done" && "Triggered"}
          </motion.button>
        }
      />

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {error}
          </motion.div>
        )}
        {retrainErr && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            Retraining failed: {retrainErr}
          </motion.div>
        )}
        {lastRetrain && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 rounded-lg border border-ai/40 bg-ai-soft px-4 py-3 text-sm text-ai"
          >
            Retraining stub triggered — staged version{" "}
            <span className="font-mono font-semibold">{lastRetrain.version}</span>{" "}
            at {formatDateTime(lastRetrain.triggered_at)}. {lastRetrain.note}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <StatCard
          label="Confirmed fraud"
          value={reportedTotal}
          hint="status = reported"
          tone="danger"
          index={0}
        />
        <StatCard
          label="False positives"
          value={confirmedTotal}
          hint="user said 'yes me'"
          tone="primary"
          index={1}
        />
        <StatCard
          label="Reported share"
          value={`${ratioReported}%`}
          hint="vs all resolved alerts"
          tone={ratioReported > 50 ? "warning" : "muted"}
          index={2}
        />
        <StatCard
          label="Current model"
          value={versions?.current_version ?? "—"}
          hint={versions?.ml_loaded ? "ML scorer loaded" : "rules-only fallback"}
          tone="ai"
          index={3}
        />
      </div>

      {/* Learning progress chart + Versions */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4 mb-4">
        <MotionCard index={0} interactive={false}>
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">Learning progress · 14 days</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Reported (confirmed fraud) vs confirmed (false positive) per day.
            </p>
          </div>
          <div className="px-5 py-5">
            <LearningChart series={progress?.series ?? []} loading={loading && !progress} />
            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-text-muted">
              <LegendDot color="#EF4444" label="Reported fraud" />
              <LegendDot color="#06B6D4" label="False positive" />
              {progress && (
                <span className="ml-auto num-tabular">
                  Window total: {progress.reported_total} fraud /{" "}
                  {progress.confirmed_total} false positive
                </span>
              )}
            </div>
          </div>
        </MotionCard>

        <MotionCard index={1} interactive={false}>
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">Model versions</h3>
            <p className="text-xs text-text-muted mt-0.5">
              {versions
                ? `${versions.versions.length} known · ${versions.trigger_count} retrain trigger(s)`
                : "—"}
            </p>
          </div>
          <ul className="divide-y divide-border">
            {loading && !versions && (
              <li className="px-5 py-6">
                <Skeleton lines={3} className="h-3 rounded" />
              </li>
            )}
            {versions && versions.versions.length === 0 && (
              <li className="px-5 py-2">
                <EmptyState title="No model versions registered." />
              </li>
            )}
            {versions?.versions.map((v, i) => (
              <VersionRow key={v.version} v={v} index={i} />
            ))}
          </ul>
          {versions?.last_triggered_at && (
            <div className="border-t border-border px-5 py-3 text-xs text-text-muted">
              Last triggered {formatRelative(versions.last_triggered_at)}
            </div>
          )}
        </MotionCard>
      </div>

      {/* Manual mark-as-fraud card */}
      <MotionCard index={2} interactive={false} className="mb-4">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="font-semibold text-text">Manually flag an alert as confirmed fraud</h3>
          <p className="text-xs text-text-muted mt-0.5">
            Forces an alert into the &apos;reported&apos; bucket to feed the learning loop.
          </p>
        </div>
        <div className="px-5 py-4 flex flex-col md:flex-row md:items-end gap-3">
          <label className="flex flex-col gap-1 flex-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              Alert ID
            </span>
            <input
              value={markId}
              onChange={(e) => setMarkId(e.target.value)}
              placeholder="e.g. 8f1c…"
              className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm font-mono text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />
          </label>
          <motion.button
            onClick={handleMarkFraud}
            disabled={markBusy || !markId.trim()}
            whileTap={{ scale: 0.97 }}
            className="h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-danger px-4 font-semibold text-white transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {markBusy && (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity="0.25" />
                <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            )}
            {markBusy ? "Marking…" : "Mark as fraud"}
          </motion.button>
        </div>
        <AnimatePresence>
          {(markMsg || markErr) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="border-t border-border px-5 py-3 text-xs overflow-hidden"
            >
              {markMsg && <span className="text-success">{markMsg}</span>}
              {markErr && <span className="text-danger">{markErr}</span>}
            </motion.div>
          )}
        </AnimatePresence>
      </MotionCard>

      {/* Two side-by-side feeds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <MotionCard index={3} interactive={false}>
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
            <div>
              <h3 className="font-semibold text-text inline-flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-danger-soft text-danger">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </span>
                Confirmed fraud cases
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Customer-reported alerts feeding the next retrain.
              </p>
            </div>
            <Badge tone="danger">{reportedTotal}</Badge>
          </div>
          <DataTable
            rows={reportedAlerts}
            columns={alertColumns}
            rowKey={(a) => a.id}
            loading={loading && reportedAlerts.length === 0}
            empty={
              <EmptyState
                title="No confirmed fraud cases yet"
                description="Flag an alert above to seed the learning loop."
              />
            }
          />
        </MotionCard>

        <MotionCard index={4} interactive={false}>
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
            <div>
              <h3 className="font-semibold text-text inline-flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary-soft text-primary">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                    <path d="M9 11l3 3L22 4" />
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  </svg>
                </span>
                False-positive cases
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Customer confirmed it was their own transaction.
              </p>
            </div>
            <Badge tone="primary">{confirmedTotal}</Badge>
          </div>
          <DataTable
            rows={confirmedAlerts}
            columns={alertColumns}
            rowKey={(a) => a.id}
            loading={loading && confirmedAlerts.length === 0}
            empty={
              <EmptyState
                title="No false positives recorded"
                description="As customers confirm legitimate sends they appear here."
              />
            }
          />
        </MotionCard>
      </div>
    </div>
  );
}

// ─── Subcomponents ────────────────────────────────────────────────────────

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}

function LearningChart({
  series,
  loading,
}: {
  series: ProgressPoint[];
  loading: boolean;
}) {
  const maxValue = useMemo(() => {
    let m = 0;
    for (const p of series) {
      const sum = p.reported_count + p.confirmed_count;
      if (sum > m) m = sum;
    }
    return m;
  }, [series]);

  if (loading) {
    const heights = ["h-12", "h-20", "h-28", "h-16", "h-24", "h-10", "h-32", "h-20", "h-24", "h-14", "h-28", "h-12", "h-20", "h-28"];
    return (
      <div className="h-48 flex items-end gap-1">
        {Array.from({ length: 14 }).map((_, i) => (
          <div key={i} className={`flex-1 ${heights[i % heights.length]}`}>
            <Skeleton className="h-full w-full rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (series.length === 0) {
    return (
      <div className="h-48">
        <EmptyState title="No data in the last 14 days." />
      </div>
    );
  }

  const chartHeight = 160;

  return (
    <div className="w-full">
      <div className="flex items-end justify-between gap-1 h-44">
        {series.map((p, i) => {
          const total = p.reported_count + p.confirmed_count;
          const heightRatio = maxValue > 0 ? total / maxValue : 0;
          const totalHeight = Math.max(2, heightRatio * chartHeight);
          const reportedHeight =
            total > 0 ? (p.reported_count / total) * totalHeight : 0;
          const confirmedHeight =
            total > 0 ? (p.confirmed_count / total) * totalHeight : 0;
          return (
            <div
              key={p.date}
              className="flex-1 flex flex-col items-center gap-1 group"
              title={`${p.date} · ${p.reported_count} reported / ${p.confirmed_count} confirmed`}
            >
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: totalHeight }}
                transition={{
                  duration: 0.5,
                  delay: Math.min(0.3, i * 0.02),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="w-full flex flex-col-reverse rounded-t overflow-hidden border-t border-r border-l border-border/40"
              >
                {confirmedHeight > 0 && (
                  <div style={{ height: confirmedHeight, backgroundColor: "#06B6D4" }} />
                )}
                {reportedHeight > 0 && (
                  <div style={{ height: reportedHeight, backgroundColor: "#EF4444" }} />
                )}
              </motion.div>
              <div className="text-[10px] text-text-muted num-tabular">{p.date.slice(5)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function VersionRow({ v, index }: { v: ModelVersion; index: number }) {
  return (
    <motion.li
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{
        duration: 0.22,
        delay: Math.min(0.25, index * 0.04),
        ease: [0.22, 1, 0.36, 1],
      }}
      className="px-5 py-3 flex items-start gap-3 hover:bg-surface/60 transition"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-mono font-semibold text-text">{v.version}</span>
          {v.is_current && <Badge tone="primary">current</Badge>}
          {v.loaded ? (
            <Badge tone="success">loaded</Badge>
          ) : (
            <Badge tone="muted">stub</Badge>
          )}
        </div>
        <div className="mt-1 text-xs text-text-muted truncate">{v.note}</div>
        {v.trained_at && (
          <div className="mt-1 text-[11px] text-text-muted">
            trained {formatRelative(v.trained_at)}
          </div>
        )}
      </div>
    </motion.li>
  );
}
