"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { cases, formatDateTime, formatRelative, type CaseDTO } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Badge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  PRIORITIES,
  PRIORITY_TONE,
  STATUS_DOT,
  STATUS_LABEL,
  STATUS_TONE,
  TRANSITIONS,
  TRANSITION_LABEL,
} from "@/lib/case-ui";

export default function CaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const canEdit = user?.role === "analyst" || user?.role === "admin";

  const [c, setC] = useState<CaseDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    cases
      .get(id)
      .then((r) => {
        if (cancelled) return;
        setC(r);
        setSummaryDraft(r.summary ?? "");
      })
      .catch(() => !cancelled && setNotFound(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const patch = async (body: Parameters<typeof cases.update>[1]) => {
    setBusy(true);
    setErr(null);
    try {
      const updated = await cases.update(id, body);
      setC(updated);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-40 rounded" />
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  if (notFound || !c) {
    return (
      <div>
        <BackLink />
        <MotionCard index={0} interactive={false} className="mt-4 p-8">
          <EmptyState title="Case not found" description="It may have been removed, or the link is wrong." />
        </MotionCard>
      </div>
    );
  }

  const summaryDirty = (summaryDraft.trim() || null) !== (c.summary ?? null);

  return (
    <div>
      <BackLink />

      {/* Header */}
      <div className="mt-4 mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="block h-2.5 w-2.5 rounded-full" style={{ background: STATUS_DOT[c.status] }} />
            <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
            <Badge tone={PRIORITY_TONE[c.priority]}>{c.priority}</Badge>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-text">{c.title}</h1>
          <p className="text-sm text-text-muted">Case #{c.id.slice(0, 8).toUpperCase()}</p>
        </div>
      </div>

      {err && (
        <div className="mb-4 rounded-lg border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger">{err}</div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-5 lg:col-span-2">
          {/* Subject */}
          <MotionCard index={0} interactive={false} className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-text">Subject</h2>
            <div className="flex items-center gap-3 rounded-lg border border-border bg-bg-elevated/40 p-3">
              <div className="grid h-10 w-10 place-items-center rounded-full border border-secondary/40 bg-secondary/30 text-base font-bold text-secondary">
                {(c.subject_user_name ?? "?").slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-medium text-text truncate">{c.subject_user_name ?? "Unknown subject"}</div>
                <div className="text-xs text-text-muted truncate">{c.subject_user_email ?? "—"}</div>
              </div>
              <Link
                href={`/users/${c.subject_user_id}`}
                className="ml-auto whitespace-nowrap rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-text-secondary hover:border-primary hover:text-text"
              >
                Open profile →
              </Link>
            </div>
          </MotionCard>

          {/* Summary */}
          <MotionCard index={1} interactive={false} className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-text">Summary</h2>
            {canEdit ? (
              <>
                <textarea
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  rows={5}
                  placeholder="Investigation notes…"
                  className="w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary"
                />
                {summaryDirty && (
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => patch({ summary: summaryDraft.trim() })}
                      disabled={busy}
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-[#0B1220] transition hover:brightness-110 disabled:opacity-50"
                    >
                      Save notes
                    </button>
                    <button
                      onClick={() => setSummaryDraft(c.summary ?? "")}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-secondary hover:text-text"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-text-secondary whitespace-pre-wrap">{c.summary || "No summary recorded."}</p>
            )}
          </MotionCard>

          {/* Linked records */}
          {(c.related_alert_id || c.related_transaction_id) && (
            <MotionCard index={2} interactive={false} className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-text">Linked records</h2>
              <div className="space-y-1.5 text-sm">
                {c.related_alert_id && (
                  <Link href={`/alerts/${c.related_alert_id}`} className="block text-primary hover:underline">
                    Alert #{c.related_alert_id.slice(0, 8).toUpperCase()} →
                  </Link>
                )}
                {c.related_transaction_id && (
                  <div className="font-mono text-xs text-text-secondary">
                    Txn #{c.related_transaction_id.slice(0, 8).toUpperCase()}
                  </div>
                )}
              </div>
            </MotionCard>
          )}
        </div>

        {/* Sticky action sidebar */}
        <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
          <MotionCard index={0} interactive={false} className="p-5">
            <h2 className="text-sm font-semibold text-text">Workflow</h2>
            {canEdit ? (
              <div className="mt-3 flex flex-col gap-2">
                {TRANSITIONS[c.status].map((next) => (
                  <button
                    key={next}
                    onClick={() => patch({ status: next })}
                    disabled={busy}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition disabled:opacity-50 ${
                      next === "closed"
                        ? "bg-success text-[#0B1220] hover:brightness-110"
                        : next === "escalated"
                          ? "bg-danger text-white hover:brightness-110"
                          : "border border-border text-text-secondary hover:border-primary hover:text-text"
                    }`}
                  >
                    {TRANSITION_LABEL[next]}
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-text-muted">You have read-only access to cases.</p>
            )}

            <div className="mt-5 border-t border-border pt-4">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Priority</h3>
              {canEdit ? (
                <div className="mt-2 flex flex-wrap items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
                  {PRIORITIES.map((p) => (
                    <button
                      key={p}
                      onClick={() => p !== c.priority && patch({ priority: p })}
                      disabled={busy}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition disabled:opacity-50 ${
                        c.priority === p ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-2">
                  <Badge tone={PRIORITY_TONE[c.priority]}>{c.priority}</Badge>
                </div>
              )}
            </div>
          </MotionCard>

          <MotionCard index={1} interactive={false} className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-text">Details</h2>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Meta label="Opened by" value={c.opened_by_email ?? "—"} />
              <Meta label="Assignee" value={c.assigned_to_email ?? "unassigned"} />
              <Meta label="Opened" value={formatRelative(c.created_at)} title={formatDateTime(c.created_at)} />
              <Meta label="Last updated" value={formatRelative(c.updated_at)} title={formatDateTime(c.updated_at)} />
              {c.closed_at && <Meta label="Closed" value={formatRelative(c.closed_at)} title={formatDateTime(c.closed_at)} />}
            </div>
          </MotionCard>
        </div>
      </div>
    </div>
  );

  function BackLink() {
    return (
      <button
        onClick={() => router.push("/cases")}
        className="text-sm font-semibold text-text-secondary transition hover:text-text"
      >
        ← Back to cases
      </button>
    );
  }
}

function Meta({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</div>
      <div className="mt-0.5 text-text truncate" title={title}>
        {value}
      </div>
    </div>
  );
}
