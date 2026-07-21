"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

import {
  admin,
  formatRWF,
  type AdminAlert,
  type GeoPoint,
  type GeoResponse,
  type PeriodSummary,
  type PeriodSeries,
} from "@/lib/api";
import { GeoMap } from "@/components/ui/geo-map";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { StatCard } from "@/components/ui/stat-card";
import { CountUp } from "@/components/ui/count-up";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

type RiskKey = "low" | "medium" | "high" | "blocked";
const RISK_KEYS: RiskKey[] = ["low", "medium", "high", "blocked"];

const RISK_COLORS: Record<RiskKey, string> = {
  low: "#10B981",
  medium: "#F59E0B",
  high: "#EF4444",
  blocked: "#DC2626",
};

type PeriodKey = "today" | "week" | "month" | "custom";

export default function AnalyticsPage() {
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const [summary, setSummary] = useState<PeriodSummary | null>(null);
  const [series, setSeries] = useState<PeriodSeries | null>(null);
  const [geo, setGeo] = useState<GeoResponse | null>(null);
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  const now0 = new Date();
  const todayStr = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, "0")}-${String(now0.getDate()).padStart(2, "0")}`;

  const range = useMemo(() => {
    const now = new Date();
    if (period === "today") {
      const s = new Date(now);
      s.setHours(0, 0, 0, 0);
      return { start: s.toISOString(), end: now.toISOString(), bucket: "hour" as const, label: "Today" };
    }
    if (period === "week") {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      s.setHours(0, 0, 0, 0);
      return { start: s.toISOString(), end: now.toISOString(), bucket: "day" as const, label: "Last 7 days" };
    }
    if (period === "month") {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: s.toISOString(), end: now.toISOString(), bucket: "day" as const, label: "This month" };
    }
    if (customStart && customEnd) {
      const s = new Date(`${customStart}T00:00:00`);
      const e = new Date(`${customEnd}T23:59:59`);
      const days = (e.getTime() - s.getTime()) / 86_400_000;
      return { start: s.toISOString(), end: e.toISOString(), bucket: (days <= 2 ? "hour" : "day") as "hour" | "day", label: "Custom range" };
    }
    return null;
  }, [period, customStart, customEnd]);

  const rangeKey = range ? `${range.start}|${range.end}|${range.bucket}` : null;
  const loaded = rangeKey !== null && loadedFor === rangeKey;

  useEffect(() => {
    if (!range || !rangeKey) return;
    let cancelled = false;
    Promise.all([
      admin.periodSummary(range.start, range.end),
      admin.periodSeries(range.start, range.end, range.bucket),
      admin.geo(range.start, range.end),
      admin.alerts({ start: range.start, end: range.end, limit: 300 }),
    ])
      .then(([s, se, g, a]) => {
        if (cancelled) return;
        setSummary(s);
        setSeries(se);
        setGeo(g);
        setAlerts(a.items);
        setLoadedFor(rangeKey);
      })
      .catch(() => {
        if (!cancelled) setLoadedFor(rangeKey);
      });
    return () => {
      cancelled = true;
    };
  }, [range, rangeKey]);

  const riskDist = useMemo(() => {
    const d: Record<RiskKey, number> = { low: 0, medium: 0, high: 0, blocked: 0 };
    if (summary) for (const k of RISK_KEYS) d[k] = summary.risk_dist[k] ?? 0;
    return d;
  }, [summary]);
  const totalScored = riskDist.low + riskDist.medium + riskDist.high + riskDist.blocked;

  const alertsByLevel = useMemo(() => {
    const d: Record<RiskKey, number> = { low: 0, medium: 0, high: 0, blocked: 0 };
    if (summary) for (const k of RISK_KEYS) d[k] = summary.alerts_by_level[k] ?? 0;
    return d;
  }, [summary]);

  const sourceMix = useMemo(
    () =>
      (summary?.source_mix ?? [])
        .map((s) => [s.source, parseFloat(s.volume)] as [string, number])
        .sort((a, b) => b[1] - a[1]),
    [summary],
  );

  // Shape the trend series for the chart, with a short bucket label.
  const trendPoints = useMemo(() => {
    if (!series) return [];
    return series.points.map((p) => {
      const d = new Date(p.bucket);
      const label =
        series.bucket === "hour"
          ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
          : `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return { label, transactions: p.transactions, alerts: p.alerts, volume: p.volume };
    });
  }, [series]);

  const flaggedPct = summary?.flagged_rate ?? 0;

  // Detection-quality metrics (avg confidence normalized: stored 0–100).
  const avgConfidence = useMemo(() => {
    if (alerts.length === 0) return 0;
    const sum = alerts.reduce((acc, a) => {
      const c = parseFloat(a.confidence) || 0;
      return acc + (c > 1 ? c : c * 100);
    }, 0);
    return Math.round(sum / alerts.length);
  }, [alerts]);

  const highRiskShare =
    totalScored > 0 ? Math.round(((riskDist.high + riskDist.blocked) / totalScored) * 100) : 0;
  const alertsPer1k =
    summary && summary.transactions > 0
      ? Math.round((summary.alerts / summary.transactions) * 1000)
      : 0;
  const scoredCoverage =
    summary && summary.transactions > 0
      ? Math.round((totalScored / summary.transactions) * 100)
      : 0;

  // Top geographic fraud hotspots.
  const topFraud = useMemo(
    () =>
      (geo?.points ?? [])
        .filter((p) => p.fraud_count > 0)
        .sort((a, b) => b.fraud_count - a.fraud_count)
        .slice(0, 6),
    [geo],
  );
  const totalFraudHits = useMemo(
    () => (geo?.points ?? []).reduce((s, p) => s + p.fraud_count, 0),
    [geo],
  );

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle={`Fraud trends, risk distribution, and geographic spread — ${range?.label ?? ""}.`}
        action={
          <PeriodControl
            period={period}
            setPeriod={setPeriod}
            customStart={customStart}
            customEnd={customEnd}
            setCustomStart={setCustomStart}
            setCustomEnd={setCustomEnd}
            todayStr={todayStr}
          />
        }
      />

      {period === "custom" && !range ? (
        <MotionCard index={0} interactive={false} className="p-8 text-center text-sm text-text-muted">
          Choose a start and end date to load analytics.
        </MotionCard>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            <StatCard
              label="Volume"
              value={summary ? parseFloat(summary.volume) : 0}
              prefix="RWF "
              tone="primary"
              hint="Throughput this period"
              sparkline={trendPoints.map((p) => parseFloat(p.volume || "0"))}
              index={0}
            />
            <StatCard
              label="Transactions"
              value={summary?.transactions ?? 0}
              tone="ai"
              hint={`${summary?.new_users ?? 0} new subscribers`}
              sparkline={trendPoints.map((p) => p.transactions)}
              index={1}
            />
            <StatCard
              label="Alerts raised"
              value={summary?.alerts ?? 0}
              tone="warning"
              hint={`${flaggedPct}% flagged rate`}
              sparkline={trendPoints.map((p) => p.alerts)}
              index={2}
            />
            <StatCard
              label="High-risk txns"
              value={summary?.high_risk ?? 0}
              tone="danger"
              hint={`of ${totalScored} scored`}
              index={3}
            />
          </div>

          {/* Detection quality */}
          <MotionCard index={0} interactive={false} className="overflow-hidden mb-5">
            <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text">Detection quality</h3>
                <p className="text-xs text-text-muted mt-0.5">How hard the engine is working this period</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                <span className="block h-1.5 w-1.5 rounded-full bg-ai animate-pulse" />
                model
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-5 divide-y divide-border lg:divide-y-0 lg:divide-x">
              <QualityMetric label="Flagged rate" value={`${flaggedPct}%`} tone="warning" barPct={Math.min(100, flaggedPct)} loaded={loaded} />
              <QualityMetric label="High-risk share" value={`${highRiskShare}%`} tone="danger" barPct={highRiskShare} loaded={loaded} />
              <QualityMetric label="Avg confidence" value={`${avgConfidence}%`} tone="ai" barPct={avgConfidence} loaded={loaded} />
              <QualityMetric label="Scored coverage" value={`${scoredCoverage}%`} tone="success" barPct={scoredCoverage} loaded={loaded} />
              <QualityMetric label="Alerts / 1k txns" value={`${alertsPer1k}`} tone="primary" barPct={Math.min(100, alertsPer1k)} loaded={loaded} />
            </div>
          </MotionCard>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Risk donut */}
            <MotionCard index={0} className="overflow-hidden">
              <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
                <div>
                  <h3 className="text-base font-bold text-text">Risk distribution</h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    <CountUp value={totalScored} /> scored transactions
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  <span className="block h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
                  live
                </span>
              </div>
              <div className="p-5">
                {!loaded ? (
                  <Skeleton className="mx-auto h-44 w-44 rounded-full" />
                ) : totalScored === 0 ? (
                  <EmptyState title="No scored transactions" description="Nothing was risk-scored in this period." />
                ) : (
                  <>
                    <RiskDonut dist={riskDist} total={totalScored} />
                    <div className="mt-5 space-y-2">
                      {RISK_KEYS.map((k) => {
                        const pct = totalScored > 0 ? Math.round((riskDist[k] / totalScored) * 100) : 0;
                        return (
                          <div key={k} className="flex items-center gap-2.5 text-sm">
                            <span className="block h-2.5 w-2.5 rounded-full" style={{ background: RISK_COLORS[k] }} />
                            <span className="flex-1 capitalize text-text-secondary">{k}</span>
                            <span className="num-tabular font-bold text-text">{riskDist[k]}</span>
                            <span className="w-9 text-right num-tabular text-xs text-text-muted">{pct}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </MotionCard>

            {/* Trend */}
            <MotionCard index={1} className="lg:col-span-2 overflow-hidden">
              <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
                <div>
                  <h3 className="text-base font-bold text-text">Volume &amp; alerts trend</h3>
                  <p className="text-xs text-text-muted mt-0.5">{range?.label} · {series?.bucket === "hour" ? "hourly" : "daily"}</p>
                </div>
                <div className="flex gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary">
                    <span className="block h-2 w-2 rounded-full bg-secondary" /> volume
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-text-secondary">
                    <span className="block h-2 w-2 rounded-full bg-danger" /> alerts
                  </span>
                </div>
              </div>
              <div className="p-5">
                {!loaded && <Skeleton className="h-56 w-full rounded" />}
                {loaded && trendPoints.length === 0 && (
                  <EmptyState title="No trend data yet" description="Once transactions flow in this window the series will populate." />
                )}
                {loaded && trendPoints.length > 0 && <VolumeChart points={trendPoints} />}
              </div>
            </MotionCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-5">
            {/* Alerts by severity */}
            <MotionCard index={2} className="overflow-hidden">
              <div className="px-5 pt-5 pb-3 border-b border-border">
                <h3 className="text-base font-bold text-text">Alerts by severity</h3>
                <p className="text-xs text-text-muted mt-0.5">
                  <CountUp value={summary?.alerts ?? 0} /> total alerts
                </p>
              </div>
              <ul className="px-5 py-4 space-y-3">
                {RISK_KEYS.map((k, i) => (
                  <AlertRow key={k} label={k} count={alertsByLevel[k]} color={RISK_COLORS[k]} index={i} total={summary?.alerts ?? 0} />
                ))}
                {(summary?.alerts ?? 0) === 0 && loaded && (
                  <li>
                    <EmptyState title="No alerts on file" description="The detection engine has nothing flagged in this window." />
                  </li>
                )}
              </ul>
            </MotionCard>

            {/* Source mix */}
            <MotionCard index={3} className="overflow-hidden">
              <div className="px-5 pt-5 pb-3 border-b border-border">
                <h3 className="text-base font-bold text-text">Volume by source</h3>
                <p className="text-xs text-text-muted mt-0.5">RWF total per provider</p>
              </div>
              <ul className="px-5 py-4 space-y-3">
                {!loaded && (
                  <>
                    <Skeleton className="h-7 rounded" />
                    <Skeleton className="h-7 rounded" />
                    <Skeleton className="h-7 rounded" />
                  </>
                )}
                {loaded && sourceMix.length === 0 && (
                  <EmptyState title="No source data" description="Volume by provider will appear here once transactions arrive." />
                )}
                {sourceMix.map(([src, vol], i) => {
                  const max = sourceMix[0]?.[1] ?? 1;
                  const pct = max > 0 ? Math.round((vol / max) * 100) : 0;
                  return (
                    <motion.li
                      key={src}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: Math.min(0.25, i * 0.05), type: "spring", stiffness: 220, damping: 22, mass: 0.8 }}
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-text font-medium">{src}</span>
                        <span className="text-text-secondary num-tabular">RWF {formatRWF(vol, { hideSign: true })}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-bg-elevated overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: "linear-gradient(90deg, var(--primary) 0%, var(--ai) 100%)" }}
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ delay: 0.15 + Math.min(0.25, i * 0.05), duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </div>
                    </motion.li>
                  );
                })}
              </ul>
            </MotionCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mt-5">
            <MotionCard index={4} className="lg:col-span-2 overflow-hidden">
              <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
                <div>
                  <h3 className="text-base font-bold text-text">Sender location map</h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    Where senders initiated payments (device GPS) — not the recipient&apos;s location
                  </p>
                </div>
                <span className="text-[11px] text-text-muted num-tabular">
                  {geo?.points.length ?? 0} location{(geo?.points.length ?? 0) === 1 ? "" : "s"}
                </span>
              </div>
              <div className="p-5">
                {!loaded && <Skeleton className="h-56 w-full rounded" />}
                {loaded && <GeoMap points={geo?.points ?? []} />}
              </div>
            </MotionCard>

            {/* Top fraud locations */}
            <MotionCard index={5} className="overflow-hidden">
              <div className="px-5 pt-5 pb-3 border-b border-border">
                <h3 className="text-base font-bold text-text">Top fraud locations</h3>
                <p className="text-xs text-text-muted mt-0.5">
                  <CountUp value={totalFraudHits} /> fraud hit{totalFraudHits === 1 ? "" : "s"} mapped
                </p>
              </div>
              <ul className="px-5 py-4 space-y-3">
                {!loaded && (
                  <>
                    <Skeleton className="h-9 rounded" />
                    <Skeleton className="h-9 rounded" />
                    <Skeleton className="h-9 rounded" />
                  </>
                )}
                {loaded && topFraud.length === 0 && (
                  <EmptyState title="No fraud hotspots" description="No fraud was geo-tagged in this period." />
                )}
                {loaded &&
                  topFraud.map((p, i) => (
                    <FraudLocationRow key={`${p.latitude},${p.longitude}`} point={p} rank={i + 1} totalFraud={totalFraudHits} index={i} />
                  ))}
              </ul>
            </MotionCard>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Period control ────────────────────────────────────────────────────────

function PeriodControl({
  period,
  setPeriod,
  customStart,
  customEnd,
  setCustomStart,
  setCustomEnd,
  todayStr,
}: {
  period: PeriodKey;
  setPeriod: (p: PeriodKey) => void;
  customStart: string;
  customEnd: string;
  setCustomStart: (v: string) => void;
  setCustomEnd: (v: string) => void;
  todayStr: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
        {(["today", "week", "month", "custom"] as PeriodKey[]).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              period === p ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
            }`}
          >
            {p === "today" ? "Today" : p === "week" ? "7 days" : p === "month" ? "This month" : "Custom"}
          </button>
        ))}
      </div>
      {period === "custom" && (
        <div className="flex items-center gap-1">
          <input
            type="date"
            value={customStart}
            max={customEnd || todayStr}
            onChange={(e) => setCustomStart(e.target.value)}
            style={{ colorScheme: "dark" }}
            className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs text-text outline-none focus:border-primary"
          />
          <span className="text-text-muted">–</span>
          <input
            type="date"
            value={customEnd}
            min={customStart || undefined}
            max={todayStr}
            onChange={(e) => setCustomEnd(e.target.value)}
            style={{ colorScheme: "dark" }}
            className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs text-text outline-none focus:border-primary"
          />
        </div>
      )}
    </div>
  );
}

// ─── Risk donut ────────────────────────────────────────────────────────────

function RiskDonut({ dist, total }: { dist: Record<RiskKey, number>; total: number }) {
  const size = 176;
  const stroke = 22;
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const cx = size / 2;

  const present = RISK_KEYS.filter((k) => dist[k] > 0);
  const fracs = present.map((k) => dist[k] / total);
  const segs = present.map((k, i) => ({
    key: k,
    frac: fracs[i],
    start: fracs.slice(0, i).reduce((a, b) => a + b, 0),
  }));

  const topKey = RISK_KEYS.reduce((a, b) => (dist[b] > dist[a] ? b : a), "low" as RiskKey);
  const topPct = total > 0 ? Math.round((dist[topKey] / total) * 100) : 0;

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} opacity={0.5} />
        {segs.map((s, i) => {
          const len = s.frac * C;
          return (
            <motion.circle
              key={s.key}
              cx={cx}
              cy={cx}
              r={r}
              fill="none"
              stroke={RISK_COLORS[s.key]}
              strokeWidth={stroke}
              strokeLinecap="butt"
              strokeDasharray={`${len} ${C - len}`}
              transform={`rotate(${s.start * 360} ${cx} ${cx})`}
              initial={{ strokeDashoffset: len }}
              animate={{ strokeDashoffset: 0 }}
              transition={{ delay: 0.15 + i * 0.12, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-3xl font-extrabold num-tabular text-text">
          <CountUp value={total} />
        </div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">scored</div>
        <div className="mt-1 text-[11px] capitalize" style={{ color: RISK_COLORS[topKey] }}>
          {topPct}% {topKey}
        </div>
      </div>
    </div>
  );
}

// ─── Detection-quality metric ──────────────────────────────────────────────

const TONE_COLOR: Record<string, string> = {
  primary: "#06B6D4",
  ai: "#8B5CF6",
  success: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
};

function QualityMetric({
  label,
  value,
  tone,
  barPct,
  loaded,
}: {
  label: string;
  value: string;
  tone: keyof typeof TONE_COLOR;
  barPct: number;
  loaded: boolean;
}) {
  const color = TONE_COLOR[tone];
  return (
    <div className="p-4">
      <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</div>
      <div className="mt-1 text-2xl font-extrabold num-tabular" style={{ color }}>
        {loaded ? value : "—"}
      </div>
      <div className="mt-2 h-1 rounded-full bg-bg-elevated overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: loaded ? `${Math.max(0, Math.min(100, barPct))}%` : 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}

// ─── Top-fraud-location row ─────────────────────────────────────────────────

function FraudLocationRow({
  point,
  rank,
  totalFraud,
  index,
}: {
  point: GeoPoint;
  rank: number;
  totalFraud: number;
  index: number;
}) {
  const share = totalFraud > 0 ? Math.round((point.fraud_count / totalFraud) * 100) : 0;
  const coords = `${point.latitude.toFixed(3)}, ${point.longitude.toFixed(3)}`;
  return (
    <motion.li
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.05 + index * 0.05, type: "spring", stiffness: 220, damping: 22 }}
      className="flex items-center gap-3"
    >
      <span className="grid h-6 w-6 flex-none place-items-center rounded-md bg-danger/15 text-[11px] font-bold text-danger">
        {rank}
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-mono text-xs text-text truncate">{coords}</div>
        <div className="text-[11px] text-text-muted num-tabular">
          {point.count} txn{point.count === 1 ? "" : "s"} · RWF {formatRWF(point.total_amount, { hideSign: true })}
        </div>
      </div>
      <div className="text-right">
        <div className="num-tabular font-bold text-danger">{point.fraud_count}</div>
        <div className="text-[10px] text-text-muted num-tabular">{share}%</div>
      </div>
    </motion.li>
  );
}

// ─── Alerts-by-severity row ────────────────────────────────────────────────

function AlertRow({
  label,
  count,
  color,
  index,
  total,
}: {
  label: string;
  count: number;
  color: string;
  index: number;
  total: number;
}) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <motion.li
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.1 + index * 0.04, type: "spring", stiffness: 220, damping: 22 }}
      className="space-y-1"
    >
      <div className="flex items-center gap-3">
        <span className="block h-2.5 w-2.5 rounded-full" style={{ background: color }} />
        <span className="flex-1 text-sm text-text-secondary capitalize">{label}</span>
        <span className="num-tabular font-bold text-text">
          <CountUp value={count} />
        </span>
      </div>
      <div className="h-1 rounded-full bg-bg-elevated overflow-hidden ml-[22px]">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ delay: 0.2 + index * 0.04, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </motion.li>
  );
}

// ─── Volume + alerts chart with hover ──────────────────────────────────────

type Hover = { i: number; x: number; y: number } | null;
type TrendPoint = { label: string; transactions: number; alerts: number; volume: string };

function VolumeChart({ points }: { points: TrendPoint[] }) {
  const [hover, setHover] = useState<Hover>(null);

  const W = 600;
  const H = 220;
  const padX = 28;
  const padY = 20;
  const innerH = H - padY * 2;

  const stepX = (W - padX * 2) / Math.max(1, points.length - 1);
  const vols = points.map((p) => parseFloat(p.volume));
  const maxV = Math.max(1, ...vols);
  const maxA = Math.max(1, ...points.map((p) => p.alerts));

  const coords = points.map((p, i) => {
    const x = padX + i * stepX;
    const v = parseFloat(p.volume);
    const y = H - padY - (v / maxV) * innerH;
    return { x, y };
  });

  const volPath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(2)},${c.y.toFixed(2)}`).join(" ");
  const areaPath = `${volPath} L${W - padX},${H - padY} L${padX},${H - padY} Z`;

  return (
    <div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const sx = ((e.clientX - rect.left) / rect.width) * W;
            let nearest = 0;
            let best = Infinity;
            for (let i = 0; i < coords.length; i++) {
              const d = Math.abs(coords[i].x - sx);
              if (d < best) {
                best = d;
                nearest = i;
              }
            }
            setHover({ i: nearest, x: coords[nearest].x, y: coords[nearest].y });
          }}
        >
          <defs>
            <linearGradient id="vol-grad-a" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="vol-line-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#06B6D4" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75].map((g) => (
            <line key={g} x1={padX} x2={W - padX} y1={padY + g * innerH} y2={padY + g * innerH} stroke="rgba(255,255,255,0.06)" />
          ))}

          <motion.path d={areaPath} fill="url(#vol-grad-a)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 0.5, ease: "easeOut" }} />

          <motion.path
            d={volPath}
            stroke="url(#vol-line-grad)"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />

          {points.map((p, i) => {
            if (p.alerts === 0) return null;
            const x = padX + i * stepX - 3;
            const h = (p.alerts / maxA) * innerH * 0.5;
            const y = H - padY - h;
            return (
              <motion.rect
                key={i}
                x={x}
                y={y}
                width={6}
                height={h}
                fill="#EF4444"
                opacity="0.85"
                rx="1"
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                style={{ transformOrigin: `${x + 3}px ${H - padY}px` }}
                transition={{ delay: 0.5 + i * 0.02, duration: 0.4, ease: "easeOut" }}
              />
            );
          })}

          <AnimatePresence>
            {hover && (
              <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                <line x1={hover.x} x2={hover.x} y1={padY} y2={H - padY} stroke="rgba(255,255,255,0.18)" strokeDasharray="2 3" />
                <circle cx={hover.x} cy={hover.y} r={5} fill="#0B1220" stroke="#06B6D4" strokeWidth={2} />
              </motion.g>
            )}
          </AnimatePresence>
        </svg>

        <AnimatePresence>
          {hover && points[hover.i] && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12 }}
              className="pointer-events-none absolute -translate-x-1/2 rounded-lg border border-border bg-surface-elevated/95 backdrop-blur px-3 py-2 shadow-elevated text-xs"
              style={{ left: `${(hover.x / W) * 100}%`, top: `${(hover.y / H) * 100}%`, transform: "translate(-50%, -130%)" }}
            >
              <div className="text-[10px] uppercase tracking-wider text-text-muted">{points[hover.i].label}</div>
              <div className="mt-1 flex items-center gap-2">
                <span className="block h-1.5 w-1.5 rounded-full bg-secondary" />
                <span className="text-text-secondary">vol</span>
                <span className="num-tabular font-bold text-text">RWF {formatRWF(parseFloat(points[hover.i].volume), { hideSign: true })}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="block h-1.5 w-1.5 rounded-full bg-danger" />
                <span className="text-text-secondary">alerts</span>
                <span className="num-tabular font-bold text-text">{points[hover.i].alerts}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="block h-1.5 w-1.5 rounded-full bg-primary" />
                <span className="text-text-secondary">txns</span>
                <span className="num-tabular font-bold text-text">{points[hover.i].transactions}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex justify-between text-[10px] text-text-muted mt-2 px-1 num-tabular">
        <span>{points[0]?.label}</span>
        <span>{points[Math.floor(points.length / 2)]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}
