"use client";

import { useCallback, useEffect, useState } from "react";

import { admin, API_BASE_URL, type AdminUser } from "@/lib/api";

/** Resolve a stored upload path (e.g. /uploads/ids/x.jpg) to a full URL. */
function fileUrl(path?: string | null): string | null {
  if (!path) return null;
  return path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
}
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export default function ApprovalsPage() {
  const [items, setItems] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await admin.users({ registration_status: "pending_review", limit: 200 });
      setItems(r.items);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load pending registrations.");
      setItems([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function approve(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await admin.approveUser(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not approve.");
    } finally {
      setBusyId(null);
    }
  }

  async function reject(id: string) {
    if (reason.trim().length < 1) return;
    setBusyId(id);
    setError(null);
    try {
      await admin.rejectUser(id, reason.trim());
      setRejecting(null);
      setReason("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reject.");
    } finally {
      setBusyId(null);
    }
  }

  const count = items?.length ?? 0;

  return (
    <div>
      <PageHeader
        title="Approvals"
        subtitle={
          items === null
            ? "Loading…"
            : `${count} pending registration${count === 1 ? "" : "s"} awaiting review.`
        }
      />

      {error && (
        <div className="mb-5 rounded-lg border border-danger/40 bg-danger-soft px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      {items === null ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No pending registrations"
          description="New sign-ups awaiting review will appear here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((u, i) => {
            const idFront = fileUrl(u.id_document_url);
            const idBack = fileUrl(u.id_document_back_url);
            const idTypeLabel =
              u.id_type === "national_id"
                ? "National ID"
                : u.id_type === "passport"
                  ? "Passport"
                  : u.id_type ?? null;
            const busy = busyId === u.id;
            return (
              <MotionCard key={u.id} index={i} interactive={false} className="p-4">
                <div className="flex flex-wrap items-start gap-4">
                  <div className="grid h-11 w-11 place-items-center rounded-full bg-secondary/30 text-secondary text-base font-bold border border-secondary/40">
                    {(u.full_name || "?").slice(0, 1).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-text">{u.full_name}</div>
                    <div className="text-sm text-text-secondary truncate">
                      {u.phone ?? "—"}
                      {u.email ? ` · ${u.email}` : ""}
                    </div>
                    {(idTypeLabel || u.national_id) && (
                      <div className="text-sm text-text mt-1">
                        {idTypeLabel ?? "ID"}
                        {u.national_id ? (
                          <span className="font-mono text-text-secondary"> · {u.national_id}</span>
                        ) : null}
                      </div>
                    )}
                    <div className="text-xs text-text-muted mt-1">
                      Registered {new Date(u.created_at).toLocaleString("en-GB")}
                    </div>
                    {idFront || idBack ? (
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        {idFront && (
                          <a
                            href={idFront}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                          >
                            View ID front →
                          </a>
                        )}
                        {idBack && (
                          <a
                            href={idBack}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                          >
                            View ID back →
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="mt-2 text-xs text-text-muted">No ID document uploaded</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => approve(u.id)}
                      disabled={busy}
                      className="rounded-lg bg-success px-4 py-2 text-sm font-semibold text-[#0B1220] transition hover:opacity-90 disabled:opacity-50"
                    >
                      {busy ? "…" : "Approve"}
                    </button>
                    <button
                      onClick={() => {
                        setRejecting(rejecting === u.id ? null : u.id);
                        setReason("");
                      }}
                      disabled={busy}
                      className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-2 text-sm font-semibold text-danger transition hover:bg-danger/10 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>

                {rejecting === u.id && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Reason for rejection (shown to the user)"
                      className="flex-1 min-w-[220px] h-10 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text"
                    />
                    <button
                      onClick={() => reject(u.id)}
                      disabled={busy || reason.trim().length < 1}
                      className="rounded-lg bg-danger px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                    >
                      Confirm reject
                    </button>
                    <button
                      onClick={() => {
                        setRejecting(null);
                        setReason("");
                      }}
                      className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-text-secondary hover:text-text"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </MotionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
