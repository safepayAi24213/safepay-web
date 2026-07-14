"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

import {
  admin,
  formatRWF,
  formatRelative,
  type AdminTransaction,
  type GeoResponse,
  type PeriodSeries,
  type PeriodSummary,
  type TrendPoint,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { RiskBadge, StatusBadge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { CountUp } from "@/components/ui/count-up";
import { EmptyState } from "@/components/ui/empty-state";
import { GeoMap } from "@/components/ui/geo-map";

type RiskKey = "low" | "medium" | "high" | "blocked";
const RISK_COLORS: Record<RiskKey, string> = {
  low: "#10B981",
  medium: "#F59E0B",
  high: "#EF4444",
  blocked: "#7C3AED",
};
const RISK_KEYS: RiskKey[] = ["low", "medium", "high", "blocked"];

const RECENT_LIMIT = 5;

export default function DashboardPage() {
  const [feed, setFeed] = useState<AdminTransaction[]>([]);
  // Track which feed ids we've already seen, so newly arriving rows can animate in.
  const seenFeedIdsRef = useRef<Set<string>>(new Set());
  const [newFeedIds, setNewFeedIds] = useState<Set<string>>(new Set());

  // Poll the latest 5 transactions across the platform every 3s.
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const t = await admin.transactions({ limit: RECENT_LIMIT });
        if (cancelled) return;
        // Detect new feed ids vs. previously seen ones so they can animate in.
        const incoming = t.items;
        const seen = seenFeedIdsRef.current;
        const justAppeared = new Set<string>();
        for (const row of incoming) {
          if (!seen.has(row.id)) justAppeared.add(row.id);
        }
        if (seen.size === 0) {
          incoming.forEach((row) => seen.add(row.id));
          setNewFeedIds(new Set());
        } else {
          justAppeared.forEach((id) => seen.add(id));
          setNewFeedIds(justAppeared);
        }
        setFeed(incoming);
      } catch {
        // ignore transient errors; keep polling
      }
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  // ─── Greeting + period filter ─────────────────────────────────────
  const { user } = useAuth();
  const greeting = useMemo(() => {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }, []);

  const [period, setPeriod] = useState<"today" | "month" | "custom">("today");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [summary, setSummary] = useState<PeriodSummary | null>(null);

  // Local YYYY-MM-DD for today — caps the date pickers (no future dates).
  const now0 = new Date();
  const todayStr = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, "0")}-${String(now0.getDate()).padStart(2, "0")}`;

  const range = useMemo(() => {
    const now = new Date();
    if (period === "today") {
      const s = new Date(now);
      s.setHours(0, 0, 0, 0);
      return { start: s.toISOString(), end: now.toISOString(), label: "Today" };
    }
    if (period === "month") {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: s.toISOString(), end: now.toISOString(), label: "This month" };
    }
    if (customStart && customEnd) {
      const s = new Date(`${customStart}T00:00:00`);
      const e = new Date(`${customEnd}T23:59:59`);
      return { start: s.toISOString(), end: e.toISOString(), label: "Custom range" };
    }
    return null;
  }, [period, customStart, customEnd]);

  // Everything in the summary + snapshot + map + trend is scoped to the range.
  const [geo, setGeo] = useState<GeoResponse | null>(null);
  const [series, setSeries] = useState<PeriodSeries | null>(null);
  useEffect(() => {
    if (!range) return;
    let cancelled = false;
    // Short ranges (≤ 36h, e.g. Today) bucket hourly; longer ranges daily.
    const spanMs = new Date(range.end).getTime() - new Date(range.start).getTime();
    const unit = spanMs <= 36 * 3600 * 1000 ? "hour" : "day";
    admin
      .periodSummary(range.start, range.end)
      .then((r) => !cancelled && setSummary(r))
      .catch(() => !cancelled && setSummary(null));
    admin
      .geo(range.start, range.end)
      .then((g) => !cancelled && setGeo(g))
      .catch(() => !cancelled && setGeo(null));
    admin
      .periodSeries(range.start, range.end, unit)
      .then((s) => !cancelled && setSeries(s))
      .catch(() => !cancelled && setSeries(null));
    return () => {
      cancelled = true;
    };
  }, [range]);

  // Map the period series into the trend chart's point shape.
  const trendPoints: TrendPoint[] = (series?.points ?? []).map((p) => ({
    date: p.bucket,
    transactions: p.transactions,
    alerts: p.alerts,
    volume: p.volume,
  }));

  // ─── Period-scoped breakdowns (from the summary payload) ──────────
  const empty: Record<RiskKey, number> = { low: 0, medium: 0, high: 0, blocked: 0 };
  const riskDist = { ...empty, ...(summary?.risk_dist ?? {}) } as Record<RiskKey, number>;
  const totalScored = RISK_KEYS.reduce((s, k) => s + (riskDist[k] ?? 0), 0);
  const alertsByLevel = { ...empty, ...(summary?.alerts_by_level ?? {}) } as Record<RiskKey, number>;
  const alertsTotal = summary?.alerts ?? 0;
  const sourceMix: [string, number][] = (summary?.source_mix ?? []).map((s) => [
    s.source,
    parseFloat(s.volume),
  ]);

  return (
    <div className="flex flex-col gap-8">
      {/* ── Greeting header ── */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-text">
          {greeting}, {user?.full_name ?? "there"}
        </h1>
        <p className="mt-2 text-sm text-text-secondary max-w-xl">
          Here&apos;s what&apos;s happening across SafePayAI
          {range ? ` · ${range.label.toLowerCase()}` : ""}.
        </p>
      </div>

      {/* ── Period filter + summary tiles ── */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionLabel eyebrow="Overview" detail={range?.label ?? "Pick a range"} />
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
              {(["today", "month", "custom"] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    period === p
                      ? "bg-primary text-[#0B1220]"
                      : "text-text-secondary hover:text-text"
                  }`}
                >
                  {p === "today" ? "Today" : p === "month" ? "This month" : "Custom"}
                </button>
              ))}
            </div>
            {period === "custom" && (
              <div className="flex items-center gap-1.5">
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
        </div>

        {period === "custom" && !range ? (
          <div className="mt-3 rounded-xl border border-dashed border-border bg-surface/40 px-4 py-8 text-center text-sm text-text-muted">
            Choose a start and end date to see the summary.
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiTile
              label="Transactions"
              value={(summary?.transactions ?? 0).toLocaleString()}
              hint={`${summary?.flagged_rate ?? 0}% flagged`}
            />
            <KpiTile
              label="Volume"
              value={`RWF ${formatRWF(summary?.volume ?? "0", { hideSign: true })}`}
            />
            <KpiTile
              label="Alerts raised"
              value={(summary?.alerts ?? 0).toLocaleString()}
              hint={`${summary?.high_risk ?? 0} high-risk`}
              tone={summary && summary.alerts > 0 ? "danger" : "muted"}
            />
            <KpiTile
              label="New users"
              value={(summary?.new_users ?? 0).toLocaleString()}
              tone="ai"
            />
          </div>
        )}
      </section>

      {/* ── Fraud snapshot ── */}
      <section>
        <SectionLabel
          eyebrow="Fraud snapshot"
          detail={`${totalScored.toLocaleString()} scored · ${alertsTotal} alerts`}
        />
        <div className="mt-3 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Risk distribution */}
          <MotionCard index={2} interactive={false} className="p-5">
            <h3 className="text-sm font-semibold text-text">Risk distribution</h3>
            <p className="mt-0.5 text-xs text-text-muted">{totalScored.toLocaleString()} scored transactions</p>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-bg-elevated">
              {RISK_KEYS.map((k) => {
                const pct = totalScored ? (riskDist[k] / totalScored) * 100 : 0;
                return pct > 0 ? (
                  <div key={k} style={{ width: `${pct}%`, backgroundColor: RISK_COLORS[k] }} />
                ) : null;
              })}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {RISK_KEYS.map((k) => (
                <div key={k} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: RISK_COLORS[k] }} />
                  <span className="flex-1 text-xs capitalize text-text-secondary">{k}</span>
                  <span className="num-tabular text-xs font-semibold text-text">{riskDist[k]}</span>
                </div>
              ))}
            </div>
          </MotionCard>

          {/* Alerts by severity */}
          <MotionCard index={3} interactive={false} className="p-5">
            <h3 className="text-sm font-semibold text-text">Alerts by severity</h3>
            <p className="mt-0.5 text-xs text-text-muted">{alertsTotal} total alerts</p>
            <ul className="mt-4 space-y-3">
              {RISK_KEYS.map((k) => {
                const pct = alertsTotal ? (alertsByLevel[k] / alertsTotal) * 100 : 0;
                return (
                  <li key={k}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize text-text-secondary">{k}</span>
                      <span className="num-tabular font-semibold text-text">{alertsByLevel[k]}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg-elevated">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: RISK_COLORS[k] }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </MotionCard>

          {/* Source mix */}
          <MotionCard index={4} interactive={false} className="p-5">
            <h3 className="text-sm font-semibold text-text">Volume by source</h3>
            <p className="mt-0.5 text-xs text-text-muted">RWF total per provider</p>
            <ul className="mt-4 space-y-3">
              {sourceMix.length === 0 && (
                <li className="text-xs text-text-muted">No transactions yet.</li>
              )}
              {sourceMix.map(([src, vol]) => {
                const max = sourceMix[0]?.[1] ?? 1;
                const pct = Math.round((vol / max) * 100);
                return (
                  <li key={src}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-text">{src}</span>
                      <span className="num-tabular text-xs text-text-secondary">
                        RWF {formatRWF(vol, { hideSign: true })}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg-elevated">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: "linear-gradient(90deg, var(--primary), var(--ai))",
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </MotionCard>
        </div>
      </section>

      {/* ── Fraud map ── */}
      <section>
        <SectionLabel eyebrow="Fraud map" detail="Where transactions & fraud cluster" />
        <MotionCard index={5} interactive={false} className="mt-3 p-5">
          <GeoMap points={geo?.points ?? []} />
        </MotionCard>
      </section>

      {/* ── Trend (period-scoped) ── */}
      {trendPoints.length > 0 && (
        <section>
          <SectionLabel
            eyebrow={`Trend · ${range?.label.toLowerCase() ?? "period"}`}
            detail={series?.bucket === "hour" ? "Per hour" : "Per day"}
            action={
              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-3 rounded-full bg-primary" />
                  Transactions
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-3"
                    style={{
                      backgroundImage:
                        "repeating-linear-gradient(to right, var(--danger) 0 4px, transparent 4px 7px)",
                    }}
                  />
                  Alerts
                </span>
              </div>
            }
          />
          <MotionCard index={4} className="mt-3 p-5">
            <TrendChart points={trendPoints} />
          </MotionCard>
        </section>
      )}

      {/* ── Recent activity ── */}
      <section>
        <SectionLabel eyebrow="Recent activity" detail="Latest 5 across the platform" />
      <div className="flex flex-col gap-5 mt-3">
        <div className="flex flex-col gap-5 min-w-0">
          <MotionCard index={6} interactive={false} className="overflow-hidden order-1">
            <div className="px-5 pt-5 pb-3 border-b border-border">
              <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted">
                Recent activity
              </div>
              <div className="mt-0.5 text-base font-bold text-text">
                Latest 5 transactions
              </div>
            </div>

            {feed.length === 0 ? (
              <EmptyState
                icon={
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 6v6l4 2" />
                    <circle cx="12" cy="12" r="9" />
                  </svg>
                }
                title="Waiting for transactions"
                description="As soon as a transaction hits the platform it streams here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] uppercase tracking-wider text-text-muted bg-bg-elevated/40">
                    <tr>
                      <th className="px-5 py-3">When</th>
                      <th className="px-5 py-3">Sender</th>
                      <th className="px-5 py-3">Recipient</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3">Risk</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                      {feed.map((t, i) => {
                        const isNew = newFeedIds.has(t.id);
                        return (
                          <motion.tr
                            key={t.id}
                            layout
                            initial={
                              isNew
                                ? { opacity: 0, y: -16, backgroundColor: "rgba(6,182,212,0.10)" }
                                : { opacity: 0, y: 4 }
                            }
                            animate={{ opacity: 1, y: 0, backgroundColor: "rgba(6,182,212,0)" }}
                            exit={{ opacity: 0 }}
                            transition={
                              isNew
                                ? {
                                    type: "spring",
                                    stiffness: 240,
                                    damping: 22,
                                    mass: 0.8,
                                    backgroundColor: { duration: 1.4, ease: "easeOut" },
                                  }
                                : {
                                    duration: 0.22,
                                    delay: Math.min(0.16, i * 0.02),
                                    ease: [0.22, 1, 0.36, 1],
                                  }
                            }
                            className="border-t border-border hover:bg-surface transition-colors"
                          >
                            <td className="px-5 py-3 text-xs text-text-muted">{formatRelative(t.created_at)}</td>
                            <td className="px-5 py-3 text-text">{t.sender_name ?? "—"}</td>
                            <td className="px-5 py-3 text-text">{t.recipient_name}</td>
                            <td className="px-5 py-3 font-semibold text-text text-right num-tabular">
                              RWF {formatRWF(t.total, { hideSign: true })}
                            </td>
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2">
                                <RiskBadge level={t.risk_level} />
                                {t.risk_score && (
                                  <span className="text-xs font-mono text-text-muted num-tabular">
                                    {parseFloat(t.risk_score).toFixed(0)}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-5 py-3"><StatusBadge status={t.status} /></td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            )}

          </MotionCard>
        </div>
      </div>
      </section>
    </div>
  );
}

// ─── Subcomponents ──────────────────────────────────────────────────────

function SectionLabel({
  eyebrow,
  detail,
  action,
}: {
  eyebrow: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-baseline gap-2.5">
        <span className="block h-1 w-6 rounded-full bg-primary/70" />
        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-text">
          {eyebrow}
        </span>
        {detail && (
          <span className="text-[11px] text-text-muted">· {detail}</span>
        )}
      </div>
      {action}
    </div>
  );
}

function KpiTile({
  label,
  value,
  hint,
  tone = "primary",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "primary" | "danger" | "ai" | "muted";
}) {
  const accent =
    tone === "danger"
      ? "text-danger"
      : tone === "ai"
        ? "text-ai"
        : tone === "muted"
          ? "text-text"
          : "text-primary";
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </div>
      <div className={`mt-1.5 text-2xl font-bold tracking-tight ${accent}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-text-muted">{hint}</div>}
    </div>
  );
}


function TrendChart({ points }: { points: TrendPoint[] }) {
  // Geometry
  const W = 800;
  const H = 160;
  const PAD_X = 8;
  const PAD_Y = 14;

  const txs = points.map((p) => p.transactions);
  const alerts = points.map((p) => p.alerts);
  const maxTx = Math.max(1, ...txs);
  const maxAl = Math.max(1, ...alerts);

  const stepX = points.length > 1 ? (W - PAD_X * 2) / (points.length - 1) : 0;
  const yTx = (v: number) =>
    PAD_Y + (1 - v / maxTx) * (H - PAD_Y * 2);
  const yAl = (v: number) =>
    PAD_Y + (1 - v / maxAl) * (H - PAD_Y * 2);

  const txPts = points.map((p, i) => [PAD_X + i * stepX, yTx(p.transactions)] as const);
  const alPts = points.map((p, i) => [PAD_X + i * stepX, yAl(p.alerts)] as const);

  const txPath = txPts
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(" ");
  const alPath = alPts
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(" ");
  const txArea = `${txPath} L${(PAD_X + (points.length - 1) * stepX).toFixed(2)} ${H - PAD_Y} L${PAD_X} ${H - PAD_Y} Z`;

  // Build totals for the corner readout
  const totalTx = txs.reduce((s, v) => s + v, 0);
  const totalAl = alerts.reduce((s, v) => s + v, 0);

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 mb-2">
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg font-bold text-text num-tabular">
            <CountUp value={totalTx} />
          </span>
          <span className="text-[11px] uppercase tracking-wider text-text-muted">txns / 14d</span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg font-bold text-danger num-tabular">
            <CountUp value={totalAl} />
          </span>
          <span className="text-[11px] uppercase tracking-wider text-text-muted">alerts / 14d</span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full h-[160px]"
        preserveAspectRatio="none"
        aria-label="14 day transactions versus alerts trend"
      >
        <defs>
          <linearGradient id="tx-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle gridlines */}
        {[0.25, 0.5, 0.75].map((t) => (
          <line
            key={t}
            x1={PAD_X}
            x2={W - PAD_X}
            y1={PAD_Y + t * (H - PAD_Y * 2)}
            y2={PAD_Y + t * (H - PAD_Y * 2)}
            stroke="var(--border)"
            strokeDasharray="2 4"
            strokeWidth={1}
            opacity={0.5}
          />
        ))}

        {/* Transaction area */}
        <motion.path
          d={txArea}
          fill="url(#tx-area)"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* Transaction line (drawn) */}
        <DrawnPath
          d={txPath}
          stroke="var(--primary)"
          strokeWidth={2}
          duration={1.1}
          delay={0}
        />

        {/* Alerts line (dashed, drawn) */}
        <DrawnPath
          d={alPath}
          stroke="var(--danger)"
          strokeWidth={1.5}
          dash="5 4"
          duration={1.1}
          delay={0.25}
        />

        {/* Dot markers on every point */}
        {txPts.map(([x, y], i) => (
          <motion.circle
            key={`txd-${i}`}
            cx={x}
            cy={y}
            r={2}
            fill="var(--primary)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 + Math.min(0.4, i * 0.03), duration: 0.2 }}
          />
        ))}
      </svg>
    </div>
  );
}

/**
 * Animates a path drawing via stroke-dashoffset.
 */
function DrawnPath({
  d,
  stroke,
  strokeWidth = 2,
  dash,
  duration = 1.1,
  delay = 0,
}: {
  d: string;
  stroke: string;
  strokeWidth?: number;
  dash?: string;
  duration?: number;
  delay?: number;
}) {
  // Approximate length using a fixed large dash so the dasharray animation
  // works visually even without measuring. For dashed lines we keep the
  // dash pattern after draw-in by switching to the requested dash.
  const PATH_LEN = 2000;
  return (
    <motion.path
      d={d}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={dash ?? `${PATH_LEN} ${PATH_LEN}`}
      initial={{ strokeDashoffset: dash ? 0 : PATH_LEN, opacity: dash ? 0 : 1 }}
      animate={{ strokeDashoffset: 0, opacity: 1 }}
      transition={{
        strokeDashoffset: { duration, delay, ease: [0.22, 1, 0.36, 1] },
        opacity: { duration: 0.3, delay },
      }}
    />
  );
}
