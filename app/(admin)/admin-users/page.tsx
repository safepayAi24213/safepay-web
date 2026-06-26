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
  // Only the super admin (bootstrap account) may mint other admins or
  // promote users to admin. Regular admins manage analyst + compliance.
  const isSuper = !!me?.is_super_admin;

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
  const [iEmail, setIEmail] = useState("");
  const [iName, setIName] = useState("");
  const [iPhone, setIPhone] = useState("");
  const [iRole, setIRole] = useState<string>("analyst");
  const [iPassword, setIPassword] = useState(genTempPassword());
  const [iBusy, setIBusy] = useState(false);
  const [iError, setIError] = useState<string | null>(null);
  const [iJustCreated, setIJustCreated] = useState<AdminUser | null>(null);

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
    // Default to analyst — admin is intentionally not the default even for
    // the super admin, to make admin creation a deliberate choice.
    setIRole("analyst");
    setIPassword(genTempPassword());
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
        password: iPassword,
        role: iRole,
      });
      setIJustCreated(created);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setIError(err instanceof Error ? err.message : "Failed to create user");
    } finally {
      setIBusy(false);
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
        // Locked rows: the super admin themselves, and any admin row when
        // the actor isn't the super admin.
        const locked =
          u.is_super_admin ||
          (u.role === "admin" && !isSuper) ||
          busyId === u.id;
        // Options the actor can pick FOR THIS USER. Promotion to admin only
        // available to the super admin.
        const options = isSuper ? staffRoles : staffRoles.filter((r) => r !== "admin");
        return (
          <div className="flex items-center gap-2">
            <select
              value={u.role}
              disabled={locked}
              onChange={(e) => changeRole(u, e.target.value as UserRole)}
              className="h-8 rounded-md border border-border bg-bg-elevated px-2 text-xs font-semibold text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition disabled:opacity-50 disabled:cursor-not-allowed"
              title={
                u.is_super_admin
                  ? "Super admin — role is locked"
                  : u.role === "admin" && !isSuper
                  ? "Only the super admin can change another admin's role"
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
            {u.is_super_admin && (
              <span className="text-[10px] uppercase tracking-wider text-primary font-bold">
                super
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (u) => (
        <div className="flex items-center gap-2">
          {u.is_active ? (
            <Badge tone="success">active</Badge>
          ) : (
            <Badge tone="danger">disabled</Badge>
          )}
          {u.is_verified && <Badge tone="primary">verified</Badge>}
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
        // Super admin is undisable-able. Disabling another admin requires
        // super admin. You can't disable yourself.
        const lockedReason = u.is_super_admin
          ? "Super admin cannot be disabled"
          : u.id === me?.id
          ? "You cannot disable your own account"
          : u.role === "admin" && !isSuper && u.is_active
          ? "Only the super admin can disable another admin"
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
        title="User Management"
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
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-border">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, phone…"
            className="h-10 min-w-[260px] flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
          />
          <div className="flex items-center gap-1.5">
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

        {error && (
          <div className="px-5 py-2 border-b border-border bg-danger-soft text-danger text-sm">
            {error}
          </div>
        )}

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(u) => u.id}
          loading={loading && items.length === 0}
          empty={
            <EmptyState
              icon={<UserCogIcon />}
              title="No staff accounts match"
              description="Try clearing the search or switching the role filter."
            />
          }
        />
      </MotionCard>

      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm px-4"
          onClick={() => !iBusy && setInviteOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border bg-surface-elevated p-6 shadow-2xl"
          >
            {iJustCreated ? (
              <>
                <div className="text-xs uppercase tracking-widest text-success font-bold">
                  Staff account created
                </div>
                <h3 className="mt-1 text-lg font-bold text-text">{iJustCreated.full_name}</h3>
                <p className="text-sm text-text-muted">{iJustCreated.email}</p>

                <div className="mt-5 rounded-lg border border-border bg-bg-elevated p-4">
                  <div className="text-[11px] uppercase tracking-wider text-text-muted font-semibold">
                    Share these credentials securely
                  </div>
                  <div className="mt-2 grid grid-cols-[80px_1fr] gap-y-2 gap-x-3 text-sm">
                    <span className="text-text-muted">Email</span>
                    <span className="font-mono text-text break-all">{iJustCreated.email}</span>
                    <span className="text-text-muted">Password</span>
                    <span className="font-mono text-text">{iPassword}</span>
                    <span className="text-text-muted">Role</span>
                    <span className="capitalize text-text">{iJustCreated.role}</span>
                  </div>
                  <p className="mt-3 text-[11px] text-text-muted">
                    Ask the user to change their password on first sign-in. They'll be prompted
                    to enrol TOTP after.
                  </p>
                </div>

                <div className="mt-5 flex justify-end gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(
                          `Email: ${iJustCreated.email}\nPassword: ${iPassword}\nRole: ${iJustCreated.role}`,
                        )
                        .catch(() => {});
                    }}
                    className="px-3 py-1.5 rounded-md border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text transition"
                  >
                    Copy credentials
                  </button>
                  <button
                    onClick={() => setInviteOpen(false)}
                    className="px-4 py-1.5 rounded-md bg-primary text-[#0B1220] text-sm font-semibold"
                  >
                    Done
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={submitInvite} className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-text">Add staff member</h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    Creates an active staff account. They sign in with these credentials and
                    enrol TOTP on first login.
                  </p>
                </div>

                <Field label="Full name">
                  <input
                    autoFocus
                    value={iName}
                    onChange={(e) => setIName(e.target.value)}
                    placeholder="e.g. Alice Mukamana"
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </Field>

                <Field label="Work email">
                  <input
                    type="email"
                    value={iEmail}
                    onChange={(e) => setIEmail(e.target.value)}
                    placeholder="name@safepay.app"
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </Field>

                <Field label="Phone (optional)">
                  <input
                    value={iPhone}
                    onChange={(e) => setIPhone(e.target.value)}
                    placeholder="+250…"
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </Field>

                <Field label="Role">
                  <div className="flex gap-2">
                    {ASSIGNABLE_ROLES.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setIRole(r)}
                        className={`flex-1 px-3 py-2 rounded-lg border text-sm font-semibold capitalize transition ${
                          iRole === r
                            ? "border-primary bg-primary text-[#0B1220]"
                            : "border-border bg-bg-elevated text-text-secondary hover:text-text"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  {!isSuper && (
                    <p className="mt-2 text-[11px] text-text-muted">
                      Only the super admin can create another admin account.
                    </p>
                  )}
                </Field>

                <Field label="Temporary password">
                  <div className="flex gap-2">
                    <input
                      value={iPassword}
                      onChange={(e) => setIPassword(e.target.value)}
                      className="h-10 flex-1 rounded-lg border border-border bg-bg-elevated px-3 font-mono text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                    <button
                      type="button"
                      onClick={() => setIPassword(genTempPassword())}
                      className="px-3 rounded-lg border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-text transition"
                    >
                      Regenerate
                    </button>
                  </div>
                </Field>

                {iError && (
                  <div className="text-sm text-danger bg-danger-soft border border-danger/30 rounded-md px-3 py-2">
                    {iError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setInviteOpen(false)}
                    disabled={iBusy}
                    className="px-3 py-2 rounded-md border border-border bg-surface text-sm font-semibold text-text-secondary hover:text-text transition disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={iBusy}
                    className="px-4 py-2 rounded-md bg-primary text-[#0B1220] text-sm font-semibold disabled:opacity-50"
                  >
                    {iBusy ? "Creating…" : "Create account"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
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
