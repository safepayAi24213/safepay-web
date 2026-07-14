"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";

import { system, type SystemInfo, operations, type OperationsHealth, type PingResult, type ThroughputPoint } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { CountUp } from "@/components/ui/count-up";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Sparkline } from "@/components/ui/sparkline";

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
              className="pointer-events-none absolute rounded-lg border border-border bg-surface-elevated/95 backdrop-blur px-3 py-2 shadow-elevated text-xs z-20"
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

// ─── Operations Page ───────────────────────────────────────────────────────

export default function OperationsPage() {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [health, setHealth] = useState<OperationsHealth | null>(null);
  const [ping, setPing] = useState<PingResult | null>(null);
  const [pingHistory, setPingHistory] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sysInfo, opHealth, pingResult] = await Promise.all([
        system.info(),
        operations.health(),
        operations.ping(),
      ]);
      setInfo(sysInfo);
      setHealth(opHealth);
      setPing(pingResult);
      setPingHistory((prev) => {
        const next = [...prev, pingResult.latency_ms];
        return next.slice(-30);
      });
    } catch (err) {
      console.error("Failed to load operations metrics:", err);
      setError(err instanceof Error ? err.message : "Failed to load system metrics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 15000);
    return () => clearInterval(interval);
  }, [loadData]);

  const systemsOperational = useMemo(() => {
    if (!ping) return false;
    return ping.ok && health?.api_ok;
  }, [ping, health]);

  const peakThroughput = useMemo(() => {
    if (!health) return 0;
    return health.throughput_60m.reduce((m, p) => Math.max(m, p.transactions), 0);
  }, [health]);

  const avgPing = useMemo(() => {
    if (pingHistory.length === 0) return null;
    const sum = pingHistory.reduce((a, b) => a + b, 0);
    return Math.round(sum / pingHistory.length);
  }, [pingHistory]);

  const pingTone = useMemo(() => {
    if (!ping) return "muted" as const;
    if (!ping.ok) return "critical" as const;
    if (ping.latency_ms < 150) return "success" as const;
    if (ping.latency_ms < 500) return "warning" as const;
    return "danger" as const;
  }, [ping]);

  if (loading && !info) {
    return (
      <div className="space-y-6">
        <PageHeader title="System & Performance" subtitle="Operations" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !info || !health) {
    return (
      <div className="space-y-6">
        <PageHeader title="System & Performance" subtitle="Operations" />
        <EmptyState
          title="Could not load system details"
          description={error ?? "An unexpected error occurred while loading diagnostic info."}
          action={
            <button
              onClick={loadData}
              className="mt-4 px-4 h-10 rounded-lg bg-primary text-[#0B1220] font-semibold text-xs hover:brightness-110 active:scale-98 transition cursor-pointer"
            >
              Retry Connection
            </button>
          }
        />
      </div>
    );
  }

  const envColor =
    info.environment === "production"
      ? "text-danger"
      : info.environment === "staging"
        ? "text-warning"
        : "text-primary";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="System & Performance"
          subtitle="Operations"
        />
        <button
          onClick={loadData}
          disabled={loading}
          className="h-10 px-4 rounded-lg border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text transition active:scale-98 disabled:opacity-50 cursor-pointer"
        >
          {loading ? "Refreshing..." : "Refresh now"}
        </button>
      </div>

      {/* ─── Overall System Status Banner ────────────────────────────────── */}
      <MotionCard index={0} className="relative overflow-hidden border border-border/80">
        <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[10px] font-bold text-text-muted/65 uppercase tracking-wide">
              Overall System Status
            </div>
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${systemsOperational ? "bg-success animate-pulse" : "bg-danger animate-pulse"}`} />
              <h2 className="text-xl font-black text-text tracking-tight">
                {systemsOperational ? "ALL SYSTEMS OPERATIONAL" : "SYSTEM PERFORMANCE DEGRADED"}
              </h2>
            </div>
            <p className="text-xs text-text-muted">
              Monitoring active transactions routing, rule validations, and ML classification pipelines.
            </p>
          </div>
          <div className="shrink-0 flex items-center gap-3">
            <div className="text-right">
              <div className="text-[9px] font-bold text-text-muted uppercase tracking-wider">API Latency</div>
              <div className="text-lg font-bold text-text num-tabular">{ping?.latency_ms ?? "—"} ms</div>
            </div>
            <div className="h-8 w-px bg-border/40" />
            <div className="text-right">
              <div className="text-[9px] font-bold text-text-muted uppercase tracking-wider">API Environment</div>
              <div className={`text-lg font-bold uppercase ${envColor}`}>{info.environment}</div>
            </div>
          </div>
        </div>
      </MotionCard>

      {/* ─── Key Performance Indicators (KPIs) ───────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MotionCard index={1} className="p-4 relative overflow-hidden">
          <div className="text-[9px] font-bold text-text-muted/65 uppercase tracking-wide">
            Total Transactions
          </div>
          <div className="mt-2 text-2xl font-black text-text num-tabular">
            <CountUp value={info.transactions_total} />
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            Stored in database lifetime
          </div>
        </MotionCard>

        <MotionCard index={2} className="p-4 relative overflow-hidden">
          <div className="text-[9px] font-bold text-text-muted/65 uppercase tracking-wide">
            Pending Fraud Alerts
          </div>
          <div className="mt-2 text-2xl font-black text-warning num-tabular">
            <CountUp value={info.alerts_by_status.pending} />
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            Awaiting manual analyst review
          </div>
        </MotionCard>

        <MotionCard index={3} className="p-4 relative overflow-hidden">
          <div className="text-[9px] font-bold text-text-muted/65 uppercase tracking-wide">
            Confirmed Fraud
          </div>
          <div className="mt-2 text-2xl font-black text-danger num-tabular">
            <CountUp value={info.alerts_by_status.reported} />
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            Reported or auto-blocked as fraud
          </div>
        </MotionCard>

        <MotionCard index={4} className="p-4 relative overflow-hidden">
          <div className="text-[9px] font-bold text-text-muted/65 uppercase tracking-wide">
            Active Merchants
          </div>
          <div className="mt-2 text-2xl font-black text-success num-tabular">
            <CountUp value={info.billers_active} />
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            Configured billers and payees
          </div>
        </MotionCard>
      </div>

      {/* ─── Throughput & Latency Charts ────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <MotionCard index={5} className="lg:col-span-2 overflow-hidden border border-border/80">
          <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
            <div>
              <h3 className="text-base font-bold text-text">Transaction throughput — last 60 minutes</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Per-minute transaction count, a proxy for cache/edge load
              </p>
            </div>
            <span className="text-[11px] text-text-muted num-tabular">
              peak <span className="text-text font-bold">{peakThroughput}</span> txn/min
            </span>
          </div>
          <div className="p-5">
            {health.throughput_60m.length > 0 &&
              !health.throughput_60m.every((p) => p.transactions === 0) ? (
                <ThroughputChart points={health.throughput_60m} peak={peakThroughput} />
              ) : (
                <EmptyState
                  title="Quiet hour"
                  description="No transaction activity recorded in the last 60 minutes."
                />
              )}
          </div>
        </MotionCard>

        <MotionCard index={6} className="overflow-hidden border border-border/80">
          <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
            <div>
              <h3 className="text-base font-bold text-text">Processing Latency</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Live ping response metrics from core gateways
              </p>
            </div>
            <LiveBadge online={!!ping?.ok} loading={loading} />
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Stat
                label="Last Latency"
                value={ping?.latency_ms}
                suffix=" ms"
                tone={pingTone}
                pulse={!!ping?.ok}
              />
              <Stat
                label="Rolling Avg"
                value={avgPing ?? undefined}
                suffix=" ms"
                tone="muted"
              />
              <Stat
                label="HTTP Status"
                value={ping ? String(ping.status) : "—"}
                tone="muted"
              />
              <Stat
                label="Samples"
                value={pingHistory.length > 0 ? `${pingHistory.length}/30` : "0"}
                tone="muted"
              />
            </div>
            <LatencySpark history={pingHistory} online={!!ping?.ok} />
          </div>
        </MotionCard>
      </div>
    </div>
  );
}
