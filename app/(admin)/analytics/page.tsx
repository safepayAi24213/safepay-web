"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

import { admin, formatRWF, type AdminAlert, type AdminTransaction, type GeoResponse, type OverviewResponse } from "@/lib/api";
import { GeoMap } from "@/components/ui/geo-map";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { StatCard } from "@/components/ui/stat-card";
import { CountUp } from "@/components/ui/count-up";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

type RiskKey = "low" | "medium" | "high" | "blocked";

const RISK_COLORS: Record<RiskKey, string> = {
  low: "#10B981",
  medium: "#F59E0B",
  high: "#EF4444",
  blocked: "#DC2626",
};

const RISK_TONE: Record<RiskKey, "success" | "warning" | "danger" | "muted"> = {
  low: "success",
  medium: "warning",
  high: "danger",
  blocked: "danger",
};

export default function AnalyticsPage() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [txns, setTxns] = useState<AdminTransaction[]>([]);
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [geo, setGeo] = useState<GeoResponse | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      admin.overview(),
      admin.transactions({ limit: 200 }),
      admin.alerts({ limit: 200 }),
      admin.geo(),
    ]).then(([o, t, a, g]) => {
      if (cancelled) return;
      setOverview(o);
      setTxns(t.items);
      setAlerts(a.items);
      setGeo(g);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const riskDist = useMemo(() => {
    const d: Record<RiskKey, number> = { low: 0, medium: 0, high: 0, blocked: 0 };
    for (const t of txns) {
      if (t.risk_level && t.risk_level in d) {
        d[t.risk_level as RiskKey]++;
      }
    }
    return d;
  }, [txns]);

  const totalScored = riskDist.low + riskDist.medium + riskDist.high + riskDist.blocked;

  const alertsByLevel = useMemo(() => {
    const d: Record<RiskKey, number> = { low: 0, medium: 0, high: 0, blocked: 0 };
    for (const a of alerts) d[a.level as RiskKey]++;
    return d;
  }, [alerts]);

  const sourceMix = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of txns) {
      m.set(t.source, (m.get(t.source) ?? 0) + parseFloat(t.total));
    }
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [txns]);

  const totalVolume14d = useMemo(() => {
    if (!overview) return 0;
    return overview.trend_14d.reduce((s, p) => s + parseFloat(p.volume || "0"), 0);
  }, [overview]);

  const totalAlerts14d = useMemo(() => {
    if (!overview) return 0;
    return overview.trend_14d.reduce((s, p) => s + p.alerts, 0);
  }, [overview]);

  const totalTxns14d = useMemo(() => {
    if (!overview) return 0;
    return overview.trend_14d.reduce((s, p) => s + p.transactions, 0);
  }, [overview]);

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Fraud trends, risk distribution, and source mix across the platform."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatCard
          label="14d volume"
          value={totalVolume14d}
          prefix="RWF "
          tone="primary"
          hint="Sum of platform throughput"
          sparkline={overview?.trend_14d.map((p) => parseFloat(p.volume || "0")) ?? []}
          index={0}
        />
        <StatCard
          label="14d txns"
          value={totalTxns14d}
          tone="ai"
          hint="Transactions in window"
          sparkline={overview?.trend_14d.map((p) => p.transactions) ?? []}
          index={1}
        />
        <StatCard
          label="14d alerts"
          value={totalAlerts14d}
          tone="warning"
          hint="Fraud signals raised"
          sparkline={overview?.trend_14d.map((p) => p.alerts) ?? []}
          index={2}
        />
        <StatCard
          label="Scored txns"
          value={totalScored}
          tone="success"
          hint={`${alerts.length} alerts on file`}
          index={3}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <MotionCard index={0} className="lg:col-span-2 overflow-hidden">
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
            <RiskBar dist={riskDist} loaded={loaded} />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
              {(["low", "medium", "high", "blocked"] as RiskKey[]).map((k, i) => (
                <RiskCell
                  key={k}
                  label={k}
                  count={riskDist[k]}
                  total={totalScored}
                  color={RISK_COLORS[k]}
                  tone={RISK_TONE[k]}
                  index={i}
                />
              ))}
            </div>
          </div>
        </MotionCard>

        <MotionCard index={1} className="overflow-hidden">
          <div className="px-5 pt-5 pb-3 border-b border-border">
            <h3 className="text-base font-bold text-text">Alerts by severity</h3>
            <p className="text-xs text-text-muted mt-0.5">
              <CountUp value={alerts.length} /> total alerts
            </p>
          </div>
          <ul className="px-5 py-4 space-y-3">
            {(["low", "medium", "high", "blocked"] as RiskKey[]).map((k, i) => (
              <AlertRow
                key={k}
                label={k}
                count={alertsByLevel[k]}
                color={RISK_COLORS[k]}
                index={i}
                total={alerts.length}
              />
            ))}
            {alerts.length === 0 && loaded && (
              <li>
                <EmptyState
                  title="No alerts on file"
                  description="The detection engine has nothing flagged in this window."
                />
              </li>
            )}
          </ul>
        </MotionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mt-5">
        <MotionCard index={2} className="lg:col-span-2 overflow-hidden">
          <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
            <div>
              <h3 className="text-base font-bold text-text">14-day volume &amp; alerts</h3>
              <p className="text-xs text-text-muted mt-0.5">System throughput trend</p>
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
            {loaded && (overview?.trend_14d.length ?? 0) === 0 && (
              <EmptyState
                title="No trend data yet"
                description="Once transactions start flowing the 14-day series will populate."
              />
            )}
            {loaded && overview && overview.trend_14d.length > 0 && (
              <VolumeChart points={overview.trend_14d} />
            )}
          </div>
        </MotionCard>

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
              <EmptyState
                title="No source data"
                description="Volume by provider will appear here once transactions arrive."
              />
            )}
            {sourceMix.map(([src, vol], i) => {
              const max = sourceMix[0]?.[1] ?? 1;
              const pct = Math.round((vol / max) * 100);
              return (
                <motion.li
                  key={src}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    delay: Math.min(0.25, i * 0.05),
                    type: "spring",
                    stiffness: 220,
                    damping: 22,
                    mass: 0.8,
                  }}
                >
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-text font-medium">{src}</span>
                    <span className="text-text-secondary num-tabular">
                      RWF {formatRWF(vol, { hideSign: true })}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-bg-elevated overflow-hidden">
                    <motion.div
                      className="h-full rounded-full"
                      style={{
                        background:
                          "linear-gradient(90deg, var(--primary) 0%, var(--ai) 100%)",
                      }}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{
                        delay: 0.15 + Math.min(0.25, i * 0.05),
                        duration: 0.9,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                  </div>
                </motion.li>
              );
            })}
          </ul>
        </MotionCard>
      </div>

      <MotionCard index={4} className="overflow-hidden mt-5">
        <div className="px-5 pt-5 pb-3 border-b border-border">
          <h3 className="text-base font-bold text-text">Transaction map</h3>
          <p className="text-xs text-text-muted mt-0.5">
            Geographic distribution — where payments happen and where fraud clusters
          </p>
        </div>
        <div className="p-5">
          {!loaded && <Skeleton className="h-56 w-full rounded" />}
          {loaded && <GeoMap points={geo?.points ?? []} />}
        </div>
      </MotionCard>
    </div>
  );
}

