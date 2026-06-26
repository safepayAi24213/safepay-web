"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/lib/auth-context";
import {
  auth,
  formatRelative,
  type AuthLoginEvent,
  type AuthSession,
  type TotpSetupDTO,
} from "@/lib/api";
import { PageHeader } from "@/components/page-header";

export default function ProfilePage() {
  const { user, applyMfa } = useAuth();

  // Sessions, login history
  const [sessions, setSessions] = useState<AuthSession[]>([]);
  const [events, setEvents] = useState<AuthLoginEvent[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingEvents, setLoadingEvents] = useState(true);

  // Password change
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);

  // TOTP re-enrol
  const [totpData, setTotpData] = useState<TotpSetupDTO | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpError, setTotpError] = useState<string | null>(null);
  const [totpResetting, setTotpResetting] = useState(false);

  // Reload trigger for sessions table
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoadingSessions(true);
    auth
      .sessions()
      .then((r) => {
        if (!cancelled) setSessions(r.items);
      })
      .catch(() => {
        if (!cancelled) setSessions([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSessions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    setLoadingEvents(true);
    auth
      .loginHistory(20)
      .then((r) => {
        if (!cancelled) setEvents(r.items);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingEvents(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!user) return null;

  const initials = (user.full_name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(false);
    if (newPw.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPw !== confirmPw) {
      setPwError("New password doesn't match the confirmation.");
      return;
    }
    setPwBusy(true);
    try {
      await auth.changePassword(currentPw, newPw);
      setPwSuccess(true);
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      setTimeout(() => setPwOpen(false), 800);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setPwBusy(false);
    }
  };

  const startTotpReset = async () => {
    setTotpError(null);
    setTotpResetting(true);
    try {
      const data = await auth.totpReset();
      setTotpData(data);
      setTotpCode("");
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : "Failed to reset TOTP");
    } finally {
      setTotpResetting(false);
    }
  };

  const verifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTotpError(null);
    if (!/^\d{6}$/.test(totpCode)) {
      setTotpError("Enter the 6-digit code from your authenticator.");
      return;
    }
    setTotpBusy(true);
    try {
      const tok = await auth.totpVerify(totpCode);
      applyMfa({ access_token: tok.access_token }, tok.mfa_enrolled);
      setTotpData(null);
      setTotpCode("");
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : "Code did not verify");
    } finally {
      setTotpBusy(false);
    }
  };

  const revokeSession = async (id: string) => {
    try {
      await auth.revokeSession(id);
      setReloadKey((k) => k + 1);
    } catch {
      // ignore — UI shows the live state on next reload
    }
  };

  return (
    <div>
      <PageHeader
        title="Profile & Security"
        subtitle="Your account info, password, authenticator, and active sessions."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* ── Identity card ─────────────────────────────────────── */}
        <div className="rounded-xl border border-border bg-surface-elevated/60 backdrop-blur p-6">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-full bg-secondary/30 text-secondary text-lg font-bold border border-secondary/40">
              {initials || "?"}
            </div>
            <div>
              <div className="font-semibold text-text">{user.full_name}</div>
              <div className="text-xs text-text-muted">{user.email}</div>
            </div>
          </div>

          <dl className="mt-6 space-y-3 text-sm">
            <Row label="Role">
              <span className="capitalize px-2 py-0.5 rounded-md bg-primary-soft text-primary text-xs font-semibold uppercase tracking-wider">
                {user.role}
              </span>
            </Row>
            <Row label="Status">
              {user.is_active ? (
                <span className="text-success font-semibold">Active</span>
              ) : (
                <span className="text-danger font-semibold">Disabled</span>
              )}
            </Row>
            <Row label="Verified">
              {user.is_verified ? (
                <span className="text-success font-semibold">Yes</span>
              ) : (
                <span className="text-text-muted">No</span>
              )}
            </Row>
            <Row label="Member since">
              <span className="text-text">
                {new Date(user.created_at).toLocaleDateString()}
              </span>
            </Row>
          </dl>
        </div>

        {/* ── Security panel ───────────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-3">
          {/* Password */}
          <div className="rounded-xl border border-border bg-surface-elevated/60 backdrop-blur p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-text">Password</div>
                <div className="text-xs text-text-muted">
                  Change the password you use to sign in to the admin console.
                </div>
              </div>
              <button
                onClick={() => {
                  setPwOpen((x) => !x);
                  setPwError(null);
                  setPwSuccess(false);
                }}
                className="text-xs font-semibold px-3 py-1.5 rounded-md border border-border bg-surface hover:bg-surface-elevated text-text-secondary hover:text-text transition"
              >
                {pwOpen ? "Cancel" : "Change"}
              </button>
            </div>

            {pwOpen && (
              <form onSubmit={submitPassword} className="mt-4 space-y-3">
                <PasswordInput
                  label="Current password"
                  value={currentPw}
                  onChange={setCurrentPw}
                  autoFocus
                />
                <PasswordInput
                  label="New password"
                  value={newPw}
                  onChange={setNewPw}
                  hint="Minimum 8 characters."
                />
                <PasswordInput
                  label="Confirm new password"
                  value={confirmPw}
                  onChange={setConfirmPw}
                />

                {pwError && (
                  <div className="text-sm text-danger bg-danger-soft border border-danger/30 rounded-md px-3 py-2">
                    {pwError}
                  </div>
                )}
                {pwSuccess && (
                  <div className="text-sm text-success bg-success-soft border border-success/30 rounded-md px-3 py-2">
                    Password updated.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={pwBusy}
                  className="px-4 py-2 rounded-md bg-primary text-[#0B1220] font-semibold text-sm disabled:opacity-50"
                >
                  {pwBusy ? "Updating…" : "Update password"}
                </button>
              </form>
            )}
          </div>

          {/* TOTP */}
          {(user.role === "admin" || user.role === "analyst") && (
            <div className="rounded-xl border border-border bg-surface-elevated/60 backdrop-blur p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-text">
                    Two-factor authentication
                  </div>
                  <div className="text-xs text-text-muted">
                    Re-enrol your authenticator. You'll need to scan a new QR code and
                    verify it before your next admin action.
                  </div>
                </div>
                {!totpData ? (
                  <button
                    onClick={startTotpReset}
                    disabled={totpResetting}
                    className="text-xs font-semibold px-3 py-1.5 rounded-md border border-border bg-surface hover:bg-surface-elevated text-text-secondary hover:text-text transition disabled:opacity-50"
                  >
                    {totpResetting ? "Resetting…" : "Re-enrol device"}
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setTotpData(null);
                      setTotpError(null);
                      setTotpCode("");
                    }}
                    className="text-xs font-semibold px-3 py-1.5 rounded-md border border-border bg-surface text-text-secondary hover:text-text transition"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {totpData && (
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <div className="text-xs text-text-muted mb-2">
                      1. Scan this QR with Google Authenticator, 1Password, or any TOTP app.
                    </div>
                    <div
                      className="bg-white rounded-md p-3 inline-block"
                      dangerouslySetInnerHTML={{ __html: totpData.qr_svg }}
                    />
                    <div className="text-[11px] text-text-muted mt-2 font-mono break-all">
                      Or enter secret manually: <span className="text-text-secondary">{totpData.secret}</span>
                    </div>
                  </div>

                  <form onSubmit={verifyTotp} className="space-y-3">
                    <div>
                      <label className="text-xs text-text-muted font-semibold uppercase tracking-wider">
                        2. Verify the 6-digit code
                      </label>
                      <input
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="123456"
                        autoFocus
                        className="mt-1 h-11 w-40 rounded-lg border border-border bg-bg-elevated px-3 text-lg font-mono tracking-[0.4em] text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                    {totpError && (
                      <div className="text-sm text-danger">{totpError}</div>
                    )}
                    <button
                      type="submit"
                      disabled={totpBusy}
                      className="px-4 py-2 rounded-md bg-primary text-[#0B1220] font-semibold text-sm disabled:opacity-50"
                    >
                      {totpBusy ? "Verifying…" : "Verify & enrol"}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* Sessions */}
          <div className="rounded-xl border border-border bg-surface-elevated/60 backdrop-blur p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-text">Active sessions</div>
                <div className="text-xs text-text-muted">
                  Every device with a valid token for your account.
                </div>
              </div>
              <span className="text-xs text-text-muted">
                {sessions.filter((s) => !s.revoked_at).length} active
              </span>
            </div>

            <div className="mt-3 divide-y divide-border border border-border rounded-lg overflow-hidden">
              {loadingSessions ? (
                <div className="px-4 py-6 text-sm text-text-muted">Loading…</div>
              ) : sessions.length === 0 ? (
                <div className="px-4 py-6 text-sm text-text-muted">No sessions on record.</div>
              ) : (
                sessions.map((s) => {
                  const active = !s.revoked_at;
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 bg-bg-elevated/40"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-text truncate">
                          {s.device_name ?? "Unknown device"}
                          {s.is_current && (
                            <span className="ml-2 text-[10px] uppercase tracking-wider text-primary font-semibold">
                              This device
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-text-muted truncate">
                          {s.platform ?? "—"} · {s.ip_address ?? "—"} ·{" "}
                          {s.location ?? "unknown location"}
                        </div>
                        <div className="text-[11px] text-text-muted mt-0.5">
                          Last active {formatRelative(s.last_seen_at)} · Created{" "}
                          {formatRelative(s.created_at)}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {active ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-success font-semibold">
                            <span className="block h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
                            active
                          </span>
                        ) : (
                          <span className="text-xs text-text-muted">revoked</span>
                        )}
                        {active && !s.is_current && (
                          <button
                            onClick={() => revokeSession(s.id)}
                            className="text-xs font-semibold px-2.5 py-1 rounded-md border border-border bg-surface hover:border-danger/40 hover:text-danger text-text-secondary transition"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Login history */}
          <div className="rounded-xl border border-border bg-surface-elevated/60 backdrop-blur p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-text">Recent login activity</div>
                <div className="text-xs text-text-muted">
                  Last 20 sign-in attempts on your account, successful or not.
                </div>
              </div>
            </div>

            <div className="mt-3 divide-y divide-border border border-border rounded-lg overflow-hidden">
              {loadingEvents ? (
                <div className="px-4 py-6 text-sm text-text-muted">Loading…</div>
              ) : events.length === 0 ? (
                <div className="px-4 py-6 text-sm text-text-muted">
                  No login events recorded yet.
                </div>
              ) : (
                events.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between gap-4 px-4 py-2.5 bg-bg-elevated/40 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="text-text truncate">
                        {e.device_name ?? e.platform ?? "Unknown device"}
                        {e.reason && (
                          <span className="ml-2 text-[11px] text-text-muted">({e.reason})</span>
                        )}
                      </div>
                      <div className="text-xs text-text-muted truncate">
                        {e.ip_address ?? "—"} · {e.location ?? "unknown location"}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <StatusPill status={e.status} />
                      <span className="text-xs text-text-muted whitespace-nowrap">
                        {formatRelative(e.created_at)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-text-muted text-xs uppercase tracking-wider">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function PasswordInput({
  label,
  value,
  onChange,
  hint,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="block">
      <span className="text-xs text-text-muted font-semibold uppercase tracking-wider">
        {label}
      </span>
      <input
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
        className="mt-1 h-10 w-full max-w-sm rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
      />
      {hint && <span className="block text-[11px] text-text-muted mt-1">{hint}</span>}
    </label>
  );
}

function StatusPill({ status }: { status: "success" | "failure" | "blocked" }) {
  const map = {
    success: { label: "Success", className: "bg-success-soft text-success" },
    failure: { label: "Failed", className: "bg-danger-soft text-danger" },
    blocked: { label: "Blocked", className: "bg-warning-soft text-warning" },
  };
  const cfg = map[status];
  return (
    <span
      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}
