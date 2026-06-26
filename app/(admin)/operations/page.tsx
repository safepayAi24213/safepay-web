"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { CountUp } from "@/components/ui/count-up";
import { Sparkline } from "@/components/ui/sparkline";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  operations,
  type OperationsHealth,
  type PingResult,
  type ThroughputPoint,
} from "@/lib/operations-api";
import { compliance, type ReportSummary } from "@/lib/compliance-api";

type LoadState = "idle" | "loading" | "ready" | "error";

const REFRESH_MS = 15_000;

export default function OperationsPage() {
  const [health, setHealth] = useState<OperationsHealth | null>(null);
  const [healthState, setHealthState] = useState<LoadState>("idle");
  const [healthError, setHealthError] = useState<string | null>(null);

  const [ping, setPing] = useState<PingResult | null>(null);
  const [pingState, setPingState] = useState<LoadState>("idle");

  const [pingHistory, setPingHistory] = useState<number[]>([]);
  const [liteMode, setLiteMode] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Operational/management report
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [reportDays, setReportDays] = useState(30);
  const [reportErr, setReportErr] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const loadReport = useCallback(async (days: number) => {
    setReportErr(null);
    try {
      setReport(await compliance.reportSummary({ days }));
    } catch (err) {
      setReportErr(err instanceof Error ? err.message : "Failed to load report");
    }
  }, []);

  async function handleDownloadReport() {
    setDownloading(true);
    setReportErr(null);
    try {
      await compliance.downloadReportPdf({ days: reportDays });
    } catch (err) {
      setReportErr(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloading(false);
    }
  }

  const runHealth = useCallback(async () => {
    setHealthState("loading");
    setHealthError(null);
    try {
      const h = await operations.health();
      setHealth(h);
      setHealthState("ready");
      setLastRefresh(new Date());
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : "Failed to load health");
      setHealthState("error");
    }
  }, []);

  const runPing = useCallback(async () => {
    setPingState("loading");
    const result = await operations.ping();
    setPing(result);
    setPingState("ready");
    setPingHistory((prev) => {
      const next = [...prev, result.latency_ms];
      return next.slice(-30);
    });
  }, []);

  useEffect(() => {
    runHealth();
    runPing();
  }, [runHealth, runPing]);

  useEffect(() => {
    loadReport(reportDays);
  }, [loadReport, reportDays]);

  useEffect(() => {
    if (liteMode) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    timerRef.current = setInterval(() => {
      runHealth();
      runPing();
    }, REFRESH_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [liteMode, runHealth, runPing]);

  const pingTone = useMemo(() => {
    if (!ping) return "muted" as const;
    if (!ping.ok) return "critical" as const;
    if (ping.latency_ms < 150) return "success" as const;
    if (ping.latency_ms < 500) return "warning" as const;
    return "danger" as const;
  }, [ping]);

  const avgPing = useMemo(() => {
    if (pingHistory.length === 0) return null;
    const sum = pingHistory.reduce((a, b) => a + b, 0);
    return Math.round(sum / pingHistory.length);
  }, [pingHistory]);

  const peakThroughput = useMemo(() => {
    if (!health) return 0;
    return health.throughput_60m.reduce((m, p) => Math.max(m, p.transactions), 0);
  }, [health]);

  const isOnline = !!ping?.ok;

  return (
    <div>
      <PageHeader
        title="Operations & Bandwidth"
        subtitle="Live API health, ML model status and per-minute throughput across the SafePayAI platform."
        action={
          <div className="flex items-center gap-3">
            <ToggleLite enabled={liteMode} onToggle={() => setLiteMode((v) => !v)} />
            <button
              type="button"
              onClick={() => {
                runHealth();
                runPing();
              }}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-4 text-sm font-semibold text-text hover:bg-surface transition-colors"
            >
              Refresh now
            </button>
          </div>
        }
      />

      {/* Operational / management report */}
      <MotionCard index={0} className="overflow-hidden mb-5">
        <div className="px-5 pt-5 pb-3 flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <div>
            <h3 className="text-base font-bold text-text">Operational report</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Summary of activity and fraud outcomes over the selected period.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={reportDays}
              onChange={(e) => setReportDays(Number(e.target.value))}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text"
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            <button
              type="button"
              onClick={handleDownloadReport}
              disabled={downloading}
              className="h-10 rounded-lg border border-border bg-bg-elevated px-4 text-sm font-semibold text-text hover:bg-surface transition-colors disabled:opacity-50"
            >
              {downloading ? "Preparing…" : "Download PDF"}
            </button>
          </div>
        </div>
        {reportErr ? (
          <div className="p-5 text-sm text-danger">{reportErr}</div>
        ) : !report ? (
          <div className="p-5">
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-5">
            <Stat label="Transactions" value={report.transactions_total} tone="primary" />
            <Stat label="Total amount (RWF)" value={Number(report.amount_total)} tone="muted" />
            <Stat label="Active accounts" value={report.active_accounts} tone="muted" />
            <Stat label="Fraud alerts" value={report.alerts_total} tone="warning" />
            <Stat label="Completed" value={report.transactions_completed} tone="success" />
            <Stat label="Blocked" value={report.transactions_blocked} tone="danger" />
            <Stat label="Reported fraud" value={report.alerts_reported} tone="danger" />
            <Stat label="Fraud rate" value={report.fraud_rate_pct} suffix="%" tone="warning" />
          </div>
        )}
      </MotionCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <MotionCard index={0} className="overflow-hidden">
          <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
            <div>
              <h3 className="text-base font-bold text-text">API health</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Live ping against /health on the FastAPI backend
              </p>
            </div>
            <LiveBadge
              online={isOnline}
              loading={pingState === "loading"}
            />
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Stat
                label="Last latency"
                value={ping?.latency_ms}
                suffix=" ms"
                tone={pingTone}
                pulse={isOnline}
              />
              <Stat
                label="Rolling avg"
                value={avgPing ?? undefined}
                suffix=" ms"
                tone="muted"
              />
              <Stat
                label="HTTP status"
                value={ping ? String(ping.status) : "—"}
                tone="muted"
              />
              <Stat
                label="Samples"
                value={pingHistory.length > 0 ? `${pingHistory.length}/30` : "0"}
                tone="muted"
              />
            </div>
            <LatencySpark history={pingHistory} online={isOnline} />
          </div>
        </MotionCard>

        <MotionCard index={1} className="overflow-hidden">
          <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
            <div>
              <h3 className="text-base font-bold text-text">ML scorer</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Lightweight model toggle and load status
              </p>
            </div>
            <Badge tone={health?.ml_loaded ? "ai" : "muted"}>
              {health?.ml_loaded ? "loaded" : "rule-only"}
            </Badge>
          </div>
          <div className="p-5 space-y-4">
            <KeyValue label="Model version" value={health?.model_version ?? "—"} mono />
            <KeyValue
              label="Mode"
              value={health?.ml_loaded ? "ML + rules ensemble" : "Rule-engine only"}
            />
            <KeyValue
              label="Avg txns / min (60m)"
              value={
                health ? `${health.avg_txns_per_min_last_60m.toFixed(2)} / min` : "—"
              }
              mono
            />
            <p className="text-xs text-text-muted leading-relaxed">
              When the joblib model is absent the platform falls back to the rule engine
              automatically — no downtime, just lower confidence.
            </p>
          </div>
        </MotionCard>

        <MotionCard index={2} className="overflow-hidden">
          <div className="px-5 pt-5 pb-3 border-b border-border">
            <h3 className="text-base font-bold text-text">Bandwidth tier</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Active accounts and lite-mode footprint
            </p>
          </div>
          <div className="p-5 space-y-4">
            <Stat
              label="Active money accounts"
              value={health?.active_accounts}
              tone="primary"
            />
            <div className="grid grid-cols-2 gap-3">
              <KeyValue
                label="Lite mode (this tab)"
                value={liteMode ? "On" : "Off"}
              />
              <KeyValue
                label="Refresh cadence"
                value={liteMode ? "manual" : `${REFRESH_MS / 1000}s`}
              />
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              Enable lite mode on slow networks to stop polling. The page will only
              refresh when you click <span className="text-text-secondary">Refresh now</span>.
            </p>
          </div>
        </MotionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mt-5">
        <MotionCard index={3} className="lg:col-span-2 overflow-hidden">
          <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
            <div>
              <h3 className="text-base font-bold text-text">Edge throughput — last 60 minutes</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Per-minute transaction count, a proxy for cache/edge load
              </p>
            </div>
            <span className="text-[11px] text-text-muted num-tabular">
              peak <span className="text-text font-bold">{peakThroughput}</span> txn/min
            </span>
          </div>
          <div className="p-5">
            {healthState === "loading" && !health && (
              <Skeleton className="h-48 w-full rounded" />
            )}
            {healthState === "error" && (
              <EmptyState
                title="Throughput unavailable"
                description={healthError ?? "Failed to load health metrics."}
              />
            )}
            {health && health.throughput_60m.length > 0 &&
              !health.throughput_60m.every((p) => p.transactions === 0) && (
                <ThroughputChart points={health.throughput_60m} peak={peakThroughput} />
              )}
            {health &&
              health.throughput_60m.length > 0 &&
              health.throughput_60m.every((p) => p.transactions === 0) && (
                <EmptyState
                  title="Quiet hour"
                  description="No transaction activity in the last 60 minutes."
                />
              )}
          </div>
        </MotionCard>

        <MotionCard index={4} className="overflow-hidden">
          <div className="px-5 pt-5 pb-3 border-b border-border">
            <h3 className="text-base font-bold text-text">24h uptime</h3>
            <p className="text-xs text-text-muted mt-0.5">
              System counters over the last day
            </p>
          </div>
          <ul className="px-5 py-4 space-y-3">
            <UptimeRow
              label="Transactions (24h)"
              value={health?.txn_count_24h}
              tone="primary"
              index={0}
            />
            <UptimeRow
              label="Transactions (60m)"
              value={health?.txn_count_60m}
              tone="primary"
              index={1}
            />
            <UptimeRow
              label="Alerts raised (24h)"
              value={health?.alerts_count_24h}
              tone="warning"
              index={2}
            />
            <UptimeRow
              label="Blocked txns (24h)"
              value={health?.blocked_count_24h}
              tone="critical"
              index={3}
            />
            <UptimeRow
              label="Avg latency (rolling)"
              value={avgPing ?? undefined}
              suffix=" ms"
              tone="muted"
              index={4}
            />
          </ul>
          <div className="px-5 py-3 border-t border-border text-[11px] text-text-muted">
            Server time:{" "}
            <span className="font-mono text-text-secondary">
              {health ? new Date(health.server_time).toLocaleTimeString() : "—"}
            </span>
            {lastRefresh && (
              <span className="ml-2">
                · refreshed {lastRefresh.toLocaleTimeString()}
              </span>
            )}
          </div>
        </MotionCard>
      </div>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────

function LiveBadge({ online, loading }: { online: boolean; loading: boolean }) {
  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
        <span className="block h-1.5 w-1.5 rounded-full bg-text-muted" />
        checking
      </span>
    );
  }
  if (online) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-success">
        <span className="relative grid place-items-center">
          <span className="absolute h-2.5 w-2.5 rounded-full bg-success/40 animate-ping" />
          <span className="relative block h-1.5 w-1.5 rounded-full bg-success" />
        </span>
        online
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-critical/30 bg-danger-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-critical">
      <span className="relative grid place-items-center">
        <span className="absolute h-2.5 w-2.5 rounded-full bg-critical/50 animate-ping" />
        <span className="relative block h-1.5 w-1.5 rounded-full bg-critical" />
      </span>
      down
    </span>
  );
}

function ToggleLite({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`h-10 rounded-lg border px-3 text-xs font-semibold uppercase tracking-wider transition-colors ${
        enabled
          ? "bg-primary text-[#0B1220] border-primary"
          : "border-border bg-bg-elevated text-text-secondary hover:bg-surface"
      }`}
      aria-pressed={enabled}
    >
      Lite mode {enabled ? "on" : "off"}
    </button>
  );
}

