"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import {
  admin,
  formatRWF,
  formatRelative,
  type AlertCaseFile,
  type AlertDecisionAction,
} from "@/lib/api";
import { Badge, RiskBadge, StatusBadge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { EmptyState } from "@/components/ui/empty-state";

export default function AlertCaseFilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [data, setData] = useState<AlertCaseFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<AlertDecisionAction | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Silent refetch used after a decision (no loading flash).
  const refresh = useCallback(() => {
    if (!id) return;
    admin
      .alertDetail(id)
      .then((d) => setData(d))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    admin
      .alertDetail(id)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load alert");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const decide = async (action: AlertDecisionAction) => {
    if (busy) return;
    setBusy(action);
    setResult(null);
    try {
      const res = await admin.alertDecision(id, action, note.trim() || undefined);
      setResult({ ok: true, text: res.message });
      setNote("");
      refresh();
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "Action failed" });
    } finally {
      setBusy(null);
    }
  };

  if (loading && !data) {
    return <div className="p-8 text-sm text-text-muted">Loading case file…</div>;
  }
  if (error || !data) {
    return (
      <div className="p-8">
        <EmptyState
          title="Couldn’t load this alert"
          description={error ?? "It may have been removed."}
        />
        <button onClick={() => router.push("/alerts")} className="mt-4 text-sm text-primary">
          ← Back to alerts
        </button>
      </div>
    );
  }

  const { alert, subscriber, transaction, recent_transactions, prior_alerts } = data;
  const confidencePct = Math.round(parseFloat(alert.confidence) * 100);
  const score = Math.round(parseFloat(alert.score));
  const resolved = alert.status !== "pending" && alert.status !== "auto_blocked";
  const maxWeight = Math.max(1, ...alert.signals.map((s) => Math.abs(s.weight)));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <button
          onClick={() => router.push("/alerts")}
          className="text-xs text-text-muted hover:text-text transition mb-3"
        >
          ← Alerts
        </button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-text">Case file</h1>
              <RiskBadge level={alert.level} />
              <StatusBadge status={alert.status} />
            </div>
            <p className="mt-1 text-sm text-text-secondary">{alert.summary}</p>
            <p className="mt-0.5 text-xs text-text-muted">
              Alert #{alert.id.slice(0, 8).toUpperCase()} · raised {formatRelative(alert.created_at)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* ── Main column ── */}
        <div className="space-y-5 lg:col-span-2">
          {/* Triggering transaction */}
          <MotionCard index={0} interactive={false} className="p-5">
            <SectionTitle>Triggering transaction</SectionTitle>
            {transaction ? (
              <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                <Field label="Amount" value={`RWF ${formatRWF(transaction.amount, { hideSign: true })}`} strong />
                <Field label="Fee" value={`RWF ${formatRWF(transaction.fee, { hideSign: true })}`} />
                <Field label="Total" value={`RWF ${formatRWF(transaction.total, { hideSign: true })}`} strong />
                <Field label="Recipient" value={transaction.recipient_name} />
                <Field label="Recipient phone" value={transaction.recipient_phone} />
                <Field label="Source" value={transaction.source} />
                <Field label="Type" value={transaction.kind} />
                <Field label="Status" value={transaction.status} />
                <Field label="Reference" value={transaction.reference} />
                <Field label="When" value={formatRelative(transaction.created_at)} />
              </div>
            ) : (
              <p className="mt-3 text-sm text-text-muted">
                No transaction is linked to this alert.
              </p>
            )}
          </MotionCard>

          {/* Risk score + feature attributions */}
          <MotionCard index={1} interactive={false} className="p-5">
            <SectionTitle>SafePay AI risk score &amp; attributions</SectionTitle>
            <div className="mt-3 flex flex-wrap items-center gap-6">
              <Gauge label="Risk score" value={score} suffix="/100" tone={alert.level} />
              <Gauge label="Confidence" value={confidencePct} suffix="%" tone={alert.level} />
            </div>

            <div className="mt-5 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Feature attributions
              </p>
              {alert.signals.length === 0 ? (
                <p className="text-sm text-text-muted">No individual signals recorded.</p>
              ) : (
                alert.signals.map((s) => (
                  <div key={s.code} className="flex items-center gap-3">
                    <div className="w-44 shrink-0 text-sm text-text">{s.label}</div>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg-elevated">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(6, (Math.abs(s.weight) / maxWeight) * 100)}%` }}
                      />
                    </div>
                    <div className="w-12 shrink-0 text-right text-xs tabular-nums text-text-secondary">
                      {s.weight.toFixed(2)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </MotionCard>

          {/* Recent transaction history */}
          <MotionCard index={2} interactive={false} className="p-5">
            <SectionTitle>Subscriber’s recent transactions</SectionTitle>
            {recent_transactions.length === 0 ? (
              <p className="mt-3 text-sm text-text-muted">No transactions on record.</p>
            ) : (
              <div className="mt-3 divide-y divide-border">
                {recent_transactions.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm text-text">{t.recipient_name}</div>
                      <div className="text-xs text-text-muted">
                        {t.source} · {formatRelative(t.created_at)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {t.risk_level && <RiskBadge level={t.risk_level} />}
                      <span className="text-sm tabular-nums text-text">
                        RWF {formatRWF(t.amount, { hideSign: true })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </MotionCard>

          {/* Prior alerts */}
          <MotionCard index={3} interactive={false} className="p-5">
            <SectionTitle>Prior alerts on this subscriber</SectionTitle>
            {prior_alerts.length === 0 ? (
              <p className="mt-3 text-sm text-text-muted">
                No earlier alerts — this is the first one for this subscriber.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-border">
                {prior_alerts.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => router.push(`/alerts/${a.id}`)}
                    className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:opacity-80"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <RiskBadge level={a.level} />
                      <span className="truncate text-sm text-text">{a.summary}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={a.status} />
                      <span className="text-xs text-text-muted">{formatRelative(a.created_at)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </MotionCard>

          {/* Communication threads */}
          <MotionCard index={4} interactive={false} className="p-5">
            <SectionTitle>Customer-service communication</SectionTitle>
            <EmptyState
              title="No linked conversations"
              description="Messages between this subscriber and customer support will appear here once the support inbox is connected."
            />
          </MotionCard>
        </div>

        {/* ── Sidebar ── */}
        <div className="space-y-5">
          {/* Subscriber */}
          <MotionCard index={0} interactive={false} className="p-5">
            <SectionTitle>Subscriber</SectionTitle>
            <div className="mt-3">
              <div className="text-base font-semibold text-text">{subscriber.full_name}</div>
              <div className="text-sm text-text-secondary">{subscriber.email}</div>
              {subscriber.phone && <div className="text-sm text-text-muted">{subscriber.phone}</div>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone={subscriber.is_active ? "success" : "danger"}>
                  {subscriber.is_active ? "Active" : "Frozen"}
                </Badge>
                <Badge tone={subscriber.is_verified ? "success" : "warning"}>
                  {subscriber.is_verified ? "KYC verified" : "KYC pending"}
                </Badge>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-4">
              <Stat label="Txns" value={subscriber.total_transactions} />
              <Stat label="Alerts" value={subscriber.total_alerts} />
              <Stat
                label="Fraud reports"
                value={subscriber.prior_fraud_reports}
                tone={subscriber.prior_fraud_reports > 0 ? "danger" : undefined}
              />
            </div>
            <p className="mt-3 text-xs text-text-muted">
              Member since {new Date(subscriber.created_at).toLocaleDateString()}
            </p>
          </MotionCard>

          {/* Decision controls */}
          <MotionCard index={1} interactive={false} className="p-5">
            <SectionTitle>Decision</SectionTitle>
            {resolved && (
              <div className="mt-2 rounded-lg border border-border bg-bg-elevated px-3 py-2 text-xs text-text-secondary">
                This alert is already resolved as <b className="text-text">{alert.status}</b>. You can
                still escalate or override.
              </div>
            )}

            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add a note for the audit trail (optional)…"
              rows={3}
              className="mt-3 w-full resize-none rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
            />

            <div className="mt-3 space-y-2">
              <DecisionBtn
                tone="danger"
                label="Confirm fraud"
                busy={busy === "confirm_fraud"}
                disabled={!!busy}
                onClick={() => decide("confirm_fraud")}
              />
              <DecisionBtn
                tone="success"
                label="Release hold"
                busy={busy === "release"}
                disabled={!!busy}
                onClick={() => decide("release")}
              />
              <DecisionBtn
                tone="warning"
                label="Escalate to senior officer"
                busy={busy === "escalate"}
                disabled={!!busy}
                onClick={() => decide("escalate")}
              />
            </div>

            {result && (
              <div
                className={`mt-3 rounded-lg px-3 py-2 text-sm ${
                  result.ok
                    ? "bg-success-soft text-success"
                    : "bg-danger-soft text-danger"
                }`}
              >
                {result.text}
              </div>
            )}
          </MotionCard>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-semibold text-text">{children}</h2>;
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
      <div className={`truncate text-sm ${strong ? "font-semibold text-text" : "text-text-secondary"}`}>
        {value}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "danger" }) {
  return (
    <div className="text-center">
      <div className={`text-lg font-bold tabular-nums ${tone === "danger" ? "text-danger" : "text-text"}`}>
        {value}
      </div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
    </div>
  );
}

function Gauge({
  label,
  value,
  suffix,
  tone,
}: {
  label: string;
  value: number;
  suffix: string;
  tone: string;
}) {
  const color =
    tone === "high" || tone === "blocked" ? "text-danger" : tone === "medium" ? "text-warning" : "text-success";
  return (
    <div>
      <div className={`text-3xl font-bold tabular-nums ${color}`}>
        {value}
        <span className="text-base text-text-muted">{suffix}</span>
      </div>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">{label}</div>
    </div>
  );
}

function DecisionBtn({
  tone,
  label,
  busy,
  disabled,
  onClick,
}: {
  tone: "danger" | "success" | "warning";
  label: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const cls =
    tone === "danger"
      ? "bg-danger-soft text-danger border-danger/30 hover:bg-danger/15"
      : tone === "success"
        ? "bg-success-soft text-success border-success/30 hover:bg-success/15"
        : "bg-warning-soft text-warning border-warning/30 hover:bg-warning/15";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center justify-center rounded-lg border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${cls}`}
    >
      {busy ? "Working…" : label}
    </button>
  );
}
