"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

import {
  admin,
  ApiError,
  formatRWF,
  formatRelative,
  risk,
  type AdminTransaction,
  type MoneySource,
  type OverviewResponse,
  type RiskScoreDTO,
  type TxnKind,
} from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { RiskBadge, StatusBadge } from "@/components/badge";
import { StatCard } from "@/components/ui/stat-card";
import { MotionCard } from "@/components/ui/motion-card";
import { CountUp } from "@/components/ui/count-up";
import { EmptyState } from "@/components/ui/empty-state";

const SOURCES: MoneySource[] = ["MTN MoMo", "Airtel Money"];
const KINDS: TxnKind[] = ["send", "bill"];

type ScoredEvent = {
  at: string;
  input: {
    kind: TxnKind;
    amount: number;
    recipient_name: string;
    source: MoneySource;
  };
  verdict: RiskScoreDTO;
};

const FEED_PAGE_SIZE = 12;

export default function DashboardPage() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [feed, setFeed] = useState<AdminTransaction[]>([]);
  const [feedTotal, setFeedTotal] = useState(0);
  const [feedPage, setFeedPage] = useState(0);
  const [feedView, setFeedView] = useState<"grid" | "list">("grid"); // grid is the default
  const [scored, setScored] = useState<ScoredEvent[]>([]);
  const [apiHealthy, setApiHealthy] = useState<boolean | null>(null);
  // Track which feed ids we've already seen, so newly arriving rows can animate in.
  const seenFeedIdsRef = useRef<Set<string>>(new Set());
  const [newFeedIds, setNewFeedIds] = useState<Set<string>>(new Set());

  // Load overview + live feed (paginated). New-row detection resets when
  // the page changes so old IDs from page 0 don't pollute later pages.
  useEffect(() => {
    let cancelled = false;
    // Reset "seen" so navigating pages doesn't flag the new page's rows as new.
    seenFeedIdsRef.current = new Set();
    setNewFeedIds(new Set());

    const tick = async () => {
      try {
        const [o, t] = await Promise.all([
          admin.overview(),
          admin.transactions({
            limit: FEED_PAGE_SIZE,
            offset: feedPage * FEED_PAGE_SIZE,
          }),
        ]);
        if (cancelled) return;
        setOverview(o);
        // Detect new feed ids vs. previously seen ones.
        const incoming = t.items;
        const seen = seenFeedIdsRef.current;
        const justAppeared = new Set<string>();
        for (const row of incoming) {
          if (!seen.has(row.id)) justAppeared.add(row.id);
        }
        // First load on this page → don't flag everything as "new".
        if (seen.size === 0) {
          incoming.forEach((row) => seen.add(row.id));
          setNewFeedIds(new Set());
        } else {
          justAppeared.forEach((id) => seen.add(id));
          // Only animate row-arrival on the live page (page 0); on later
          // pages the data is historical so the slide-in would be noise.
          setNewFeedIds(feedPage === 0 ? justAppeared : new Set());
        }
        setFeed(incoming);
        setFeedTotal(t.total);
        setApiHealthy(true);
      } catch {
        if (!cancelled) setApiHealthy(false);
      }
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [feedPage]);

  // If the total grew (so the user is no longer on a valid page), snap back to 0.
  const totalPages = Math.max(1, Math.ceil(feedTotal / FEED_PAGE_SIZE));
  useEffect(() => {
    if (feedPage >= totalPages) setFeedPage(0);
  }, [feedPage, totalPages]);

  // ─── Stat tiles ──────────────────────────────────────────────────
  const tiles = useMemo(() => {
    const k = overview?.kpis;
    const txToday = k?.transactions_today ?? 0;
    const blocked = k?.blocked_today ?? 0;
    const pending = k?.alerts_pending ?? 0;
    const total = k?.transactions_total ?? 0;
    const flagRate = txToday > 0 ? Math.round((blocked / txToday) * 100) : 0;
    return { txToday, blocked, pending, total, flagRate };
  }, [overview]);

  const trend = overview?.trend_14d ?? [];
  const txSpark = trend.map((p) => p.transactions);
  const alertSpark = trend.map((p) => p.alerts);

  // ─── Workbench state ──────────────────────────────────────────────
  const [kind, setKind] = useState<TxnKind>("send");
  const [source, setSource] = useState<MoneySource>("MTN MoMo");
  const [amount, setAmount] = useState("18000");
  const [recipientName, setRecipientName] = useState("Test Recipient");
  const [recipientPhone, setRecipientPhone] = useState("0788123456");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastVerdict, setLastVerdict] = useState<RiskScoreDTO | null>(null);
  // Bump on every new verdict so child animations can re-trigger.
  const [verdictKey, setVerdictKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const runScore = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const verdict = await risk.scorePreview({
        kind,
        recipient_name: recipientName.trim() || "Unknown",
        recipient_phone: recipientPhone.trim(),
        source,
        amount: parseFloat(amount) || 0,
        note: note.trim() || undefined,
      });
      setLastVerdict(verdict);
      setVerdictKey((k) => k + 1);
      setScored((prev) => [
        {
          at: new Date().toLocaleTimeString(),
          input: { kind, amount: parseFloat(amount) || 0, recipient_name: recipientName, source },
          verdict,
        },
        ...prev.slice(0, 19),
      ]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Risk check failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {/* ── Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary mb-2">
            Dashboard
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-text">
            Mission control
          </h1>
          <p className="mt-2 text-sm text-text-secondary max-w-xl">
            Real-time fraud monitoring across MTN MoMo & Airtel Money — score, watch, and react in one place.
          </p>
        </div>
        <HealthPill ok={apiHealthy} />
      </div>

      {/* ── Today's pulse ── */}
      <section>
        <SectionLabel eyebrow="Today's pulse" detail="Updated continuously" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
          <StatCard
            label="Scored today"
            value={tiles.txToday}
            hint={`${tiles.total.toLocaleString()} all-time`}
            tone="primary"
            sparkline={txSpark}
            index={0}
          />
          <StatCard
            label="Flagged today"
            value={tiles.blocked}
            hint={`${tiles.flagRate}% of today`}
            tone="danger"
            sparkline={alertSpark}
            index={1}
          />
          <StatCard
            label="Pending alerts"
            value={tiles.pending}
            hint="awaiting analyst review"
            tone={tiles.pending > 0 ? "warning" : "muted"}
            sparkline={alertSpark}
            index={2}
          />
          <StatCard
            label="New users · 24h"
            value={overview?.kpis.users_new_24h ?? 0}
            hint={`${(overview?.kpis.users_total ?? 0).toLocaleString()} registered`}
            tone="ai"
            index={3}
          />
        </div>
      </section>

      {/* ── 14-day trend ── */}
      {trend.length > 0 && (
        <section>
          <SectionLabel
            eyebrow="Trend · last 14 days"
            detail="Transactions vs. alerts"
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
            <TrendChart points={trend} />
          </MotionCard>
        </section>
      )}

      {/* ── Workbench + Live feed ── */}
      <section>
        <SectionLabel eyebrow="Workbench & live activity" detail="Score, watch, react" />
      <div className="flex flex-col gap-5 mt-3">
        {/* — Workbench · compact horizontal command bar — */}
        <MotionCard index={5} interactive={false} className="overflow-hidden">
          <div className="px-5 pt-4 pb-3 border-b border-border flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted">
                Workbench
              </div>
              <div className="text-base font-bold text-text">Score a transaction</div>
            </div>
            <div className="text-xs text-text-muted">
              Hypothetical run · doesn&apos;t persist
            </div>
          </div>

          <div className="px-5 py-4">
            {/* Single-row form on lg+, collapses gracefully on smaller widths */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-[100px_140px_130px_150px_minmax(0,1fr)_auto] gap-3 items-end">
              <Field label="Kind">
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as TxnKind)}
                  className={inputCls}
                >
                  {KINDS.map((k) => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </select>
              </Field>

              <Field label="Source">
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as MoneySource)}
                  className={inputCls}
                >
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </Field>

              <Field label="Amount (RWF)">
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                  inputMode="numeric"
                  className={inputCls}
                />
              </Field>

              <Field label="Recipient phone">
                <input
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className={inputCls}
                />
              </Field>

              <Field label="Recipient name">
                <input
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className={inputCls}
                />
              </Field>

              <motion.button
                onClick={runScore}
                disabled={busy || !amount}
                whileTap={{ scale: 0.97 }}
                className="h-10 inline-flex items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold whitespace-nowrap transition hover:bg-primary-deep disabled:opacity-50 disabled:cursor-not-allowed col-span-2 md:col-span-3 lg:col-span-1"
                style={{ color: "#0B1220" }}
              >
                {busy ? "Scoring…" : "Run risk check"}
              </motion.button>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-3 rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-xs text-danger"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {lastVerdict && (
                <CompactVerdict key={verdictKey} verdict={lastVerdict} />
              )}
            </AnimatePresence>
          </div>
        </MotionCard>

        {/* — Live feed + scored history (full width below the workbench) — */}
        <div className="flex flex-col gap-5 min-w-0">
          <MotionCard index={7} interactive={false} className="overflow-hidden order-2">
            <div className="px-5 pt-5 pb-3 border-b border-border flex items-baseline justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted">
                  Scored runs
                </div>
                <div className="mt-0.5 text-base font-bold text-text">
                  Workbench history
                </div>
              </div>
              <div className="text-xs text-text-muted">
                <span className="num-tabular font-bold text-text">{scored.length}</span> this session
              </div>
            </div>
            <div className="overflow-x-auto">
              {scored.length === 0 ? (
                <EmptyState
                  icon={
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 11l3 3 8-8" />
                      <path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" />
                    </svg>
                  }
                  title="No scores yet"
                  description="Run a hypothetical transaction on the left to populate this stream."
                />
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] uppercase tracking-wider text-text-muted bg-bg-elevated/40">
                    <tr>
                      <th className="px-5 py-3">Time</th>
                      <th className="px-5 py-3">Kind</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3">Risk</th>
                      <th className="px-5 py-3">Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scored.map((s, i) => (
                      <motion.tr
                        key={`${s.at}-${i}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(0.25, i * 0.02),
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="border-t border-border"
                      >
                        <td className="px-5 py-3 text-xs text-text-muted num-tabular">{s.at}</td>
                        <td className="px-5 py-3 text-text capitalize">{s.input.kind}</td>
                        <td className="px-5 py-3 font-semibold text-text text-right num-tabular">
                          RWF {formatRWF(s.input.amount, { hideSign: true })}
                        </td>
                        <td className="px-5 py-3">
                          <RiskScoreBar score={parseFloat(s.verdict.score)} level={s.verdict.level} />
                        </td>
                        <td className="px-5 py-3">
                          <DecisionPill level={s.verdict.level} />
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </MotionCard>

          <MotionCard index={6} interactive={false} className="overflow-hidden order-1">
            <div className="px-5 pt-5 pb-3 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted">
                  Live feed
                </div>
                <div className="mt-0.5 text-base font-bold text-text">
                  Real activity across the platform
                </div>
              </div>
              <div className="flex items-center gap-3">
                <ViewToggle view={feedView} onChange={setFeedView} />
                <div className="text-xs text-text-muted inline-flex items-center gap-1.5">
                  <span className="block h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                  {feedPage === 0 ? "refreshes every 3s" : `page ${feedPage + 1}`}
                </div>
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
            ) : feedView === "grid" ? (
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                <AnimatePresence initial={false}>
                  {feed.map((t, i) => (
                    <FeedGridCard
                      key={t.id}
                      txn={t}
                      isNew={newFeedIds.has(t.id)}
                      index={i}
                    />
                  ))}
                </AnimatePresence>
              </div>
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

            {/* Pagination footer */}
            {feedTotal > 0 && (
              <FeedPagination
                page={feedPage}
                pageSize={FEED_PAGE_SIZE}
                total={feedTotal}
                onPage={setFeedPage}
                shownThisPage={feed.length}
              />
            )}
          </MotionCard>
        </div>
      </div>
      </section>
    </div>
  );
}

// ─── Subcomponents ──────────────────────────────────────────────────────

const inputCls =
  "h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition";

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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

function HealthPill({ ok }: { ok: boolean | null }) {
  if (ok === null) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-text-muted">
        <span className="block h-2 w-2 rounded-full bg-text-muted animate-pulse" />
        connecting…
      </span>
    );
  }
  if (!ok) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-danger/40 bg-danger-soft px-3 py-1 text-xs text-danger">
        <span className="block h-2 w-2 rounded-full bg-danger" />
        API offline
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-success/40 bg-success-soft px-3 py-1 text-xs text-success">
      <span className="block h-2 w-2 rounded-full bg-success animate-pulse" />
      API live
    </span>
  );
}

function ViewToggle({
  view,
  onChange,
}: {
  view: "grid" | "list";
  onChange: (v: "grid" | "list") => void;
}) {
  return (
    <div className="inline-flex items-center rounded-lg border border-border bg-bg-elevated p-0.5">
      <button
        onClick={() => onChange("grid")}
        aria-label="Grid view"
        aria-pressed={view === "grid"}
        className={`grid h-7 w-7 place-items-center rounded-md transition ${
          view === "grid"
            ? "bg-primary/15 text-primary"
            : "text-text-muted hover:text-text-secondary"
        }`}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
          <rect x="14" y="14" width="7" height="7" />
        </svg>
      </button>
      <button
        onClick={() => onChange("list")}
        aria-label="List view"
        aria-pressed={view === "list"}
        className={`grid h-7 w-7 place-items-center rounded-md transition ${
          view === "list"
            ? "bg-primary/15 text-primary"
            : "text-text-muted hover:text-text-secondary"
        }`}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>
    </div>
  );
}

function FeedGridCard({
  txn,
  isNew,
  index,
}: {
  txn: AdminTransaction;
  isNew: boolean;
  index: number;
}) {
  return (
    <motion.div
      layout
      initial={
        isNew
          ? { opacity: 0, y: -12, boxShadow: "0 0 0 1px rgba(6,182,212,0.30)" }
          : { opacity: 0, y: 6 }
      }
      animate={{ opacity: 1, y: 0, boxShadow: "0 0 0 1px rgba(255,255,255,0)" }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={
        isNew
          ? {
              type: "spring",
              stiffness: 240,
              damping: 22,
              mass: 0.8,
              boxShadow: { duration: 1.4, ease: "easeOut" },
            }
          : {
              duration: 0.24,
              delay: Math.min(0.18, index * 0.025),
              ease: [0.22, 1, 0.36, 1],
            }
      }
      className="rounded-xl border border-border bg-bg-elevated/40 hover:bg-bg-elevated/70 hover:border-primary/30 transition p-4 flex flex-col gap-2"
    >
      {/* Top row: time + risk badge */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-text-muted">
          {formatRelative(txn.created_at)}
        </span>
        <div className="flex items-center gap-1.5">
          <RiskBadge level={txn.risk_level} />
          {txn.risk_score && (
            <span className="text-[10px] font-mono text-text-muted num-tabular">
              {parseFloat(txn.risk_score).toFixed(0)}
            </span>
          )}
        </div>
      </div>

      {/* Sender → Recipient */}
      <div className="flex items-center gap-1.5 text-sm min-w-0">
        <span className="truncate text-text-secondary">{txn.sender_name ?? "—"}</span>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-text-muted shrink-0">
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="13 6 19 12 13 18" />
        </svg>
        <span className="truncate text-text font-medium">{txn.recipient_name}</span>
      </div>

      {/* Amount + status */}
      <div className="flex items-end justify-between gap-2 mt-1">
        <div>
          <div className="text-lg font-bold text-text num-tabular leading-none">
            RWF {formatRWF(txn.total, { hideSign: true })}
          </div>
          <div className="text-[10px] text-text-muted mt-1 font-mono">
            {txn.reference}
          </div>
        </div>
        <StatusBadge status={txn.status} />
      </div>
    </motion.div>
  );
}

function FeedPagination({
  page,
  pageSize,
  total,
  onPage,
  shownThisPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  shownThisPage: number;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : page * pageSize + 1;
  const to = page * pageSize + shownThisPage;
  const isFirst = page === 0;
  const isLast = page >= totalPages - 1;

  return (
    <div className="px-5 py-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
      <span className="text-xs text-text-muted">
        Showing{" "}
        <span className="text-text font-semibold num-tabular">{from}</span>
        –
        <span className="text-text font-semibold num-tabular">{to}</span>
        {" "}of{" "}
        <span className="text-text font-semibold num-tabular">
          {total.toLocaleString()}
        </span>
      </span>

      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onPage(Math.max(0, page - 1))}
          disabled={isFirst}
          className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          Prev
        </button>

        <span className="text-xs text-text-muted px-2 num-tabular">
          Page <span className="text-text font-semibold">{page + 1}</span> of{" "}
          <span className="text-text font-semibold">{totalPages}</span>
        </span>

        <button
          onClick={() => onPage(Math.min(totalPages - 1, page + 1))}
          disabled={isLast}
          className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          Next
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function RiskScoreBar({ score, level }: { score: number; level: string }) {
  const color =
    level === "blocked" || level === "high"
      ? "#EF4444"
      : level === "medium"
      ? "#F59E0B"
      : "#10B981";
  const pct = Math.min(100, score);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 rounded-full bg-bg-elevated overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="h-full"
          style={{ background: color }}
        />
      </div>
      <span className="text-xs font-mono font-bold num-tabular" style={{ color }}>
        {Math.round(score)}
      </span>
    </div>
  );
}

function DecisionPill({ level }: { level: string }) {
  if (level === "blocked") {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-critical-soft text-critical border border-critical/40">
        BLOCK
      </span>
    );
  }
  if (level === "high") {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-danger-soft text-danger border border-danger/40">
        REVIEW
      </span>
    );
  }
  if (level === "medium") {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-warning-soft text-warning border border-warning/40">
        CHALLENGE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-success-soft text-success border border-success/40">
      ALLOW
    </span>
  );
}

function CompactVerdict({ verdict }: { verdict: RiskScoreDTO }) {
  const score = Math.round(parseFloat(verdict.score));
  const confidence = Math.round(parseFloat(verdict.confidence) * 100);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ type: "spring", stiffness: 220, damping: 22, mass: 0.8 }}
      className="mt-4 rounded-xl border border-border bg-bg-elevated/60 p-3 flex flex-wrap items-center gap-x-5 gap-y-2"
    >
      <DecisionPill level={verdict.level} />

      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-extrabold text-text num-tabular leading-none">
          <CountUp value={score} duration={500} />
        </span>
        <span className="text-[10px] uppercase tracking-wider text-text-muted">score</span>
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className="text-sm font-bold text-text num-tabular">
          <CountUp value={confidence} duration={500} suffix="%" />
        </span>
        <span className="text-[10px] uppercase tracking-wider text-text-muted">confidence</span>
      </div>

      <p className="text-xs text-text-secondary flex-1 min-w-[200px]">{verdict.summary}</p>

      {verdict.signals.length > 0 && (
        <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
          {verdict.signals.map((s, i) => (
            <motion.span
              key={s.code}
              initial={{ opacity: 0, y: 4, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                delay: 0.1 + Math.min(0.2, i * 0.03),
                type: "spring",
                stiffness: 260,
                damping: 20,
              }}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] text-text-secondary"
            >
              {s.label}
              <span className="font-mono text-text-muted num-tabular">+{s.weight}</span>
            </motion.span>
          ))}
        </div>
      )}
    </motion.div>
  );
}

function Verdict({ verdict }: { verdict: RiskScoreDTO }) {
  const score = Math.round(parseFloat(verdict.score));
  const confidence = Math.round(parseFloat(verdict.confidence) * 100);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ type: "spring", stiffness: 220, damping: 22, mass: 0.8 }}
      className="rounded-xl border border-border bg-bg-elevated/60 p-4 mt-1"
    >
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-widest text-text-muted">
          Verdict
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15, type: "spring", stiffness: 320, damping: 18 }}
        >
          <DecisionPill level={verdict.level} />
        </motion.div>
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl font-extrabold text-text num-tabular">
          <CountUp value={score} duration={700} />
        </span>
        <span className="text-xs text-text-muted">risk score</span>
        <span className="ml-auto text-xs text-text-muted num-tabular">
          conf <CountUp value={confidence} duration={700} suffix="%" />
        </span>
      </div>
      <p className="mt-2 text-sm text-text-secondary">{verdict.summary}</p>
      {verdict.signals.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {verdict.signals.map((s, i) => (
            <motion.span
              key={s.code}
              initial={{ opacity: 0, y: 4, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                delay: 0.25 + Math.min(0.25, i * 0.04),
                type: "spring",
                stiffness: 260,
                damping: 20,
              }}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] text-text-secondary"
            >
              {s.label}
              <span className="font-mono text-text-muted num-tabular">+{s.weight}</span>
            </motion.span>
          ))}
        </div>
      )}
    </motion.div>
  );
}

// ─── Trend chart (volume vs. alerts, 14d) ───────────────────────────
type TrendPt = {
  date: string;
  transactions: number;
  alerts: number;
  volume: string;
};

function TrendChart({ points }: { points: TrendPt[] }) {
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
