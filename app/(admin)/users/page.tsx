"use client";

import { useEffect, useState } from "react";

import { admin, formatRelative, type AdminUser, type UserRole, API_BASE_URL } from "@/lib/api";
import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";

const ROLE_FILTERS = ["", "user", "analyst", "admin", "compliance"] as const;
const STATUS_FILTERS = ["", "pending_review", "approved", "rejected"] as const;

function idTypeLabel(t?: string | null): string {
  if (!t) return "—";
  const v = t.toLowerCase();
  if (v === "national_id" || v === "national id") return "National ID";
  if (v === "passport") return "Passport";
  return t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function IdDocThumb({ label, url }: { label: string; url?: string | null }) {
  return (
    <div className="flex flex-col">
      <span className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      {url ? (
        <a
          href={`${API_BASE_URL}${url}`}
          target="_blank"
          rel="noreferrer"
          className="group relative block overflow-hidden rounded-lg border border-border bg-black/30 hover:border-primary transition"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${API_BASE_URL}${url}`} alt={`ID ${label}`} className="h-32 w-full object-contain" />
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="rounded bg-bg-elevated px-2 py-1 text-[10px] font-semibold text-white shadow">
              Open
            </span>
          </div>
        </a>
      ) : (
        <div className="grid h-32 place-items-center rounded-lg border border-dashed border-border bg-surface/10 text-[11px] text-text-muted">
          Not uploaded
        </div>
      )}
    </div>
  );
}

function UsersEmptyIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export default function UsersPage() {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [role, setRole] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [items, setItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  // Detail panel / modal state
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      setLoading(true);
      setDebouncedQ(q);
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    admin
      .users({
        q: debouncedQ,
        role: (role as UserRole) || undefined,
        registration_status: statusFilter || undefined,
        limit: 100,
      })
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
        setTotal(r.total);
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQ, role, statusFilter, reloadKey]);

  const handleApprove = async (userId: string) => {
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await admin.approveUser(userId);
      setSelectedUser(updated);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to approve user");
    } finally {
      setActionBusy(false);
    }
  };

  const handleReject = async (userId: string) => {
    if (!rejectionReason.trim()) {
      setActionError("Please provide a rejection reason.");
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await admin.rejectUser(userId, rejectionReason);
      setSelectedUser(updated);
      setRejectOpen(false);
      setRejectionReason("");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to reject user");
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleActive = async (userId: string, makeActive: boolean) => {
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await admin.setUserActive(userId, makeActive);
      setSelectedUser(updated);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : `Failed to ${makeActive ? "reactivate" : "suspend"} user`,
      );
    } finally {
      setActionBusy(false);
    }
  };

  const columns: DataTableColumn<AdminUser>[] = [
    {
      key: "user",
      header: "User",
      render: (u) => (
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-secondary/30 text-secondary text-sm font-bold border border-secondary/40">
            {u.full_name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <div className="font-medium text-text">{u.full_name}</div>
            <div className="text-xs text-text-muted">{u.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      render: (u) => (
        <span className="text-text-secondary font-mono text-xs">
          {u.phone ?? "—"}
        </span>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => (
        <Badge
          tone={
            u.role === "admin"
              ? "ai"
              : u.role === "analyst"
                ? "primary"
                : u.role === "compliance"
                  ? "success"
                  : "muted"
          }
        >
          {u.role}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => {
        const reg = u.registration_status || "approved";
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              tone={
                reg === "approved" ? "success" : reg === "pending_review" ? "warning" : "danger"
              }
            >
              {reg === "pending_review" ? "pending" : reg}
            </Badge>
            {!u.is_active && <Badge tone="danger">suspended</Badge>}
            {u.is_verified && u.is_active && reg === "approved" && (
              <span title="KYC verified" className="text-success">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "joined",
      header: "Joined",
      render: (u) => (
        <span className="text-xs text-text-muted">{formatRelative(u.created_at)}</span>
      ),
    },
    {
      key: "chevron",
      header: "",
      align: "right",
      render: () => (
        <span className="text-text-muted">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </span>
      ),
    },
  ];

  return (
    <div className="relative min-h-screen">
      <PageHeader title="Users" subtitle={`${total} registered accounts.`} />

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 px-5 py-4 border-b border-border bg-bg-elevated/20">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, phone…"
            className="h-10 min-w-[260px] flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
          />
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Role
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
                {ROLE_FILTERS.map((o) => {
                  const active = role === o;
                  const display = o === "" ? "all" : o;
                  return (
                    <button
                      key={o || "all"}
                      onClick={() => setRole(o)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition ${
                        active
                          ? "bg-primary text-[#0B1220]"
                          : "text-text-secondary hover:text-text"
                      }`}
                    >
                      {display}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Review Status
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
                {STATUS_FILTERS.map((s) => {
                  const active = statusFilter === s;
                  const display = s === "" ? "all" : s.replace("_", " ");
                  return (
                    <button
                      key={s || "all"}
                      onClick={() => setStatusFilter(s)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition ${
                        active
                          ? "bg-primary text-[#0B1220]"
                          : "text-text-secondary hover:text-text"
                      }`}
                    >
                      {display}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(u) => u.id}
          onRowClick={(u) => setSelectedUser(u)}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<UsersEmptyIcon />}
              title="No users match"
              description="Try clearing the search or switching filters."
            />
          }
        />
      </MotionCard>

      {/* Review Details Drawer / Side Panel */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm transition-opacity">
          <div
            className="fixed inset-0 cursor-pointer"
            onClick={() => {
              setSelectedUser(null);
              setRejectOpen(false);
            }}
          />
          <div className="relative w-full max-w-lg h-full bg-bg-elevated border-l border-border p-6 shadow-2xl overflow-y-auto flex flex-col justify-between z-10 transition-transform duration-300">
            <div>
              {/* Drawer Header */}
              <div className="flex items-center justify-between pb-4 border-b border-border mb-6">
                <h3 className="text-lg font-bold text-text">Account Review</h3>
                <button
                  onClick={() => {
                    setSelectedUser(null);
                    setRejectOpen(false);
                  }}
                  className="text-text-muted hover:text-text p-1.5 rounded-lg hover:bg-surface transition"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              {/* User Overview */}
              <div className="flex items-center gap-4 mb-6">
                <div className="grid h-14 w-14 place-items-center rounded-full bg-secondary/20 text-secondary text-xl font-bold border border-secondary/30">
                  {selectedUser.full_name.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-base font-bold text-text">{selectedUser.full_name}</h4>
                  <p className="text-sm text-text-muted">{selectedUser.email}</p>
                  <span className="text-xs text-text-muted font-mono mt-1 block">
                    ID: {selectedUser.id}
                  </span>
                </div>
              </div>

              {/* Detail fields */}
              <div className="space-y-4 mb-6">
                <div className="grid grid-cols-2 gap-4 rounded-lg bg-surface/50 p-4 border border-border/40">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                      Phone Number
                    </span>
                    <span className="text-sm font-mono text-text">
                      {selectedUser.phone ?? "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                      Role
                    </span>
                    <span className="text-sm text-text capitalize">
                      {selectedUser.role}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 rounded-lg bg-surface/50 p-4 border border-border/40">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                      Review Status
                    </span>
                    <span className="mt-1 block">
                      <Badge
                        tone={
                          (selectedUser.registration_status || "approved") === "approved"
                            ? "success"
                            : (selectedUser.registration_status || "approved") === "pending_review"
                              ? "warning"
                              : "danger"
                        }
                      >
                        {selectedUser.registration_status || "approved"}
                      </Badge>
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                      Registered At
                    </span>
                    <span className="text-sm text-text">
                      {formatRelative(selectedUser.created_at)}
                    </span>
                  </div>
                </div>

                {selectedUser.rejection_reason && (
                  <div className="rounded-lg bg-danger/10 p-4 border border-danger/30 text-danger">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-danger-muted block mb-1">
                      Previous Rejection Reason
                    </span>
                    <p className="text-xs">{selectedUser.rejection_reason}</p>
                  </div>
                )}

                {/* KYC uploads info */}
                <div className="border border-border/60 rounded-lg p-4 bg-surface/30">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h5 className="text-xs font-bold uppercase tracking-wider text-text">
                      KYC Verification Details
                    </h5>
                    {selectedUser.id_verified_at ? (
                      <Badge tone="success">Verified</Badge>
                    ) : selectedUser.id_document_url || selectedUser.national_id ? (
                      <Badge tone="warning">Submitted</Badge>
                    ) : (
                      <Badge tone="muted">Not submitted</Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                        ID Type
                      </span>
                      <span className="text-sm text-text">
                        {idTypeLabel(selectedUser.id_type)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                        ID Number
                      </span>
                      <span className="text-sm font-mono text-text break-all">
                        {selectedUser.national_id ?? "—"}
                      </span>
                    </div>
                  </div>

                  {selectedUser.id_document_url || selectedUser.id_document_back_url ? (
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-2">
                        Uploaded ID Document
                      </span>
                      <div className="grid grid-cols-2 gap-3">
                        <IdDocThumb label="Front" url={selectedUser.id_document_url} />
                        <IdDocThumb label="Back" url={selectedUser.id_document_back_url} />
                      </div>
                    </div>
                  ) : (
                    <div className="border border-dashed border-border p-6 rounded-lg text-center text-xs text-text-muted bg-surface/10">
                      No document image uploaded yet
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div>
              {actionError && (
                <div className="text-xs text-danger bg-danger/10 border border-danger/20 p-3 rounded-lg mb-4">
                  {actionError}
                </div>
              )}

              {/* Standard approval flow action panel */}
              {selectedUser.role === "user" && selectedUser.registration_status === "pending_review" ? (
                <div className="space-y-3 pt-4 border-t border-border">
                  {!rejectOpen ? (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => setRejectOpen(true)}
                        disabled={actionBusy}
                        className="h-11 rounded-lg border border-danger text-danger font-semibold hover:bg-danger/10 disabled:opacity-50 transition"
                      >
                        Reject Registration
                      </button>
                      <button
                        onClick={() => handleApprove(selectedUser.id)}
                        disabled={actionBusy}
                        className="h-11 rounded-lg bg-success text-[#0B1220] font-semibold hover:brightness-110 disabled:opacity-50 transition"
                      >
                        {actionBusy ? "Processing..." : "Approve & Verify"}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 p-3 border border-border/80 rounded-lg bg-surface/40">
                      <label className="text-xs font-bold text-text-muted block mb-1">
                        Reason for Rejection
                      </label>
                      <textarea
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="e.g. ID card photo blurry / name mismatch / expired document"
                        rows={3}
                        className="w-full rounded-lg border border-border bg-bg-elevated p-2 text-xs text-text outline-none focus:border-danger transition"
                      />
                      <div className="flex gap-2 justify-end">
                        <button
                          onClick={() => {
                            setRejectOpen(false);
                            setRejectionReason("");
                            setActionError(null);
                          }}
                          disabled={actionBusy}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-text-muted hover:text-text hover:bg-surface"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleReject(selectedUser.id)}
                          disabled={actionBusy}
                          className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-danger text-white hover:brightness-115 disabled:opacity-50"
                        >
                          {actionBusy ? "Submitting..." : "Confirm Rejection"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 pt-4 border-t border-border">
                  {selectedUser.role === "user" &&
                    (selectedUser.is_active ? (
                      <button
                        onClick={() => handleToggleActive(selectedUser.id, false)}
                        disabled={actionBusy}
                        className="h-11 w-full rounded-lg border border-danger/60 text-danger font-semibold hover:bg-danger/10 disabled:opacity-50 transition"
                      >
                        {actionBusy ? "Working…" : "Suspend account"}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleToggleActive(selectedUser.id, true)}
                        disabled={actionBusy}
                        className="h-11 w-full rounded-lg bg-success text-[#0B1220] font-semibold hover:brightness-110 disabled:opacity-50 transition"
                      >
                        {actionBusy ? "Working…" : "Reactivate account"}
                      </button>
                    ))}
                  <button
                    onClick={() => {
                      setSelectedUser(null);
                      setRejectOpen(false);
                    }}
                    className="h-10 w-full rounded-lg border border-border text-text font-semibold hover:bg-surface transition"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