function Stat({
  label,
  value,
  suffix,
  tone,
  pulse = false,
}: {
  label: string;
  value: number | string | undefined;
  suffix?: string;
  tone: "primary" | "success" | "warning" | "danger" | "critical" | "muted";
  pulse?: boolean;
}) {
  const toneCls: Record<typeof tone, string> = {
    primary: "text-primary",
    success: "text-success",
    warning: "text-warning",
    danger: "text-danger",
    critical: "text-critical",
    muted: "text-text",
  };
  const hasNumeric = typeof value === "number" && Number.isFinite(value);
  return (
    <div className="rounded-lg border border-border bg-bg-elevated/40 p-3 relative overflow-hidden">
      {pulse && (
        <motion.span
          className="absolute inset-x-0 top-0 h-px bg-success"
          initial={{ opacity: 0.3 }}
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
        {label}
      </div>
      <div className={`mt-1 text-xl font-extrabold num-tabular ${toneCls[tone]}`}>
        {hasNumeric ? (
          <CountUp value={value as number} suffix={suffix} />
        ) : (
          <span>
            {value ?? "—"}
            {value !== undefined && value !== "—" ? suffix ?? "" : ""}
          </span>
        )}
      </div>
    </div>
  );
}

function KeyValue({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      <span
        className={`text-sm text-text-secondary ${mono ? "font-mono num-tabular" : ""} truncate max-w-[60%] text-right`}
        title={value}
      >
        {value}
      </span>
    </div>
  );
}

function UptimeRow({
  label,
  value,
  tone,
  index,
  suffix,
}: {
  label: string;
  value: number | undefined;
  tone: "primary" | "warning" | "critical" | "muted";
  index: number;
  suffix?: string;
}) {
  const dotCls: Record<typeof tone, string> = {
    primary: "bg-primary",
    warning: "bg-warning",
    critical: "bg-critical",
    muted: "bg-text-muted",
  };
  const hasValue = typeof value === "number" && Number.isFinite(value);
  return (
    <motion.li
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{
        delay: Math.min(0.25, 0.05 + index * 0.04),
        type: "spring",
        stiffness: 220,
        damping: 22,
      }}
      className="flex items-center gap-3"
    >
      <span className={`block h-2.5 w-2.5 rounded-full ${dotCls[tone]}`} />
      <span className="flex-1 text-sm text-text-secondary">{label}</span>
      <span className="num-tabular font-bold text-text">
        {hasValue ? (
          <CountUp value={value as number} suffix={suffix} />
        ) : (
          "—"
        )}
      </span>
    </motion.li>
  );
}

function LatencySpark({ history, online }: { history: number[]; online: boolean }) {
  if (history.length === 0) {
    return (
      <div className="h-16 rounded-lg border border-dashed border-border flex items-center justify-center text-xs text-text-muted">
        Awaiting first sample…
      </div>
    );
  }
  const color = online ? "var(--primary)" : "var(--critical)";
  return (
    <div className="space-y-1">
      <div className="rounded-lg border border-border bg-bg-elevated/40 px-2 py-1.5">
        <Sparkline
          data={history}
          width={320}
          height={48}
          color={color}
          filled
          strokeWidth={1.75}
          className="w-full h-12"
        />
      </div>
      <div className="flex justify-between text-[10px] text-text-muted num-tabular">
        <span>peak {Math.max(...history)} ms</span>
        <span>min {Math.min(...history)} ms</span>
      </div>
    </div>
  );
}

// ─── Throughput chart ─────────────────────────────────────────────────────

type BarHover = { i: number; x: number; w: number; h: number; y: number } | null;

function ThroughputChart({
  points,
  peak,
}: {
  points: ThroughputPoint[];
  peak: number;
}) {
  const [hover, setHover] = useState<BarHover>(null);
  const W = 600;
  const H = 200;
  const padX = 24;
  const padY = 18;
  const innerH = H - padY * 2;
  const max = Math.max(1, peak);
  const segW = (W - padX * 2) / points.length;
  const barWidth = Math.max(2, segW - 1);

  return (
    <div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto"
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="throughput-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#06B6D4" stopOpacity="1" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.6" />
            </linearGradient>
          </defs>

          {/* gridlines */}
          {[0.25, 0.5, 0.75].map((g) => (
            <line
              key={g}
              x1={padX}
              x2={W - padX}
              y1={padY + g * innerH}
              y2={padY + g * innerH}
              stroke="rgba(255,255,255,0.06)"
            />
          ))}

          {points.map((p, i) => {
            const x = padX + i * segW;
            const h = (p.transactions / max) * innerH;
            const y = H - padY - h;

            if (p.transactions === 0) {
              return (
                <rect
                  key={p.minute}
                  x={x}
                  y={H - padY - 1}
                  width={barWidth}
                  height={1}
                  fill="rgba(255,255,255,0.08)"
                  rx="0.5"
                />
              );
            }
            const isHover = hover?.i === i;
            return (
              <motion.rect
                key={p.minute}
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(1, h)}
                fill="url(#throughput-grad)"
                opacity={isHover ? 1 : 0.85}
                rx="1.5"
                initial={{ scaleY: 0, opacity: 0 }}
                animate={{ scaleY: 1, opacity: isHover ? 1 : 0.85 }}
                style={{ transformOrigin: `${x + barWidth / 2}px ${H - padY}px` }}
                transition={{
                  delay: Math.min(0.4, i * 0.012),
                  duration: 0.45,
                  ease: [0.22, 1, 0.36, 1],
                }}
                onMouseEnter={() =>
                  setHover({ i, x: x + barWidth / 2, w: barWidth, h, y })
                }
              />
            );
          })}

          {/* hover highlight */}
          <AnimatePresence>
            {hover && (
              <motion.line
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.1 }}
                x1={hover.x}
                x2={hover.x}
                y1={padY}
                y2={H - padY}
                stroke="rgba(255,255,255,0.18)"
                strokeDasharray="2 3"
              />
            )}
          </AnimatePresence>
        </svg>

        {/* tooltip */}
        <AnimatePresence>
          {hover && points[hover.i] && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12 }}
              className="pointer-events-none absolute rounded-lg border border-border bg-surface-elevated/95 backdrop-blur px-3 py-2 shadow-elevated text-xs"
              style={{
                left: `${(hover.x / W) * 100}%`,
                top: `${(hover.y / H) * 100}%`,
                transform: "translate(-50%, -125%)",
              }}
            >
              <div className="text-[10px] uppercase tracking-wider text-text-muted">
                {new Date(points[hover.i].minute).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="block h-1.5 w-1.5 rounded-full bg-primary" />
                <span className="text-text-secondary">throughput</span>
                <span className="num-tabular font-bold text-text">
                  {points[hover.i].transactions} txn/min
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-2 flex justify-between text-[10px] text-text-muted px-1 num-tabular">
        <span>60 min ago</span>
        <span>30 min ago</span>
        <span>now</span>
      </div>
    </div>
  );
}
