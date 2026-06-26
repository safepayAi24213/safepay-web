"use client";

import { useEffect, useState } from "react";

import { admin, type ModelPerformance } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";

const WINDOWS = [7, 30, 90] as const;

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
  return (
    <div className="space-y-5">
      {/* Production metric headline */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
        <Badge tone="primary">{data.engine_version}</Badge>
        <span>· {data.decided_outcomes} labelled outcomes · last {data.window_days} days</span>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric label="Precision" value={pct(data.champion.precision)} />
        <Metric label="Recall" value={pct(data.champion.recall)} />
        <Metric label="F1 score" value={data.champion.f1.toFixed(3)} />
        <Metric label="Accuracy" value={pct(data.champion.accuracy)} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Confusion matrix */}
        <MotionCard index={0} interactive={false} className="p-5">
          <SectionTitle>Confusion matrix</SectionTitle>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Cell label="True positive" value={c.true_positive} tone="success" hint="fraud caught" />
            <Cell label="False positive" value={c.false_positive} tone="warning" hint="false alarm" />
            <Cell label="False negative" value={c.false_negative} tone="danger" hint="fraud missed" />
            <Cell label="True negative" value={c.true_negative} tone="muted" hint="clean passed" />
          </div>
          <p className="mt-3 text-[11px] text-text-muted">
            Ground truth from analyst &amp; customer feedback (&ldquo;confirm it was me&rdquo; / &ldquo;report fraud&rdquo;).
          </p>
        </MotionCard>

        {/* Latency */}
        <MotionCard index={1} interactive={false} className="p-5">
          <SectionTitle>Scoring latency</SectionTitle>
          <p className="mt-0.5 text-[11px] text-text-muted">Measured live on recent transactions.</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <LatencyStat label="p50" ms={lat.p50} />
            <LatencyStat label="p95" ms={lat.p95} />
            <LatencyStat label="p99" ms={lat.p99} />
            <LatencyStat label="avg" ms={lat.avg} />
          </div>
        </MotionCard>

        {/* Drift */}
        <MotionCard index={2} interactive={false} className="p-5">
          <SectionTitle>Feature drift</SectionTitle>
          <p className="mt-0.5 text-[11px] text-text-muted">Signal frequency shift, recent vs prior half.</p>
          <div className="mt-3 space-y-2">
            {data.drift.length === 0 ? (
              <p className="text-sm text-text-muted">Not enough history to estimate drift.</p>
            ) : (
              data.drift.map((d) => (
                <div key={d.code} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate text-text-secondary">{d.label}</span>
                  <span
                    className={`shrink-0 tabular-nums text-xs font-semibold ${
                      d.delta_pct > 0 ? "text-warning" : d.delta_pct < 0 ? "text-success" : "text-text-muted"
                    }`}
                  >
                    {d.delta_pct > 0 ? "+" : ""}
                    {d.delta_pct}%
                  </span>
                </div>
              ))
            )}
          </div>
        </MotionCard>
      </div>

      {/* Calibration */}
      <MotionCard index={3} interactive={false} className="p-5">
        <SectionTitle>Calibration</SectionTitle>
        <p className="mt-0.5 text-[11px] text-text-muted">
          Predicted score band vs observed fraud rate — bars should track the dashed line if well-calibrated.
        </p>
        <div className="mt-4 flex items-end gap-3" style={{ height: 150 }}>
          {data.calibration.map((b) => (
            <div key={b.band} className="flex flex-1 flex-col items-center justify-end gap-1">
              <div className="relative flex w-full flex-1 items-end justify-center">
                {/* predicted reference (dashed) */}
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-text-muted/50"
                  style={{ bottom: `${b.predicted * 100}%` }}
                />
                <div
                  className="w-7 rounded-t bg-primary"
                  style={{ height: `${Math.max(2, b.observed * 100)}%` }}
                  title={`observed ${(b.observed * 100).toFixed(0)}% · ${b.count} alerts`}
                />
              </div>
              <div className="text-[10px] text-text-muted">{b.band}</div>
              <div className="text-[10px] text-text-muted">n={b.count}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-3 text-[11px] text-text-muted">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-primary" /> observed fraud rate</span>
          <span className="inline-flex items-center gap-1"><span className="h-0 w-3 border-t border-dashed border-text-muted/70" /> predicted (band midpoint)</span>
        </div>
      </MotionCard>

      {/* Champion vs challenger + promotion gates */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <MotionCard index={4} interactive={false} className="p-5">
          <SectionTitle>Champion vs challenger</SectionTitle>
          <p className="mt-0.5 text-[11px] text-text-muted">{data.challenger.description}</p>
          <div className="mt-3 overflow-hidden rounded-lg border border-border">
            <div className="grid grid-cols-3 bg-bg-elevated/40 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
              <span>Metric</span>
              <span className="text-right">Champion</span>
              <span className="text-right">{data.challenger.name}</span>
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
            {data.promotion_ready ? (
              <Badge tone="success">Ready to promote</Badge>
            ) : (
              <Badge tone="warning">Hold</Badge>
            )}
          </div>
          <div className="mt-3 space-y-2">
            {data.promotion_gates.map((g) => (
              <div
                key={g.label}
                className="flex items-center justify-between rounded-lg border border-border bg-bg-elevated/30 px-3 py-2"
              >
                <span className="flex items-center gap-2 text-sm text-text">
                  <span className={g.passed ? "text-success" : "text-danger"}>
                    {g.passed ? "✓" : "✗"}
                  </span>
                  {g.label}
                </span>
                <span className="tabular-nums text-xs text-text-secondary">
                  {g.value.toFixed(2)} <span className="text-text-muted">/ {g.threshold.toFixed(2)}</span>
                </span>
              </div>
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

function pct(v: number) {
  return `${(v * 100).toFixed(1)}%`;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-semibold text-text">{children}</h2>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <MotionCard index={0} interactive={false} className="p-5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
      <div className="mt-2 text-2xl font-bold tabular-nums text-text">{value}</div>
    </MotionCard>
  );
}

function Cell({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: number;
  tone: "success" | "warning" | "danger" | "muted";
  hint: string;
}) {
  const color =
    tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : "text-text";
  return (
    <div className="rounded-lg border border-border bg-bg-elevated/30 p-3">
      <div className={`text-xl font-bold tabular-nums ${color}`}>{value}</div>
      <div className="text-[11px] font-semibold text-text">{label}</div>
      <div className="text-[10px] text-text-muted">{hint}</div>
    </div>
  );
}

function LatencyStat({ label, ms }: { label: string; ms: number }) {
  return (
    <div className="rounded-lg border border-border bg-bg-elevated/30 px-3 py-2">
      <div className="text-lg font-bold tabular-nums text-text">
        {ms.toFixed(1)}
        <span className="text-xs text-text-muted"> ms</span>
      </div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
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
    <div className="grid grid-cols-3 items-center border-t border-border px-3 py-2 text-sm">
      <span className="text-text-secondary">{label}</span>
      <span className="text-right tabular-nums text-text">{fmt(champ)}</span>
      <span className={`text-right tabular-nums font-semibold ${better ? "text-success" : "text-text"}`}>
        {fmt(chall)}
      </span>
    </div>
  );
}
