"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

import { Badge, RiskBadge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { StatCard } from "@/components/ui/stat-card";
import { CountUp } from "@/components/ui/count-up";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  riskengine,
  RiskEngineApiError,
  type MlFeaturesDTO,
  type RetrainStatusDTO,
  type RiskConfigDTO,
  type RiskPerformanceDTO,
  type RiskThresholds,
} from "@/lib/risk-engine-api";

// ─── Static signal metadata (labels only, weights come from the API) ────

const SIGNAL_LABELS: Record<string, { label: string; description: string }> = {
  blocklist: {
    label: "Blocklist hit",
    description: "Recipient phone matches a SafePay fraud-blocklist prefix.",
  },
  very_large_amount: {
    label: "Very large amount",
    description: "Transaction value at or above the high threshold (default RWF 200,000).",
  },
  large_amount: {
    label: "Large amount",
    description: "Transaction value above the typical-customer band (default RWF 50,000).",
  },
  above_personal_avg: {
    label: "Above personal average",
    description: "Amount is 3x or more the sender's rolling average.",
  },
  new_recipient: {
    label: "New recipient",
    description: "First time the sender has paid this phone number.",
  },
  odd_hour: {
    label: "Odd hour",
    description: "Transaction submitted between 23:00 and 06:00 UTC.",
  },
  round_amount: {
    label: "Suspiciously round amount",
    description: "Multiple of RWF 10,000 — a common scammer ask-pattern.",
  },
  high_velocity: {
    label: "High velocity",
    description: "Four or more sends in the last 60 minutes from this account.",
  },
};

const BAND_TONES: Record<"low" | "medium" | "high" | "blocked", string> = {
  low: "text-success",
  medium: "text-warning",
  high: "text-danger",
  blocked: "text-critical",
};

// ─── Page ────────────────────────────────────────────────────────────────

