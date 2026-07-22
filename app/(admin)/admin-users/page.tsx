"use client";

import { useEffect, useMemo, useState } from "react";

import {
  admin,
  formatRelative,
  type AdminUser,
  type UserRole,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { motion, AnimatePresence } from "motion/react";

// Staff roles only — this page is NOT for end-user (mobile) accounts.
const STAFF_ROLES: UserRole[] = ["analyst", "admin", "compliance"];
const ROLE_FILTERS = ["", ...STAFF_ROLES] as const;

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function genTempPassword(): string {
  // Memorable temp: 4 alpha + 4 digit, mixed case. The admin will share this
  // out-of-band with the new staffer who should change it on first login.
  const alpha = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  let out = "";
  for (let i = 0; i < 4; i++) out += alpha[Math.floor(Math.random() * alpha.length)];
  for (let i = 0; i < 4; i++) out += digits[Math.floor(Math.random() * digits.length)];
  return out;
}

function UserCogIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="4" />
      <path d="M3 21v-1a6 6 0 0 1 6-6h0a6 6 0 0 1 6 6v1" />
      <circle cx="18" cy="15" r="2.5" />
    </svg>
  );
}

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const canInvite = me?.role === "admin";
  // Admins have full access to manage staff roles (analyst, compliance, other admins).
  const isSuper = me?.role === "admin";

  const [staffRoles, setStaffRoles] = useState<string[]>(["analyst", "admin", "compliance"]);

  // Roles the current actor is allowed to *assign*.
  const ASSIGNABLE_ROLES = isSuper
    ? staffRoles
    : staffRoles.filter((r) => r !== "admin");

  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [role, setRole] = useState<string>("");
  const [items, setItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // ── Invite modal state ──
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [iEmail, setIEmail] = useState("");
  const [iName, setIName] = useState("");
  const [iPhone, setIPhone] = useState("");
  const [iNationalId, setINationalId] = useState("");
  const [iRole, setIRole] = useState<string>("analyst");
  const [iPassword, setIPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [iBusy, setIBusy] = useState(false);
  const [iError, setIError] = useState<string | null>(null);
  const [iJustCreated, setIJustCreated] = useState<AdminUser | null>(null);

  // Sorting & Filtering States
  const [sortBy, setSortBy] = useState<string>("newest");
  const [mfaFilter, setMfaFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  // Load roles dynamically
  useEffect(() => {
    admin
      .listRoles()
      .then((roles) => {
        const names = roles.map((r) => r.name).filter((n) => n !== "user");
        if (names.length > 0) setStaffRoles(names);
      })
      .catch((err) => {
        console.error("Failed to load roles", err);
      });
  }, []);

  // Fetch users matching filter, then keep only staff roles unless the
  // user explicitly picks a different filter.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    admin
      .users({
        q: debouncedQ,
        role: role || undefined,
        limit: 200,
      })
      .then((r) => {
        if (cancelled) return;
        const filtered = role
          ? r.items
          : r.items.filter((u) => staffRoles.includes(u.role));
        setItems(filtered);
        setTotal(filtered.length);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQ, role, reloadKey, staffRoles]);

  const processedItems = useMemo(() => {
    let result = [...items];

    if (mfaFilter === "enabled") {
      result = result.filter((u) => u.mfa_enrolled);
    } else if (mfaFilter === "disabled") {
      result = result.filter((u) => !u.mfa_enrolled);
    }

    if (statusFilter === "active") {
      result = result.filter((u) => u.is_active);
    } else if (statusFilter === "disabled") {
      result = result.filter((u) => !u.is_active);
    }

    result.sort((a, b) => {
      if (sortBy === "newest") {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortBy === "oldest") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortBy === "name_asc") {
        return (a.full_name || "").localeCompare(b.full_name || "");
      }
      if (sortBy === "name_desc") {
        return (b.full_name || "").localeCompare(a.full_name || "");
      }
      if (sortBy === "mfa_first") {
        return (b.mfa_enrolled ? 1 : 0) - (a.mfa_enrolled ? 1 : 0);
      }
      if (sortBy === "mfa_last") {
        return (a.mfa_enrolled ? 1 : 0) - (b.mfa_enrolled ? 1 : 0);
      }
      if (sortBy === "status_active") {
        return (b.is_active ? 1 : 0) - (a.is_active ? 1 : 0);
      }
      if (sortBy === "status_disabled") {
        return (a.is_active ? 1 : 0) - (b.is_active ? 1 : 0);
      }
      return 0;
    });

    return result;
  }, [items, sortBy, mfaFilter, statusFilter]);

  const tally = useMemo(() => {
    const t: Record<UserRole, number> = { user: 0, analyst: 0, admin: 0, compliance: 0 };
    for (const u of items) t[u.role] = (t[u.role] ?? 0) + 1;
    return t;
  }, [items]);

  const changeRole = async (u: AdminUser, newRole: UserRole) => {
    setBusyId(u.id);
    setError(null);
    try {
      await admin.changeUserRole(u.id, newRole);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to change role");
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (u: AdminUser) => {
    setBusyId(u.id);
    setError(null);
    try {
      await admin.setUserActive(u.id, !u.is_active);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle active state");
    } finally {
      setBusyId(null);
    }
  };

  const openInvite = () => {
    setIEmail("");
    setIName("");
    setIPhone("");
    setINationalId("");
    // Default to analyst — admin is intentionally not the default even for
    // the super admin, to make admin creation a deliberate choice.
    setIRole("analyst");
    setIPassword("");
    setShowPassword(false);
    setIError(null);
    setIJustCreated(null);
    setInviteOpen(true);
  };

  const submitInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setIError(null);
    if (iName.trim().length < 2) {
      setIError("Full name is required.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(iEmail)) {
      setIError("Enter a valid email.");
      return;
    }
    if (!/^\d{16}$/.test(iNationalId.trim())) {
      setIError("National ID must be exactly 16 digits.");
      return;
    }
    if (iPhone.trim() && iPhone.trim().replace("+", "").length < 8) {
      setIError("Phone number must be at least 8 digits.");
      return;
    }
    if (iPassword.length < 6) {
      setIError("Temporary password must be at least 6 characters.");
      return;
    }
    setIBusy(true);
    try {
      const created = await admin.createUser({
        email: iEmail.trim(),
        full_name: iName.trim(),
        phone: iPhone.trim() || undefined,
        national_id: iNationalId.trim(),
        password: iPassword,
        role: iRole as UserRole,
      });
      setIJustCreated(created);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setIError(err instanceof Error ? err.message : "Failed to create user");
    } finally {
      setIBusy(false);
    }
  };

  const handleNativeShare = async () => {
    const text = `Safepay Console Credentials\n\nFull Names: ${iJustCreated?.full_name}\nEmail: ${iJustCreated?.email}\nPassword: ${iPassword}\nID Number: ${iJustCreated?.national_id || iNationalId}\nLogin Link: http://localhost:3000/login`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Staff Member Credentials",
          text: text,
        });
      } catch (err) {
        console.log("Native share failed", err);
      }
    } else {
      navigator.clipboard?.writeText(text);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  };

  const columns: DataTableColumn<AdminUser>[] = [
    {
      key: "user",
      header: "User",
      render: (u) => (
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-secondary/30 text-secondary text-sm font-bold border border-secondary/40">
            {(u.full_name || "?").slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-medium text-text truncate">{u.full_name}</div>
            <div className="text-xs text-text-muted truncate">{u.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => {
        // Locked rows: you cannot edit your own role, and any admin row is
        // locked if the actor is not an admin.
        const locked =
          u.id === me?.id ||
          (u.role === "admin" && !isSuper) ||
          busyId === u.id;
        // Options the actor can pick FOR THIS USER.
        const options = isSuper ? staffRoles : staffRoles.filter((r) => r !== "admin");
        return (
          <div className="flex items-center gap-2">
            <select
              value={u.role}
              disabled={locked}
              onChange={(e) => changeRole(u, e.target.value as UserRole)}
              className="h-8 rounded-md border border-border bg-bg-elevated px-2 text-xs font-semibold text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition disabled:opacity-50 disabled:cursor-not-allowed"
              title={
                u.id === me?.id
                  ? "You cannot change your own role"
                  : u.role === "admin" && !isSuper
                  ? "Only an admin can change another admin's role"
                  : undefined
              }
            >
              {/* Keep the current role visible even if not in `options` so the
                  select isn't empty for locked admin rows. */}
              {Array.from(new Set([u.role, ...options])).map((r) => (
                <option key={r} value={r}>
                  {r === "user" ? "user (mobile)" : r}
                </option>
              ))}
            </select>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status / 2FA",
      render: (u) => (
        <div className="flex items-center gap-2">
          {u.is_active ? (
            <Badge tone="success">active</Badge>
          ) : (
            <Badge tone="danger">disabled</Badge>
          )}
          {u.mfa_enrolled ? (
            <Badge tone="primary">2FA enabled</Badge>
          ) : (
            <Badge tone="warning">2FA disabled</Badge>
          )}
        </div>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      render: (u) => (
        <span className="text-xs text-text-muted">{formatRelative(u.created_at)}</span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (u) => {
        // You cannot disable your own account. Disabling another admin requires
        // the admin role.
        const lockedReason =
          u.id === me?.id
          ? "You cannot disable your own account"
          : u.role === "admin" && !isSuper && u.is_active
          ? "Only an admin can disable another admin"
          : null;
        const locked = lockedReason !== null || busyId === u.id;
        return (
          <button
            onClick={() => toggleActive(u)}
            disabled={locked}
            title={lockedReason ?? undefined}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider border transition disabled:opacity-50 disabled:cursor-not-allowed ${
              u.is_active
                ? "border-danger/30 bg-danger-soft text-danger hover:bg-danger-soft/80"
                : "border-success/30 bg-success-soft text-success hover:bg-success-soft/80"
            }`}
          >
            {u.is_active ? "Disable" : "Activate"}
          </button>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Staff Management"
        subtitle={`${total} staff accounts · ${tally.admin} admins · ${tally.analyst} analysts · ${tally.compliance} compliance.`}
        action={
          canInvite && (
            <button
              onClick={openInvite}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-primary text-[#0B1220] text-sm font-semibold hover:bg-primary/90 transition"
            >
              <PlusIcon />
              Add staff
            </button>
          )
        }
      />

      <MotionCard index={0} interactive={false} className="overflow-hidden">
        <div className="flex flex-col gap-3 px-5 py-4 border-b border-border">
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, email, phone…"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="h-10 min-w-[260px] flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Role
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
                {ROLE_FILTERS.map((o) => {
                  const active = role === o;
                  const display = o === "" ? "staff" : o;
                  return (
                    <button
                      key={o || "staff"}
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
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border/40">
            {/* Account Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Status</span>
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-bg px-2.5 pr-8 text-xs text-text outline-none focus:border-primary appearance-none cursor-pointer"
                >
                  <option value="all">All States</option>
                  <option value="active">Active Only</option>
                  <option value="disabled">Disabled Only</option>
                </select>
                <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </div>
            </div>

            {/* 2FA Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted font-mono">2FA</span>
              <div className="relative">
                <select
                  value={mfaFilter}
                  onChange={(e) => setMfaFilter(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-bg px-2.5 pr-8 text-xs text-text outline-none focus:border-primary appearance-none cursor-pointer"
                >
                  <option value="all">All 2FA</option>
                  <option value="enabled">Enabled Only</option>
                  <option value="disabled">Disabled Only</option>
                </select>
                <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Sorting Dropdown */}
            <div className="flex items-center gap-1.5 sm:ml-auto">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Sort By</span>
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-bg px-2.5 pr-8 text-xs text-text outline-none focus:border-primary appearance-none cursor-pointer min-w-[130px]"
                >
                  <option value="newest">Newest Joined</option>
                  <option value="oldest">Oldest Joined</option>
                  <option value="name_asc">Name (A-Z)</option>
                  <option value="name_desc">Name (Z-A)</option>
                  <option value="mfa_first">2FA Enabled First</option>
                  <option value="mfa_last">2FA Disabled First</option>
                  <option value="status_active">Active First</option>
                  <option value="status_disabled">Disabled First</option>
                </select>
                <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="px-5 py-2 border-b border-border bg-danger-soft text-danger text-sm">
            {error}
          </div>
        )}

        <DataTable
          rows={processedItems}
          columns={columns}
          rowKey={(u) => u.id}
          loading={loading && processedItems.length === 0}
          empty={
            <EmptyState
              icon={<UserCogIcon />}
              title="No staff accounts match"
              description="Try clearing the search or adjusting your status filters."
            />
          }
        />
      </MotionCard>

      <AnimatePresence>
        {inviteOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => !iBusy && setInviteOpen(false)}
              className="fixed inset-0 bg-[#030712]/75 backdrop-blur-sm cursor-pointer"
            />

            {/* Modal Container */}
            <div className="flex min-h-screen items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ type: "spring", duration: 0.3 }}
                className="relative w-full max-w-md rounded-2xl border border-border/80 bg-surface-elevated/95 backdrop-blur-xl p-6 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] z-10"
              >
                {/* Modal close icon */}
                <button
                  onClick={() => !iBusy && setInviteOpen(false)}
                  className="absolute right-4 top-4 text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface/50 transition cursor-pointer"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>

                {iJustCreated ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success border border-success/20">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-widest text-success font-bold">
                          Staff account created
                        </div>
                        <h3 className="text-base font-bold text-text mt-0.5">{iJustCreated.full_name}</h3>
                      </div>
                    </div>

                    <div className="rounded-xl border border-border/80 bg-bg/50 p-4 space-y-3.5">
                      <div className="text-[10px] uppercase tracking-wider text-text-muted/65 font-bold">
                        Staff Member Details
                      </div>
                      <div className="space-y-2.5">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted font-medium">Full Names</span>
                          <span className="font-mono text-text bg-surface/50 border border-border/40 px-2 py-0.5 rounded select-all">{iJustCreated.full_name}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted font-medium">Work Email</span>
                          <span className="font-mono text-text bg-surface/50 border border-border/40 px-2 py-0.5 rounded select-all break-all">{iJustCreated.email}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted font-medium">Temporary Password</span>
                          <span className="font-mono text-text bg-surface/50 border border-border/40 px-2 py-0.5 rounded select-all">{iPassword}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted font-medium">ID Number</span>
                          <span className="font-mono text-text bg-surface/50 border border-border/40 px-2 py-0.5 rounded select-all">{iJustCreated.national_id || iNationalId}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted font-medium">Role</span>
                          <span className="capitalize text-text bg-primary/10 border border-primary/20 text-primary px-2 py-0.5 rounded text-[10px] font-bold">{iJustCreated.role}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-text-muted font-medium">Login Link</span>
                          <span className="font-mono text-text bg-surface/50 border border-border/40 px-2 py-0.5 rounded select-all break-all">http://localhost:3000/login</span>
                        </div>
                      </div>
                      <p className="text-[10px] leading-relaxed text-text-muted/80 border-t border-border/40 pt-2.5">
                        Please share these credentials securely. The user will be required to verify their credentials and set up TOTP on their first login.
                      </p>
                    </div>

                    {/* Share action options */}
                    <div className="space-y-2">
                      <button
                        onClick={handleNativeShare}
                        className="w-full h-10 rounded-lg bg-primary text-[#0B1220] font-bold hover:brightness-110 active:scale-98 transition flex items-center justify-center gap-2 text-xs cursor-pointer"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="18" cy="5" r="3" />
                          <circle cx="6" cy="12" r="3" />
                          <circle cx="18" cy="19" r="3" />
                          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                        </svg>
                        Share credentials
                      </button>

                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            const text = `Safepay Console Credentials\n\nFull Names: ${iJustCreated?.full_name}\nEmail: ${iJustCreated?.email}\nPassword: ${iPassword}\nID Number: ${iJustCreated?.national_id || iNationalId}\nLogin Link: http://localhost:3000/login`;
                            navigator.clipboard?.writeText(text).then(() => {
                              setCopySuccess(true);
                              setTimeout(() => setCopySuccess(false), 2000);
                            });
                          }}
                          className="flex-1 h-9 rounded-lg border border-border/80 bg-bg hover:bg-surface text-xs font-semibold text-text hover:text-primary transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                          </svg>
                          {copySuccess ? "Copied!" : "Copy"}
                        </button>

                        <a
                          href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                            `Safepay Console Credentials\n\nFull Names: ${iJustCreated?.full_name}\nEmail: ${iJustCreated?.email}\nPassword: ${iPassword}\nID Number: ${iJustCreated?.national_id || iNationalId}\nLogin Link: http://localhost:3000/login`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 h-9 rounded-lg border border-border/80 bg-bg hover:bg-surface text-xs font-semibold text-text hover:text-success transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                          </svg>
                          WhatsApp
                        </a>

                        <a
                          href={`mailto:?subject=${encodeURIComponent(
                            "Safepay Console Credentials"
                          )}&body=${encodeURIComponent(
                            `Safepay Console Credentials\n\nFull Names: ${iJustCreated?.full_name}\nEmail: ${iJustCreated?.email}\nPassword: ${iPassword}\nID Number: ${iJustCreated?.national_id || iNationalId}\nLogin Link: http://localhost:3000/login`
                          )}`}
                          className="flex-1 h-9 rounded-lg border border-border/80 bg-bg hover:bg-surface text-xs font-semibold text-text hover:text-blue-400 transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                            <polyline points="22,6 12,13 2,6" />
                          </svg>
                          Email
                        </a>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        onClick={() => setInviteOpen(false)}
                        className="w-full h-10 rounded-lg border border-border/80 bg-surface hover:bg-bg/40 text-text-muted hover:text-text transition font-bold text-xs cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={submitInvite} className="space-y-4">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary border border-primary/20">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <line x1="19" y1="8" x2="19" y2="14" />
                          <line x1="22" y1="11" x2="16" y2="11" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-text">Add staff member</h3>
                        <p className="text-[11px] text-text-muted mt-0.5">
                          Create an active console account for your organization.
                        </p>
                      </div>
                    </div>

                    <Field label="Full name">
                      <input
                        autoFocus
                        value={iName}
                        onChange={(e) => setIName(e.target.value)}
                        placeholder="e.g. Alice Mukamana"
                        className="h-10 w-full rounded-lg border border-border/80 bg-bg/50 px-3 text-sm text-text outline-none placeholder:text-text-muted/50 focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200"
                      />
                    </Field>

                    <Field label="Work email">
                      <input
                        type="email"
                        value={iEmail}
                        onChange={(e) => setIEmail(e.target.value)}
                        placeholder="name@safepay.app"
                        className="h-10 w-full rounded-lg border border-border/80 bg-bg/50 px-3 text-sm text-text outline-none placeholder:text-text-muted/50 focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200"
                      />
                    </Field>

                    <Field label="Phone (optional)">
                      <input
                        value={iPhone}
                        onChange={(e) => {
                          let val = e.target.value;
                          if (val.startsWith("+")) {
                            val = "+" + val.slice(1).replace(/\D/g, "");
                          } else {
                            val = val.replace(/\D/g, "");
                          }
                          setIPhone(val.slice(0, 16));
                        }}
                        placeholder="+250…"
                        className="h-10 w-full rounded-lg border border-border/80 bg-bg/50 px-3 text-sm text-text outline-none placeholder:text-text-muted/50 focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200"
                      />
                    </Field>

                    <Field label="National ID Number">
                      <input
                        value={iNationalId}
                        onChange={(e) => setINationalId(e.target.value.replace(/\D/g, "").slice(0, 16))}
                        placeholder="Enter 16-digit National ID"
                        className="h-10 w-full rounded-lg border border-border/80 bg-bg/50 px-3 text-sm text-text outline-none placeholder:text-text-muted/50 focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200"
                      />
                    </Field>

                    <Field label="Role">
                      <div className="relative mt-1">
                        <select
                          value={iRole}
                          onChange={(e) => setIRole(e.target.value)}
                          className="h-10 w-full rounded-lg border border-border/80 bg-bg/50 px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200 appearance-none cursor-pointer capitalize pr-10"
                        >
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option key={r} value={r} className="bg-[#0B1220] text-text capitalize">
                              {r}
                            </option>
                          ))}
                        </select>
                        <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-muted">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="6 9 12 15 18 9" />
                          </svg>
                        </div>
                      </div>
                      {!isSuper && (
                        <p className="mt-1.5 text-[10px] text-text-muted/80">
                          Only admins can create other admin accounts.
                        </p>
                      )}
                    </Field>

                    <Field label="Temporary password">
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          value={iPassword}
                          onChange={(e) => setIPassword(e.target.value)}
                          placeholder="Enter password"
                          className="h-10 w-full rounded-lg border border-border/80 bg-bg/50 pl-3 pr-10 text-sm text-text outline-none placeholder:text-text-muted/50 focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text p-1 transition cursor-pointer"
                        >
                          {showPassword ? (
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                              <circle cx="12" cy="12" r="3"/>
                            </svg>
                          ) : (
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                              <line x1="1" y1="1" x2="23" y2="23"/>
                            </svg>
                          )}
                        </button>
                      </div>
                    </Field>

                    {iError && (
                      <div className="text-xs text-danger bg-danger/10 border border-danger/20 rounded-lg px-3 py-2">
                        {iError}
                      </div>
                    )}

                    <div className="flex justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setInviteOpen(false)}
                        disabled={iBusy}
                        className="h-10 px-4 rounded-lg border border-border/80 bg-bg hover:bg-surface text-xs font-semibold text-text-secondary hover:text-text transition-all duration-200 cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={iBusy}
                        className="h-10 px-5 rounded-lg bg-primary text-[#0B1220] font-bold hover:brightness-110 active:scale-98 disabled:opacity-50 transition duration-200 cursor-pointer text-xs"
                      >
                        {iBusy ? "Creating…" : "Create account"}
                      </button>
                    </div>
                  </form>
                )}
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