// ─── Risk distribution bar ────────────────────────────────────────────────

function RiskBar({
  dist,
  loaded,
}: {
  dist: Record<RiskKey, number>;
  loaded: boolean;
}) {
  const total = dist.low + dist.medium + dist.high + dist.blocked;

  if (!loaded) {
    return <Skeleton className="h-3 rounded-full" />;
  }

  if (total === 0) {
    return <div className="h-3 rounded-full bg-bg-elevated overflow-hidden" />;
  }

  const segments: Array<{ key: RiskKey; pct: number }> = (
    ["low", "medium", "high", "blocked"] as RiskKey[]
  ).map((k) => ({ key: k, pct: (dist[k] / total) * 100 }));

  return (
    <div className="flex h-3 rounded-full bg-bg-elevated overflow-hidden">
      {segments.map((s, i) =>
        s.pct > 0 ? (
          <motion.div
            key={s.key}
            initial={{ width: 0, opacity: 0.4 }}
            animate={{ width: `${s.pct}%`, opacity: 1 }}
            transition={{
              delay: 0.1 + i * 0.08,
              duration: 0.9,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ background: RISK_COLORS[s.key] }}
            title={`${s.key}: ${dist[s.key]} (${s.pct.toFixed(1)}%)`}
          />
        ) : null,
      )}
    </div>
  );
}