export default function RiskEnginePage() {
  const [config, setConfig] = useState<RiskConfigDTO | null>(null);
  const [draftThresholds, setDraftThresholds] = useState<RiskThresholds | null>(null);
  const [draftWeights, setDraftWeights] = useState<Record<string, number>>({});
  const [perf, setPerf] = useState<RiskPerformanceDTO | null>(null);
  const [mlLoaded, setMlLoaded] = useState<boolean | null>(null);
  const [mlReloading, setMlReloading] = useState(false);
  const [mlError, setMlError] = useState<string | null>(null);
  const [mlFeatures, setMlFeatures] = useState<MlFeaturesDTO | null>(null);
  const [retrainStatus, setRetrainStatus] = useState<RetrainStatusDTO | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [retrainMsg, setRetrainMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [rowSaved, setRowSaved] = useState<string | null>(null);

  // Initial load — runs once; loading/fetchError already start at their
  // initial values, so we only flip them inside the promise callbacks.
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      riskengine.getConfig(),
      riskengine.performance(),
      riskengine.mlStatus(),
      riskengine.mlFeatures().catch(() => null),
      riskengine.mlRetrainStatus().catch(() => null),
    ])
      .then(([cfg, p, ml, features, retrain]) => {
        if (cancelled) return;
        setConfig(cfg);
        setDraftThresholds(cfg.thresholds);
        setDraftWeights({ ...cfg.signal_weights });
        setPerf(p);
        setMlLoaded(ml.loaded);
        if (features) setMlFeatures(features);
        if (retrain) setRetrainStatus(retrain);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg =
          err instanceof RiskEngineApiError ? err.message : "Failed to load risk engine state.";
        setFetchError(msg);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = useMemo(() => {
    if (!config || !draftThresholds) return false;
    if (
      draftThresholds.low !== config.thresholds.low ||
      draftThresholds.medium !== config.thresholds.medium ||
      draftThresholds.high !== config.thresholds.high ||
      draftThresholds.blocked !== config.thresholds.blocked
    ) {
      return true;
    }
    for (const k of Object.keys(config.signal_weights)) {
      if (draftWeights[k] !== config.signal_weights[k]) return true;
    }
    return false;
  }, [config, draftThresholds, draftWeights]);

  const thresholdsValid = useMemo(() => {
    if (!draftThresholds) return false;
    const { low, medium, high, blocked } = draftThresholds;
    return low >= 0 && low <= medium && medium < high && high < blocked && blocked <= 100;
  }, [draftThresholds]);

  async function handleSave() {
    if (!draftThresholds || !thresholdsValid) return;
    setSaving(true);
    setSaveError(null);
    setSaveMsg(null);
    try {
      const next = await riskengine.updateConfig({
        thresholds: draftThresholds,
        signal_weights: draftWeights,
      });
      setConfig(next);
      setDraftThresholds(next.thresholds);
      setDraftWeights({ ...next.signal_weights });
      setSaveMsg("Saved — now scoring live transactions.");
    } catch (err) {
      if (err instanceof RiskEngineApiError) {
        setSaveError(
          err.status === 403
            ? "Admin role required to edit risk-engine configuration."
            : err.message,
        );
      } else {
        setSaveError("Unexpected error while saving.");
      }
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    if (!config) return;
    setDraftThresholds(config.thresholds);
    setDraftWeights({ ...config.signal_weights });
    setSaveError(null);
    setSaveMsg(null);
  }

  async function handleRowUpdate(code: string) {
    if (!config || !draftThresholds) return;
    setRowBusy(code);
    setSaveError(null);
    try {
      const next = await riskengine.updateConfig({
        thresholds: draftThresholds,
        signal_weights: { ...draftWeights },
      });
      setConfig(next);
      setDraftThresholds(next.thresholds);
      setDraftWeights({ ...next.signal_weights });
      setRowSaved(code);
      setTimeout(() => setRowSaved(null), 1400);
    } catch (err) {
      if (err instanceof RiskEngineApiError) {
        setSaveError(
          err.status === 403
            ? "Admin role required to edit signal weights."
            : err.message,
        );
      } else {
        setSaveError("Unexpected error while updating signal.");
      }
    } finally {
      setRowBusy(null);
    }
  }

  async function handleRetrain() {
    setRetraining(true);
    setRetrainMsg(null);
    try {
      await riskengine.mlRetrain();
      setRetrainMsg("Retrain queued — the model will reload automatically when done.");
      // Refresh retrain status after a short delay
      setTimeout(async () => {
        const s = await riskengine.mlRetrainStatus().catch(() => null);
        if (s) setRetrainStatus(s);
        const f = await riskengine.mlFeatures().catch(() => null);
        if (f) setMlFeatures(f);
      }, 3000);
    } catch {
      setRetrainMsg("Failed to queue retrain. Check your admin permissions.");
    } finally {
      setRetraining(false);
    }
  }

  async function handleReload() {
    setMlReloading(true);
    setMlError(null);
    try {
      const r = await riskengine.mlReload();
      setMlLoaded(r.loaded);
    } catch (err) {
      if (err instanceof RiskEngineApiError) {
        setMlError(
          err.status === 403
            ? "Admin role required to reload the ML model."
            : err.message,
        );
      } else {
        setMlError("Unexpected error while reloading the ML scorer.");
      }
    } finally {
      setMlReloading(false);
    }
  }

  const signalCodes = config ? Object.keys(config.signal_weights) : [];

  return (
    <div>
      <PageHeader
        title="Risk Engine"
        subtitle="Thresholds and signal weights that score every live transaction."
        action={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-success">
              <span className="block h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
              Live
            </span>
            {config?.is_default && <Badge tone="ai">Defaults in use</Badge>}
            {config?.updated_at && (
              <span className="text-xs text-text-muted">
                Last edited {new Date(config.updated_at).toLocaleString()}
              </span>
            )}
          </div>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-success/25 bg-success/5 px-4 py-2.5 text-xs text-text-secondary">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-success">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <path d="m9 11 3 3L22 4" />
        </svg>
        <span>
          These settings are <b className="text-text">applied live</b> — the scoring engine reads them on the very next
          transaction, no restart needed. Saving here changes how real payments are scored.
        </span>
      </div>

      {fetchError && (
        <div className="mb-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          {fetchError}
        </div>
      )}

      {/* Performance KPIs */}
      {perf && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <StatCard
            label="30d alerts"
            value={perf.alerts_total_30d}
            hint="total raised"
            tone="primary"
            index={0}
          />
          <StatCard
            label="True positives"
            value={perf.alerts_reported_30d}
            hint="customer-confirmed fraud"
            tone="success"
            index={1}
          />
          <StatCard
            label="False positives"
            value={perf.alerts_confirmed_30d}
            hint="customer said 'it's me'"
            tone="warning"
            index={2}
          />
          <StatCard
            label="TPR"
            value={`${(perf.true_positive_rate * 100).toFixed(1)}%`}
            hint={`${perf.alerts_auto_blocked_30d} auto-blocked`}
            tone="ai"
            index={3}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Thresholds */}
        <MotionCard index={0} interactive={false} className="lg:col-span-2">
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
            <div>
              <h3 className="font-semibold text-text">Risk band thresholds</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Score cut-offs the engine uses to assign each transaction a band.
              </p>
            </div>
            <Badge tone={thresholdsValid ? "success" : "warning"}>
              {thresholdsValid ? "Valid" : "Order error"}
            </Badge>
          </div>
          <div className="px-5 py-5">
            {loading && !draftThresholds ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 rounded-lg" />
                ))}
              </div>
            ) : draftThresholds ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <ThresholdSlider
                  level="low"
                  label="Low"
                  helper="Score floor — at/above this is at least LOW."
                  value={draftThresholds.low}
                  onChange={(v) =>
                    setDraftThresholds({ ...draftThresholds, low: v })
                  }
                />
                <ThresholdSlider
                  level="medium"
                  label="Medium"
                  helper="At/above this score is flagged MEDIUM."
                  value={draftThresholds.medium}
                  onChange={(v) =>
                    setDraftThresholds({ ...draftThresholds, medium: v })
                  }
                />
                <ThresholdSlider
                  level="high"
                  label="High"
                  helper="At/above this score requires re-auth."
                  value={draftThresholds.high}
                  onChange={(v) =>
                    setDraftThresholds({ ...draftThresholds, high: v })
                  }
                />
                <ThresholdSlider
                  level="blocked"
                  label="Blocked"
                  helper="At/above this the engine auto-blocks."
                  value={draftThresholds.blocked}
                  onChange={(v) =>
                    setDraftThresholds({ ...draftThresholds, blocked: v })
                  }
                />
              </div>
            ) : (
              <EmptyState title="Could not load thresholds." />
            )}

            {draftThresholds && (
              <ThresholdPreview thresholds={draftThresholds} />
            )}

            {!thresholdsValid && draftThresholds && (
              <p className="mt-3 text-xs text-danger">
                Thresholds must be strictly ordered: low ≤ medium &lt; high &lt; blocked ≤ 100.
              </p>
            )}
          </div>
        </MotionCard>

        {/* ML status */}
        <MotionCard index={1} interactive={false}>
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">ML scorer</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Status of the optional ML blend layer.
            </p>
          </div>
          <div className="px-5 py-5 space-y-4">
            {mlLoaded === null ? (
              <Skeleton className="h-16 rounded-lg" />
            ) : (
              <div
                className={`flex items-center gap-3 rounded-lg border px-3 py-3 ${
                  mlLoaded ? "border-success/30 bg-success/5" : "border-border bg-bg-elevated/40"
                }`}
              >
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                    mlLoaded ? "bg-success/15 text-success" : "bg-text-muted/15 text-text-muted"
                  }`}
                >
                  {mlLoaded ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                      <path d="M5 12h14" />
                    </svg>
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-text">
                    {mlLoaded ? "Active — rules + ML blend" : "Inactive — rules only"}
                    {mlLoaded && <span className="block h-1.5 w-1.5 rounded-full bg-success animate-pulse" />}
                  </div>
                  <div className="text-[11px] text-text-muted">
                    {mlLoaded
                      ? "Scoring blends the trained model with the rule engine."
                      : "No model on disk — the engine scores with rules alone."}
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-lg border border-border bg-bg-elevated/40 px-3 py-2.5 text-xs text-text-muted">
              Blend weight when active: <span className="text-text font-semibold num-tabular">60%</span> rules ·{" "}
              <span className="text-text font-semibold num-tabular">40%</span> ML probability.
            </div>

            <motion.button
              onClick={handleReload}
              disabled={mlReloading}
              whileHover={{ scale: mlReloading ? 1 : 1.01 }}
              whileTap={{ scale: 0.99 }}
              className="w-full h-10 rounded-lg bg-ai text-[#0B1220] font-semibold text-sm hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
            >
              {mlReloading && (
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity="0.25" />
                  <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              )}
              {mlReloading ? "Reloading…" : "Reload model from disk"}
            </motion.button>

            {mlError && (
              <p className="text-xs text-danger">{mlError}</p>
            )}
          </div>
        </MotionCard>
      </div>

      {/* Signal weights */}
      <MotionCard index={2} interactive={false} className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
          <div>
            <h3 className="font-semibold text-text">Signal weights</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Contribution each detector adds to the rule-based score. Use the row Update button or save all at once.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <AnimatePresence>
              {saveMsg && (
                <motion.span
                  initial={{ opacity: 0, x: 6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-success"
                >
                  {saveMsg}
                </motion.span>
              )}
              {saveError && (
                <motion.span
                  initial={{ opacity: 0, x: 6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-danger"
                >
                  {saveError}
                </motion.span>
              )}
            </AnimatePresence>
            <button
              onClick={handleReset}
              disabled={!dirty || saving}
              className="h-9 px-3 rounded-lg border border-border text-xs text-text-secondary hover:text-text disabled:opacity-40 transition"
            >
              Reset
            </button>
            <button
              onClick={handleSave}
              disabled={!dirty || saving || !thresholdsValid}
              className="h-9 px-4 rounded-lg bg-primary text-[#0B1220] text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition"
            >
              {saving ? "Saving…" : "Save all"}
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-text-muted bg-bg-elevated/40 border-b border-border">
                <th className="text-left font-bold px-5 py-2.5">Detector</th>
                <th className="text-left font-bold px-5 py-2.5">Description</th>
                <th className="text-right font-bold px-5 py-2.5 w-32">Weight</th>
                <th className="text-right font-bold px-5 py-2.5 w-32">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && !config && (
                <>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <tr key={`sk-${i}`} className="border-b border-border/60">
                      <td className="px-5 py-3"><Skeleton className="h-4 w-32 rounded" /></td>
                      <td className="px-5 py-3"><Skeleton className="h-3 w-64 rounded" /></td>
                      <td className="px-5 py-3"><Skeleton className="h-9 w-24 ml-auto rounded-lg" /></td>
                      <td className="px-5 py-3"><Skeleton className="h-9 w-20 ml-auto rounded-lg" /></td>
                    </tr>
                  ))}
                </>
              )}
              {!loading && config &&
                signalCodes.map((code, idx) => {
                  const meta = SIGNAL_LABELS[code] ?? {
                    label: code,
                    description: "Custom detector.",
                  };
                  const isDirty = draftWeights[code] !== config.signal_weights[code];
                  const isRowBusy = rowBusy === code;
                  return (
                    <motion.tr
                      key={code}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(0.25, idx * 0.03),
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="border-b border-border/60 hover:bg-surface transition align-middle"
                    >
                      <td className="px-5 py-3">
                        <div className="font-semibold text-text">{meta.label}</div>
                        <div className="text-[11px] font-mono text-text-muted">{code}</div>
                      </td>
                      <td className="px-5 py-3 text-text-secondary text-xs">
                        {meta.description}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={draftWeights[code] ?? 0}
                          onChange={(e) => {
                            const v = Math.max(
                              0,
                              Math.min(100, Number.parseInt(e.target.value, 10) || 0),
                            );
                            setDraftWeights({ ...draftWeights, [code]: v });
                          }}
                          className={`h-9 w-24 rounded-lg border bg-bg-elevated px-2 text-right text-sm num-tabular focus:ring-2 focus:ring-primary/30 outline-none transition ${
                            isDirty
                              ? "border-primary/60"
                              : "border-border focus:border-primary"
                          }`}
                        />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <motion.button
                          onClick={() => handleRowUpdate(code)}
                          disabled={!isDirty || isRowBusy}
                          whileTap={{ scale: 0.97 }}
                          className={`h-9 px-3 rounded-lg text-xs font-semibold transition border ${
                            rowSaved === code
                              ? "border-success/40 bg-success-soft text-success"
                              : isDirty
                                ? "border-primary/40 bg-primary-soft text-primary hover:bg-primary hover:text-[#0B1220]"
                                : "border-border bg-bg-elevated text-text-muted"
                          } disabled:opacity-50`}
                        >
                          {isRowBusy
                            ? "Saving…"
                            : rowSaved === code
                              ? "Saved"
                              : "Update"}
                        </motion.button>
                      </td>
                    </motion.tr>
                  );
                })}
              {!loading && config && signalCodes.length === 0 && (
                <tr>
                  <td colSpan={4}>
                    <EmptyState title="No detectors registered." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </MotionCard>

      {/* ── Adaptive Learning Status ───────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        <MotionCard index={5} interactive={false}>
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-text">Adaptive Learning</h3>
              <p className="text-xs text-text-muted mt-0.5">
                The model retrains automatically once enough user feedback accumulates.
              </p>
            </div>
            {retrainStatus?.ready_to_retrain && (
              <Badge tone="warning">Retrain due</Badge>
            )}
          </div>
          <div className="px-5 py-5 space-y-4">
            {!retrainStatus ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-8 rounded-lg" />)}
              </div>
            ) : (
              <>
                {/* Progress toward retrain threshold */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-text-secondary">
                      Feedback collected since last retrain
                    </span>
                    <span className="text-xs font-bold tabular-nums text-text">
                      {retrainStatus.labels_since_last_retrain} / {retrainStatus.retrain_threshold}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-bg-elevated border border-border overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${Math.min(100, (retrainStatus.labels_since_last_retrain / retrainStatus.retrain_threshold) * 100)}%`,
                      }}
                      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-full rounded-full ${retrainStatus.ready_to_retrain ? "bg-warning" : "bg-primary"}`}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-text-muted">
                    Every time a user responds to a fraud alert (&ldquo;it was me&rdquo; or &ldquo;report fraud&rdquo;),
                    a labeled training sample is added. When {retrainStatus.retrain_threshold} new
                    samples accumulate, the model retrains itself automatically.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-border bg-bg-elevated/40 px-3 py-2.5">
                    <div className="text-text-muted font-semibold uppercase tracking-wider text-[10px]">Total labeled</div>
                    <div className="text-lg font-bold tabular-nums text-text mt-0.5">{retrainStatus.total_labeled_alerts}</div>
                    <div className="text-[10px] text-text-muted">feedback responses received</div>
                  </div>
                  <div className="rounded-lg border border-border bg-bg-elevated/40 px-3 py-2.5">
                    <div className="text-text-muted font-semibold uppercase tracking-wider text-[10px]">Model version</div>
                    <div className="text-lg font-bold tabular-nums text-text mt-0.5">v{retrainStatus.current_version}</div>
                    <div className="text-[10px] text-text-muted">
                      {retrainStatus.last_retrain_at
                        ? `Last: ${new Date(retrainStatus.last_retrain_at).toLocaleDateString()}`
                        : "Never retrained"}
                    </div>
                  </div>
                </div>

                <motion.button
                  onClick={handleRetrain}
                  disabled={retraining}
                  whileHover={{ scale: retraining ? 1 : 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  className="w-full h-10 rounded-lg bg-ai text-[#0B1220] font-semibold text-sm hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  {retraining && (
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity="0.25" />
                      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  )}
                  {retraining ? "Queuing retrain…" : "Retrain model now"}
                </motion.button>

                {retrainMsg && (
                  <p className="text-xs text-success">{retrainMsg}</p>
                )}
              </>
            )}
          </div>
        </MotionCard>

        {/* ── ML Feature Importances ────────────────────────────────────── */}
        <MotionCard index={6} interactive={false}>
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">What the ML Model Looks At</h3>
            <p className="text-xs text-text-muted mt-0.5">
              The 8 factors the Gradient Boosting model uses to assess fraud risk,
              ranked by how much each one influences the decision.
            </p>
          </div>
          <div className="px-5 py-4 space-y-3">
            {!mlFeatures || mlFeatures.features.length === 0 ? (
              <div className="rounded-lg border border-border bg-bg-elevated/40 px-4 py-6 text-center">
                <p className="text-sm text-text-muted">
                  {mlFeatures?.model_loaded === false
                    ? "No trained model loaded. Run the seed-and-train script or trigger a retrain."
                    : "Loading feature importances…"}
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-border bg-bg-elevated/30 px-3 py-2 text-xs text-text-muted">
                  Blend: <span className="text-text font-semibold">60% rule signals</span> +{" "}
                  <span className="text-text font-semibold">40% ML probability</span> → final risk score
                </div>
                {mlFeatures.features.map((f, i) => (
                  <motion.div
                    key={f.name}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04, duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-text">{f.label}</span>
                      <span className="text-xs font-bold tabular-nums text-primary">{f.importance_pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-bg-elevated border border-border overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${f.importance_pct}%` }}
                        transition={{ delay: 0.1 + i * 0.04, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full bg-primary"
                      />
                    </div>
                    <p className="text-[11px] text-text-muted">{f.description}</p>
                  </motion.div>
                ))}
              </>
            )}
          </div>
        </MotionCard>
      </div>

      {/* Performance + explainer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        <MotionCard index={3} interactive={false}>
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">Model performance — last 30 days</h3>
            <p className="text-xs text-text-muted mt-0.5">
              How analysts and customers labelled the alerts we raised.
            </p>
          </div>
          <div className="px-5 py-5">
            {!perf ? (
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 rounded-lg" />
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <PerfTile label="Total alerts" value={perf.alerts_total_30d} tone="text-text" />
                  <PerfTile
                    label="Confirmed (false positives)"
                    value={perf.alerts_confirmed_30d}
                    tone="text-warning"
                  />
                  <PerfTile
                    label="Reported (true positives)"
                    value={perf.alerts_reported_30d}
                    tone="text-success"
                  />
                  <PerfTile
                    label="Pending review"
                    value={perf.alerts_pending_30d}
                    tone="text-text-secondary"
                  />
                  <PerfTile
                    label="Auto-blocked"
                    value={perf.alerts_auto_blocked_30d}
                    tone="text-critical"
                  />
                  <PerfTile
                    label="True-positive rate"
                    value={`${(perf.true_positive_rate * 100).toFixed(1)}%`}
                    tone="text-primary"
                  />
                </div>

                <div className="mt-4 rounded-lg border border-border bg-bg-elevated/40 px-3 py-3 text-xs text-text-muted">
                  Of the {perf.alerts_confirmed_30d + perf.alerts_reported_30d} alerts where the
                  customer responded, {perf.alerts_reported_30d} were confirmed fraud and{" "}
                  {perf.alerts_confirmed_30d} were dismissed as the customer&apos;s own activity.
                </div>
              </>
            )}
          </div>
        </MotionCard>

        <MotionCard index={4} interactive={false}>
          <div className="px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-text">Score breakdown explainer</h3>
            <p className="text-xs text-text-muted mt-0.5">
              How rule_score and ml_probability blend into the final score.
            </p>
          </div>
          <div className="px-5 py-5">
            <Explainer
              thresholds={draftThresholds ?? config?.thresholds ?? null}
              mlLoaded={mlLoaded === true}
            />
          </div>
        </MotionCard>
      </div>
    </div>
  );
}

// ─── Sub components ──────────────────────────────────────────────────────

function ThresholdSlider({
  level,
  label,
  helper,
  value,
  onChange,
}: {
  level: "low" | "medium" | "high" | "blocked";
  label: string;
  helper: string;
  value: number;
  onChange: (v: number) => void;
}) {
  const tonePalette: Record<typeof level, string> = {
    low: "accent-success",
    medium: "accent-warning",
    high: "accent-danger",
    blocked: "accent-critical",
  };
  return (
    <div className="rounded-lg border border-border bg-bg-elevated/40 px-3 py-3">
      <div className="flex items-center justify-between mb-2">
        <label className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
          {label}
        </label>
        <RiskBadge level={level} />
      </div>
      <div className="flex items-baseline gap-2">
        <div className={`text-2xl font-extrabold num-tabular ${BAND_TONES[level]}`}>
          <CountUp value={value} duration={400} />
        </div>
        <span className="text-xs text-text-muted">/ 100</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        onChange={(e) => onChange(Math.max(0, Math.min(100, Number(e.target.value))))}
        className={`mt-2 w-full ${tonePalette[level]} cursor-pointer`}
      />
      <p className="mt-2 text-[11px] text-text-muted leading-snug">{helper}</p>
    </div>
  );
}

function ThresholdPreview({ thresholds }: { thresholds: RiskThresholds }) {
  const { low, medium, high, blocked } = thresholds;
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  return (
    <div className="mt-5">
      <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted mb-2">
        Score band preview
      </div>
      <div className="relative h-3 w-full rounded-full overflow-hidden border border-border bg-bg-elevated">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${clamp(medium)}%` }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="absolute top-0 bottom-0 left-0 bg-success/60"
        />
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${clamp(high - medium)}%` }}
          transition={{ duration: 0.5, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          style={{ left: `${clamp(medium)}%` }}
          className="absolute top-0 bottom-0 bg-warning/60"
        />
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${clamp(blocked - high)}%` }}
          transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          style={{ left: `${clamp(high)}%` }}
          className="absolute top-0 bottom-0 bg-danger/60"
        />
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${100 - clamp(blocked)}%` }}
          transition={{ duration: 0.5, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          style={{ left: `${clamp(blocked)}%` }}
          className="absolute top-0 bottom-0 bg-critical/70"
        />
      </div>
      <div className="mt-2 flex justify-between text-[11px] font-mono num-tabular">
        <span className={BAND_TONES.low}>{low}</span>
        <span className={BAND_TONES.medium}>{medium}</span>
        <span className={BAND_TONES.high}>{high}</span>
        <span className={BAND_TONES.blocked}>{blocked}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
          <span className="h-1.5 w-1.5 rounded-full bg-success" />
          LOW &lt; {medium}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning">
          <span className="h-1.5 w-1.5 rounded-full bg-warning" />
          MED {medium}–{high - 1}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/30 bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger">
          <span className="h-1.5 w-1.5 rounded-full bg-danger" />
          HIGH {high}–{blocked - 1}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-critical/30 bg-critical-soft px-2 py-0.5 text-[11px] font-semibold text-critical">
          <span className="h-1.5 w-1.5 rounded-full bg-critical" />
          BLOCK ≥ {blocked}
        </span>
      </div>
    </div>
  );
}

function PerfTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone: string;
}) {
  const isNumeric = typeof value === "number";
  return (
    <div className="rounded-lg border border-border bg-bg-elevated/40 px-3 py-3">
      <div className={`text-2xl font-bold num-tabular ${tone}`}>
        {isNumeric ? <CountUp value={value as number} /> : value}
      </div>
      <div className="text-[11px] text-text-muted mt-1">{label}</div>
    </div>
  );
}

function Explainer({
  thresholds,
  mlLoaded,
}: {
  thresholds: RiskThresholds | null;
  mlLoaded: boolean;
}) {
  const ruleSignals: Array<{ code: string; label: string; weight: number }> = [
    { code: "new_recipient", label: "First-time recipient", weight: 25 },
    { code: "large_amount", label: "Amount above your usual", weight: 20 },
    { code: "odd_hour", label: "Unusual hour (UTC 02:00)", weight: 12 },
  ];
  const ruleScore = ruleSignals.reduce((s, x) => s + x.weight, 0);
  const mlProb = 0.72;
  const mlScore = mlProb * 100;
  const RULE_WEIGHT = 0.6;
  const blended = mlLoaded
    ? ruleScore * RULE_WEIGHT + mlScore * (1 - RULE_WEIGHT)
    : ruleScore;

  const band = (() => {
    if (!thresholds) return null;
    if (blended >= thresholds.blocked) return "blocked" as const;
    if (blended >= thresholds.high) return "high" as const;
    if (blended >= thresholds.medium) return "medium" as const;
    return "low" as const;
  })();

  return (
    <div className="space-y-3 text-sm">
      <p className="text-text-secondary">
        A customer attempts to send <span className="text-text font-semibold">RWF 80,000</span>{" "}
        to a phone they&apos;ve never paid before, at 02:00 UTC. The engine evaluates each
        detector and sums the weights to a <em>rule score</em>, then blends with the ML model
        if it&apos;s loaded.
      </p>

      <ul className="rounded-lg border border-border bg-bg-elevated/40 divide-y divide-border">
        {ruleSignals.map((s, i) => (
          <motion.li
            key={s.code}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.08 + i * 0.05, duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center justify-between px-3 py-2 text-xs"
          >
            <span className="text-text-secondary">{s.label}</span>
            <span className="font-mono num-tabular text-text">+{s.weight}</span>
          </motion.li>
        ))}
        <li className="flex items-center justify-between px-3 py-2 text-xs bg-surface">
          <span className="font-semibold text-text">rule_score</span>
          <span className="font-mono num-tabular font-semibold text-text">{ruleScore}</span>
        </li>
      </ul>

      <div className="rounded-lg border border-border bg-bg-elevated/40 px-3 py-3 text-xs space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-text-secondary">ml_probability</span>
          <span className="font-mono num-tabular text-text">
            {mlLoaded ? mlProb.toFixed(2) : "n/a"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-text-secondary">ml_score (prob × 100)</span>
          <span className="font-mono num-tabular text-text">
            {mlLoaded ? mlScore.toFixed(0) : "—"}
          </span>
        </div>
        <div className="border-t border-border pt-2 flex items-center justify-between">
          <span className="font-semibold text-text">
            blended = {mlLoaded ? "0.6·rule + 0.4·ml" : "rule_score (ML offline)"}
          </span>
          <span className="font-mono num-tabular font-semibold text-text">{blended.toFixed(0)}</span>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary-soft px-3 py-2.5">
        <span className="text-sm font-semibold text-text">Final decision</span>
        {band ? <RiskBadge level={band} /> : <span className="text-xs text-text-muted">—</span>}
      </div>
    </div>
  );
}
