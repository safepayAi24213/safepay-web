"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";

import { admin, type ModelPerformance } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { CountUp } from "@/components/ui/count-up";

const WINDOWS = [7, 30, 90] as const;
const THIN_DATA = 20; // below this many labelled outcomes, metrics aren't robust.

export default function ModelPerformancePage() {
  const [windowDays, setWindowDays] = useState<number>(30);
  const [data, setData] = useState<ModelPerformance | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    admin
      .modelPerformance(windowDays)
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load");
      });
    return () => {
      cancelled = true;
    };
  }, [windowDays]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Model Performance"
        subtitle="Detection quality, calibration, latency, drift, and champion-vs-challenger for the production risk model."
        action={
          <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
            {WINDOWS.map((w) => (
              <button
                key={w}
                onClick={() => setWindowDays(w)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                  windowDays === w ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                }`}
              >
                {w}d
              </button>
            ))}
          </div>
        }
      />

      {error ? (
        <MotionCard index={0} interactive={false} className="p-8">
          <p className="text-danger">{error}</p>
        </MotionCard>
      ) : !data ? (
        <div className="p-8 text-sm text-text-muted">Loading metrics…</div>
      ) : (
        <Dashboard data={data} />
      )}
    </div>
  );
}

function Dashboard({ data }: { data: ModelPerformance }) {
  const c = data.confusion;
  const lat = data.latency_ms;
  const thin = data.decided_outcomes < THIN_DATA;

  return (
    <div className="space-y-5">
      {/* Hero */}
      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="relative flex flex-wrap items-center justify-between gap-4 p-5">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{ background: "radial-gradient(600px 200px at 15% 0%, var(--ai), transparent 70%)" }}
          />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-bold text-text">Production risk model</span>
              <Badge tone="ai">{data.engine_version}</Badge>
            </div>
            <p className="mt-1 text-sm text-text-secondary">
              <span className="font-semibold text-text">
                <CountUp value={data.decided_outcomes} />
              </span>{" "}
              labelled outcome{data.decided_outcomes === 1 ? "" : "s"} · last {data.window_days} days
            </p>
          </div>
          <div className="relative flex items-center gap-3">
            {data.promotion_ready ? (
              <Badge tone="success">Challenger ready to promote</Badge>
            ) : (
              <Badge tone="warning">Challenger on hold</Badge>
            )}
          </div>
        </div>

        {thin && (
          <div className="flex items-start gap-2 border-t border-warning/20 bg-warning-soft px-5 py-3 text-xs text-warning">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="mt-0.5 shrink-0">
              <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
            </svg>
            <span>
              Only <b>{data.decided_outcomes}</b> labelled outcome{data.decided_outcomes === 1 ? "" : "s"} in this window —
              metrics below are directional, not statistically robust. They sharpen as analyst &amp; customer feedback accumulates.
            </span>
          </div>
        )}
      </MotionCard>

      {/* Headline metric rings */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <RingMetric label="Precision" value={data.champion.precision} index={0} tone="var(--success)" />
        <RingMetric label="Recall" value={data.champion.recall} index={1} tone="var(--primary)" />
        <RingMetric label="F1 score" value={data.champion.f1} index={2} tone="var(--ai)" showRaw />
        <RingMetric label="Accuracy" value={data.champion.accuracy} index={3} tone="var(--warning)" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Confusion matrix */}
        <MotionCard index={0} interactive={false} className="p-5">
          <SectionTitle sub="Ground truth from analyst & customer feedback">Confusion matrix</SectionTitle>
          <div className="mt-3 grid grid-cols-[auto_1fr_1fr] gap-1.5 text-[10px]">
            <span />
            <span className="text-center font-bold uppercase tracking-wider text-text-muted">Actual fraud</span>
            <span className="text-center font-bold uppercase tracking-wider text-text-muted">Actual clean</span>
            <span className="flex items-center justify-end pr-1 text-right font-bold uppercase tracking-wider text-text-muted [writing-mode:vertical-rl] rotate-180">Flagged</span>
            <Quad value={c.true_positive} label="True positive" hint="fraud caught" tone="success" />
            <Quad value={c.false_positive} label="False positive" hint="false alarm" tone="warning" />
            <span className="flex items-center justify-end pr-1 text-right font-bold uppercase tracking-wider text-text-muted [writing-mode:vertical-rl] rotate-180">Passed</span>
            <Quad value={c.false_negative} label="False negative" hint="fraud missed" tone="danger" />
            <Quad value={c.true_negative} label="True negative" hint="clean passed" tone="muted" />
          </div>
        </MotionCard>

        {/* Latency */}
        <MotionCard index={1} interactive={false} className="p-5">
          <SectionTitle sub="Measured live on recent transactions">Scoring latency</SectionTitle>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <LatencyStat label="p50" ms={lat.p50} />
            <LatencyStat label="p95" ms={lat.p95} budget={50} />
            <LatencyStat label="p99" ms={lat.p99} />
            <LatencyStat label="avg" ms={lat.avg} />
          </div>
          {lat.samples !== undefined && (
            <p className="mt-3 text-[11px] text-text-muted">
              Across <span className="num-tabular font-semibold text-text-secondary">{lat.samples}</span> recent scorings · budget p95 ≤ 50ms
            </p>
          )}
        </MotionCard>

        {/* Drift */}
        <MotionCard index={2} interactive={false} className="p-5">
          <SectionTitle sub="Signal frequency shift, recent vs prior half">Feature drift</SectionTitle>
          <div className="mt-3 space-y-2.5">
            {data.drift.length === 0 ? (
              <p className="text-sm text-text-muted">Not enough history to estimate drift.</p>
            ) : (
              data.drift.map((d, i) => <DriftRow key={d.code} label={d.label} delta={d.delta_pct} index={i} />)
            )}
          </div>
        </MotionCard>
      </div>

      {/* Calibration */}
      <MotionCard index={3} interactive={false} className="p-5">
        <SectionTitle sub="Predicted score band vs observed fraud rate — bars should track the dashed marks">
          Calibration
        </SectionTitle>
        <div className="mt-4 flex items-end gap-3" style={{ height: 160 }}>
          {data.calibration.map((b, i) => (
            <div key={b.band} className="flex flex-1 flex-col items-center justify-end gap-1">
              <div className="relative flex w-full flex-1 items-end justify-center">
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-text-muted/50"
                  style={{ bottom: `${b.predicted * 100}%` }}
                />
                <motion.div
                  className="w-8 rounded-t"
                  style={{ background: "linear-gradient(180deg, var(--ai), var(--primary))" }}
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(2, b.observed * 100)}%` }}
                  transition={{ delay: 0.1 + i * 0.06, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  title={`observed ${(b.observed * 100).toFixed(0)}% · ${b.count} alerts`}
                />
              </div>
              <div className="text-[10px] font-semibold text-text-secondary num-tabular">{b.band}</div>
              <div className="text-[10px] text-text-muted num-tabular">n={b.count}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-3 text-[11px] text-text-muted">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm" style={{ background: "var(--primary)" }} /> observed fraud rate
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-0 w-3 border-t border-dashed border-text-muted/70" /> predicted (band midpoint)
          </span>
        </div>
      </MotionCard>

      {/* Champion vs challenger + promotion gates */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <MotionCard index={4} interactive={false} className="p-5">
          <SectionTitle sub={data.challenger.description}>Champion vs challenger</SectionTitle>
          <div className="mt-3 overflow-hidden rounded-lg border border-border">
            <div className="grid grid-cols-[1fr_auto_auto] gap-4 bg-bg-elevated/40 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
              <span>Metric</span>
              <span className="text-right">Champion</span>
              <span className="text-right">{data.challenger.name.replace("Challenger · ", "")}</span>
            </div>
            <CompareRow label="Precision" champ={data.champion.precision} chall={data.challenger.metrics.precision} pctFmt />
            <CompareRow label="Recall" champ={data.champion.recall} chall={data.challenger.metrics.recall} pctFmt />
            <CompareRow label="F1" champ={data.champion.f1} chall={data.challenger.metrics.f1} />
            <CompareRow label="Accuracy" champ={data.champion.accuracy} chall={data.challenger.metrics.accuracy} pctFmt />
          </div>
        </MotionCard>

        <MotionCard index={5} interactive={false} className="p-5">
          <div className="flex items-center justify-between">
            <SectionTitle>Promotion gates</SectionTitle>
            {data.promotion_ready ? <Badge tone="success">Ready to promote</Badge> : <Badge tone="warning">Hold</Badge>}
          </div>
          <div className="mt-3 space-y-2">
            {data.promotion_gates.map((g, i) => (
              <motion.div
                key={g.label}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 + i * 0.05 }}
                className="flex items-center justify-between rounded-lg border border-border bg-bg-elevated/30 px-3 py-2"
              >
                <span className="flex items-center gap-2 text-sm text-text">
                  <span
                    className={`grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold ${
                      g.passed ? "bg-success/20 text-success" : "bg-danger/20 text-danger"
                    }`}
                  >
                    {g.passed ? "✓" : "✗"}
                  </span>
                  {g.label}
                </span>
                <span className="num-tabular text-xs text-text-secondary">
                  {g.value.toFixed(2)} <span className="text-text-muted">/ {g.threshold.toFixed(2)}</span>
                </span>
              </motion.div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-text-muted">
            A challenger is promoted only when it clears every gate against the production champion.
          </p>
        </MotionCard>
      </div>
    </div>
  );
}

function SectionTitle({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-text">{children}</h2>
      {sub && <p className="mt-0.5 text-[11px] text-text-muted">{sub}</p>}
    </div>
  );
}

function RingMetric({
  label,
  value,
  index,
  tone,
  showRaw,
}: {
  label: string;
  value: number;
  index: number;
  tone: string;
  showRaw?: boolean;
}) {
  const size = 96;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, value));
  const display = showRaw ? value.toFixed(3) : `${Math.round(value * 100)}%`;

  return (
    <MotionCard index={index} interactive={false} className="flex items-center gap-4 p-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} opacity={0.5} />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={tone}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={C}
            initial={{ strokeDashoffset: C }}
            animate={{ strokeDashoffset: C * (1 - clamped) }}
            transition={{ delay: 0.15 + index * 0.08, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="text-lg font-extrabold num-tabular text-text">{display}</span>
        </div>
      </div>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
        <div className="mt-0.5 text-xs text-text-secondary">champion model</div>
      </div>
    </MotionCard>
  );
}

function Quad({
  value,
  label,
  hint,
  tone,
}: {
  value: number;
  label: string;
  hint: string;
  tone: "success" | "warning" | "danger" | "muted";
}) {
  const color =
    tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : "text-text";
  const ring =
    tone === "success"
      ? "border-success/30 bg-success/5"
      : tone === "warning"
        ? "border-warning/30 bg-warning/5"
        : tone === "danger"
          ? "border-danger/30 bg-danger/5"
          : "border-border bg-bg-elevated/30";
  return (
    <div className={`rounded-lg border p-3 ${ring}`}>
      <div className={`text-2xl font-extrabold num-tabular ${color}`}>
        <CountUp value={value} />
      </div>
      <div className="text-[11px] font-semibold text-text">{label}</div>
      <div className="text-[10px] text-text-muted">{hint}</div>
    </div>
  );
}

function LatencyStat({ label, ms, budget }: { label: string; ms: number; budget?: number }) {
  const over = budget !== undefined && ms > budget;
  return (
    <div className="rounded-lg border border-border bg-bg-elevated/30 px-3 py-2">
      <div className={`text-lg font-bold num-tabular ${over ? "text-danger" : "text-text"}`}>
        {ms.toFixed(1)}
        <span className="text-xs text-text-muted"> ms</span>
      </div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
    </div>
  );
}

function DriftRow({ label, delta, index }: { label: string; delta: number; index: number }) {
  const mag = Math.min(100, Math.abs(delta));
  const up = delta > 0;
  const color = up ? "var(--warning)" : delta < 0 ? "var(--success)" : "var(--text-muted)";
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate text-text-secondary">{label}</span>
        <span className="shrink-0 num-tabular text-xs font-semibold" style={{ color }}>
          {up ? "+" : ""}
          {delta}%
        </span>
      </div>
      {/* diverging bar around a centre line */}
      <div className="relative mt-1 h-1.5 rounded-full bg-bg-elevated">
        <div className="absolute left-1/2 top-0 h-full w-px bg-border" />
        <motion.div
          className="absolute top-0 h-full rounded-full"
          style={{ background: color, [up ? "left" : "right"]: "50%" }}
          initial={{ width: 0 }}
          animate={{ width: `${mag / 2}%` }}
          transition={{ delay: 0.1 + index * 0.05, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}

function CompareRow({
  label,
  champ,
  chall,
  pctFmt,
}: {
  label: string;
  champ: number;
  chall: number;
  pctFmt?: boolean;
}) {
  const fmt = (v: number) => (pctFmt ? `${(v * 100).toFixed(1)}%` : v.toFixed(3));
  const better = chall > champ;
  return (
    <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-t border-border px-3 py-2 text-sm">
      <span className="text-text-secondary">{label}</span>
      <span className="text-right num-tabular text-text">{fmt(champ)}</span>
      <span className={`flex items-center justify-end gap-1 text-right num-tabular font-semibold ${better ? "text-success" : "text-text"}`}>
        {better && (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="m18 15-6-6-6 6" />
          </svg>
        )}
        {fmt(chall)}
      </span>
    </div>
  );
}