function RiskCell({
  label,
  count,
  total,
  color,
  tone,
  index,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
  tone: "success" | "warning" | "danger" | "muted";
  index: number;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const toneText: Record<typeof tone, string> = {
    success: "text-success",
    warning: "text-warning",
    danger: "text-danger",
    muted: "text-text",
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        delay: 0.15 + index * 0.04,
        type: "spring",
        stiffness: 220,
        damping: 22,
        mass: 0.8,
      }}
      whileHover={{ y: -1 }}
      className="rounded-lg border border-border bg-bg-elevated/40 p-3"
    >
      <div className="flex items-center gap-2">
        <span className="block h-2 w-2 rounded-full" style={{ background: color }} />
        <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
          {label}
        </span>
      </div>
      <div className={`mt-1 text-xl font-extrabold num-tabular ${toneText[tone]}`}>
        <CountUp value={count} />
      </div>
      <div className="text-[11px] text-text-muted num-tabular">{pct}%</div>
    </motion.div>
  );
}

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
      transition={{
        delay: 0.1 + index * 0.04,
        type: "spring",
        stiffness: 220,
        damping: 22,
      }}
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
          transition={{
            delay: 0.2 + index * 0.04,
            duration: 0.8,
            ease: [0.22, 1, 0.36, 1],
          }}
        />
      </div>
    </motion.li>
  );
}

// ─── 14-day volume chart with hover ────────────────────────────────────────

type Hover = { i: number; x: number; y: number } | null;

function VolumeChart({ points }: { points: { date: string; transactions: number; alerts: number; volume: string }[] }) {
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

  const volPath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(2)},${c.y.toFixed(2)}`)
    .join(" ");

  const areaPath = `${volPath} L${W - padX},${H - padY} L${padX},${H - padY} Z`;

  return (
    <div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const target = e.currentTarget;
            const rect = target.getBoundingClientRect();
            const sx = ((e.clientX - rect.left) / rect.width) * W;
            // Find nearest index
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

          {/* area fill — animates in after the line draws */}
          <motion.path
            d={areaPath}
            fill="url(#vol-grad-a)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.7, duration: 0.5, ease: "easeOut" }}
          />

          {/* volume line — draws via pathLength */}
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

          {/* alert bars — grow from baseline */}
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
                transition={{
                  delay: 0.5 + i * 0.02,
                  duration: 0.4,
                  ease: "easeOut",
                }}
              />
            );
          })}

          {/* hover marker */}
          <AnimatePresence>
            {hover && (
              <motion.g
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
              >
                <line
                  x1={hover.x}
                  x2={hover.x}
                  y1={padY}
                  y2={H - padY}
                  stroke="rgba(255,255,255,0.18)"
                  strokeDasharray="2 3"
                />
                <circle
                  cx={hover.x}
                  cy={hover.y}
                  r={5}
                  fill="#0B1220"
                  stroke="#06B6D4"
                  strokeWidth={2}
                />
              </motion.g>
            )}
          </AnimatePresence>
        </svg>

        {/* tooltip overlay */}
        <AnimatePresence>
          {hover && points[hover.i] && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12 }}
              className="pointer-events-none absolute -translate-x-1/2 rounded-lg border border-border bg-surface-elevated/95 backdrop-blur px-3 py-2 shadow-elevated text-xs"
              style={{
                left: `${(hover.x / W) * 100}%`,
                top: `${(hover.y / H) * 100}%`,
                transform: "translate(-50%, -130%)",
              }}
            >
              <div className="text-[10px] uppercase tracking-wider text-text-muted">
                {points[hover.i].date}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="block h-1.5 w-1.5 rounded-full bg-secondary" />
                <span className="text-text-secondary">vol</span>
                <span className="num-tabular font-bold text-text">
                  RWF {formatRWF(parseFloat(points[hover.i].volume), { hideSign: true })}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="block h-1.5 w-1.5 rounded-full bg-danger" />
                <span className="text-text-secondary">alerts</span>
                <span className="num-tabular font-bold text-text">
                  {points[hover.i].alerts}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="block h-1.5 w-1.5 rounded-full bg-primary" />
                <span className="text-text-secondary">txns</span>
                <span className="num-tabular font-bold text-text">
                  {points[hover.i].transactions}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex justify-between text-[10px] text-text-muted mt-2 px-1 num-tabular">
        <span>{points[0]?.date.slice(5)}</span>
        <span>{points[Math.floor(points.length / 2)]?.date.slice(5)}</span>
        <span>{points[points.length - 1]?.date.slice(5)}</span>
      </div>
    </div>
  );
}
