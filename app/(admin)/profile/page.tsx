"use client";

import { useEffect, useState, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import {
  auth,
  formatRelative,
  API_BASE_URL,
  type AuthLoginEvent,
  type AuthSession,
  type TotpSetupDTO,
  type NotificationPrefsDTO,
} from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { motion, AnimatePresence } from "motion/react";

type TabKey = "profile" | "security" | "activity";

export default function ProfilePage() {
  const { user, applyMfa, updateUser, mfaEnrolled, disableMfa } = useAuth();

  // Active tab state
  const [activeTab, setActiveTab] = useState<TabKey>("profile");

  // Personal Info Form State
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Avatar State
  const [avatarUploading, setAvatarUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Notification Preferences State
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefsDTO | null>(null);
  const [loadingPrefs, setLoadingPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSuccess, setPrefsSuccess] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  // Password Change State
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);

  // TOTP Enrolment State
  const [totpData, setTotpData] = useState<TotpSetupDTO | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpError, setTotpError] = useState<string | null>(null);
  const [totpResetting, setTotpResetting] = useState(false);

  // Active Sessions State
  const [sessions, setSessions] = useState<AuthSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [reloadSessionsKey, setReloadSessionsKey] = useState(0);

  // Login History State
  const [events, setEvents] = useState<AuthLoginEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  // Initialise Profile fields and fetch Notifications
  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setPhone(user.phone || "");

      // Fetch notification preferences
      setLoadingPrefs(true);
      auth
        .getNotifications()
        .then((prefs) => setNotificationPrefs(prefs))
        .catch(() => setPrefsError("Failed to load notification preferences."))
        .finally(() => setLoadingPrefs(false));
    }
  }, [user]);

  // Fetch Sessions
  useEffect(() => {
    if (!user) return;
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
  }, [user, reloadSessionsKey]);

  // Fetch Recent Login Events
  useEffect(() => {
    if (!user) return;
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
  }, [user]);

  if (!user) return null;

  const initials = (user.full_name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  // Submit Profile Info Update
  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(false);
    if (!fullName.trim()) {
      setProfileError("Full Name is required.");
      return;
    }
    setProfileSaving(true);
    try {
      const updatedUser = await auth.updateMe(fullName.trim(), phone.trim() || null);
      updateUser(updatedUser);
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Failed to update profile info.");
    } finally {
      setProfileSaving(false);
    }
  };

  // Submit Password Change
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
      setTimeout(() => setPwSuccess(false), 3000);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setPwBusy(false);
    }
  };

  // Avatar Upload / Remove Handlers
  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAvatarUploading(true);
    setProfileError(null);
    try {
      const updatedUser = await auth.uploadAvatar(file);
      updateUser(updatedUser);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Failed to upload avatar.");
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleAvatarDelete = async () => {
    if (!user.avatar_url) return;
    setAvatarUploading(true);
    setProfileError(null);
    try {
      const updatedUser = await auth.deleteAvatar();
      updateUser(updatedUser);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Failed to remove avatar.");
    } finally {
      setAvatarUploading(false);
    }
  };

  // Submit Notification Preferences Update
  const updatePreference = async (key: keyof NotificationPrefsDTO, val: boolean) => {
    if (!notificationPrefs) return;
    const nextPrefs = { ...notificationPrefs, [key]: val };
    setNotificationPrefs(nextPrefs);
    setPrefsError(null);
    setPrefsSuccess(false);
    setSavingPrefs(true);
    try {
      const saved = await auth.updateNotifications({ [key]: val });
      setNotificationPrefs(saved);
      setPrefsSuccess(true);
      setTimeout(() => setPrefsSuccess(false), 2000);
    } catch (err) {
      setPrefsError(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const [totpDisabling, setTotpDisabling] = useState(false);

  // Start TOTP device setup
  const startTotpSetup = async () => {
    setTotpError(null);
    setTotpResetting(true);
    try {
      const data = await auth.totpSetup();
      setTotpData(data);
      setTotpCode("");
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : "Failed to load TOTP setup");
    } finally {
      setTotpResetting(false);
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

  const disableTotp = async () => {
    setTotpError(null);
    setTotpDisabling(true);
    try {
      await auth.totpDisable();
      disableMfa();
      setTotpData(null);
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : "Failed to disable TOTP");
    } finally {
      setTotpDisabling(false);
    }
  };

  // Verify TOTP code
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

  // Revoke Session
  const revokeSession = async (id: string) => {
    try {
      await auth.revokeSession(id);
      setReloadSessionsKey((k) => k + 1);
    } catch {
      // Failed silently — table will reload
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Security"
        subtitle="Manage your personal details, notification settings, passwords, and security options."
      />

      {/* ─── Profile Header / Banner Card ─────────────────────────────────── */}
      <MotionCard index={0} interactive={false} className="relative overflow-hidden p-6 md:p-8">
        {/* Modern decorative grid mesh background */}
        <div className="absolute inset-0 bg-gradient-mesh-1 opacity-20 pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff03_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

        <div className="relative flex flex-col md:flex-row items-center md:items-start gap-6 md:gap-8">
          {/* Interactive Avatar Container */}
          <div className="group relative">
            <div className="relative h-24 w-24 overflow-hidden rounded-full border border-border-strong bg-bg-elevated ring-4 ring-primary/10 transition duration-300 group-hover:ring-primary/30 flex items-center justify-center">
              {avatarUploading ? (
                <div className="h-6 w-6 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
              ) : user.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={
                    user.avatar_url.startsWith("http")
                      ? user.avatar_url
                      : `${API_BASE_URL}${user.avatar_url}`
                  }
                  alt={user.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="text-2xl font-bold text-secondary font-mono">{initials}</div>
              )}

              {/* Hover Camera overlay for uploading */}
              {!avatarUploading && (
                <button
                  type="button"
                  onClick={triggerFileSelect}
                  className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B1220]/80 opacity-0 group-hover:opacity-100 transition-opacity duration-200 cursor-pointer"
                  title="Upload profile photo"
                >
                  <CameraIcon className="h-5 w-5 text-primary" />
                  <span className="text-[10px] text-text-secondary mt-1 font-semibold">Change</span>
                </button>
              )}
            </div>

            {/* Remove photo floating trash button */}
            {user.avatar_url && !avatarUploading && (
              <button
                type="button"
                onClick={handleAvatarDelete}
                className="absolute -top-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-border-strong bg-surface hover:bg-danger-soft text-text-muted hover:text-danger transition duration-200 shadow-soft"
                title="Remove photo"
              >
                <TrashIcon className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Hidden File Input */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleAvatarChange}
              accept="image/png, image/jpeg, image/webp"
              className="hidden"
            />
          </div>

          {/* User Details */}
          <div className="flex-1 text-center md:text-left space-y-3">
            <div>
              <div className="flex flex-col md:flex-row md:items-center gap-2 justify-center md:justify-start">
                <h2 className="text-xl font-bold text-text">{user.full_name}</h2>
                <div className="flex items-center gap-2 justify-center">
                  <span className="capitalize px-2.5 py-0.5 rounded-full bg-primary-soft text-primary text-[10px] font-semibold tracking-wider uppercase border border-primary/20">
                    {user.role}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-soft text-success text-[10px] font-semibold uppercase border border-success/20">
                    <span className="block h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
                    Active
                  </span>
                </div>
              </div>
              <p className="text-sm text-text-secondary mt-1">{user.email}</p>
            </div>

            <div className="h-px bg-border max-w-md mx-auto md:mx-0" />

            <div className="grid grid-cols-2 gap-4 text-xs text-text-muted max-w-xl">
              <div>
                <span className="block font-semibold text-[10px] uppercase tracking-wider text-text-muted/65">
                  Phone Number
                </span>
                <span className="block font-semibold text-text mt-0.5">
                  {user.phone || "Not set"}
                </span>
              </div>
              <div>
                <span className="block font-semibold text-[10px] uppercase tracking-wider text-text-muted/65">
                  Member Since
                </span>
                <span className="block font-semibold text-text mt-0.5">
                  {new Date(user.created_at).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      </MotionCard>

      {/* ─── Tabs Navigation ──────────────────────────────────────────────── */}
      <div className="flex border-b border-border gap-2 overflow-x-auto select-none">
        <TabButton
          active={activeTab === "profile"}
          onClick={() => setActiveTab("profile")}
          label="My Profile"
          icon={<UserIcon className="h-4 w-4" />}
        />
        <TabButton
          active={activeTab === "security"}
          onClick={() => setActiveTab("security")}
          label="My Security & MFA"
          icon={<LockIcon className="h-4 w-4" />}
        />
        <TabButton
          active={activeTab === "activity"}
          onClick={() => setActiveTab("activity")}
          label="My Login History"
          icon={<HistoryIcon className="h-4 w-4" />}
        />
      </div>

      {/* ─── Tab Panels Content ───────────────────────────────────────────── */}
      <div className="relative">
        <AnimatePresence mode="wait">
          {activeTab === "profile" && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-5 gap-6"
            >
              {/* Left Column: Personal Info Form */}
              <div className="lg:col-span-2 space-y-6">
                <MotionCard index={1} className="p-6">
                  <h3 className="text-base font-bold text-text flex items-center gap-2 mb-1">
                    <UserIcon className="h-4 w-4 text-primary" />
                    Personal Information
                  </h3>
                  <p className="text-xs text-text-muted mb-5">
                    Update the personal contact details associated with your administrator account.
                  </p>

                  <form onSubmit={handleProfileUpdate} className="space-y-4">
                    <div>
                      <label htmlFor="fullname-input" className="block text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="fullname-input"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="John Doe"
                        className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                      />
                    </div>

                    <div>
                      <label htmlFor="phone-input" className="block text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1.5">
                        Phone Number
                      </label>
                      <input
                        id="phone-input"
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+250..."
                        autoComplete="tel"
                        className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                      />
                    </div>

                    {profileError && (
                      <div className="text-xs text-danger bg-danger-soft border border-danger/20 rounded-lg px-3.5 py-2.5">
                        {profileError}
                      </div>
                    )}

                    {profileSuccess && (
                      <div className="text-xs text-success bg-success-soft border border-success/20 rounded-lg px-3.5 py-2.5">
                        Profile details saved successfully.
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="w-full flex justify-center items-center h-10 px-4 rounded-lg bg-primary hover:bg-primary-deep text-[#0B1220] font-semibold text-sm transition disabled:opacity-50"
                    >
                      {profileSaving ? "Saving..." : "Save Changes"}
                    </button>
                  </form>
                </MotionCard>
              </div>

              {/* Right Column: Notification Preferences */}
              <div className="lg:col-span-3 space-y-6">
                <MotionCard index={2} className="p-6">
                  <h3 className="text-base font-bold text-text flex items-center gap-2 mb-1">
                    <BellIcon className="h-4 w-4 text-primary" />
                    Notification Preferences
                  </h3>
                  <p className="text-xs text-text-muted mb-5">
                    Choose how and when you want to receive alerts, marketing updates, and security summaries.
                  </p>

                  {loadingPrefs ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-3">
                      <div className="h-6 w-6 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
                      <span className="text-xs text-text-muted font-medium">Loading preferences...</span>
                    </div>
                  ) : notificationPrefs ? (
                    <div className="space-y-4">
                      {prefsError && (
                        <div className="text-xs text-danger bg-danger-soft border border-danger/20 rounded-lg px-3.5 py-2.5">
                          {prefsError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <ToggleSwitch
                          checked={notificationPrefs.push_enabled}
                          onChange={(v) => updatePreference("push_enabled", v)}
                          label="Push Notifications"
                          description="Get instant browser overlays."
                          disabled={savingPrefs}
                        />
                        <ToggleSwitch
                          checked={notificationPrefs.sms_enabled}
                          onChange={(v) => updatePreference("sms_enabled", v)}
                          label="SMS Messages"
                          description="Receive text alerts on your phone."
                          disabled={savingPrefs}
                        />
                        <ToggleSwitch
                          checked={notificationPrefs.email_enabled}
                          onChange={(v) => updatePreference("email_enabled", v)}
                          label="Email Updates"
                          description="Receive digests at your email address."
                          disabled={savingPrefs}
                        />
                        <ToggleSwitch
                          checked={notificationPrefs.txn_alerts}
                          onChange={(v) => updatePreference("txn_alerts", v)}
                          label="Transaction Alerts"
                          description="Notify on critical transaction volume."
                          disabled={savingPrefs}
                        />
                        <ToggleSwitch
                          checked={notificationPrefs.fraud_alerts}
                          onChange={(v) => updatePreference("fraud_alerts", v)}
                          label="Risk Engine Alerts"
                          description="Notify instantly on pending anomalies."
                          disabled={savingPrefs}
                        />
                        <ToggleSwitch
                          checked={notificationPrefs.marketing}
                          onChange={(v) => updatePreference("marketing", v)}
                          label="Product & Marketing"
                          description="Periodic tips, guides, and updates."
                          disabled={savingPrefs}
                        />
                      </div>

                      {prefsSuccess && (
                        <div className="text-[11px] text-success flex items-center justify-end gap-1.5 font-medium">
                          <span className="h-1.5 w-1.5 rounded-full bg-success animate-ping" />
                          Preferences updated automatically
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-text-muted bg-bg-elevated/40 border border-dashed border-border rounded-xl">
                      Preferences not available. Check back later.
                    </div>
                  )}
                </MotionCard>
              </div>
            </motion.div>
          )}

          {activeTab === "security" && (
            <motion.div
              key="security"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-6"
            >
              {/* Change Password Card */}
              <MotionCard index={1} className="p-6">
                <h3 className="text-base font-bold text-text flex items-center gap-2 mb-1">
                  <LockIcon className="h-4 w-4 text-primary" />
                  Change Password
                </h3>
                <p className="text-xs text-text-muted mb-5">
                  Safeguard your dashboard. Ensure you use a strong, unique passcode to avoid account hijacking.
                </p>

                <form onSubmit={submitPassword} className="space-y-4">
                  <PasswordInput
                    label="Current Password"
                    value={currentPw}
                    onChange={setCurrentPw}
                  />
                  <PasswordInput
                    label="New Password"
                    value={newPw}
                    onChange={setNewPw}
                    hint="Minimum 8 characters containing letters, numbers."
                  />
                  <PasswordInput
                    label="Confirm New Password"
                    value={confirmPw}
                    onChange={setConfirmPw}
                  />

                  {pwError && (
                    <div className="text-xs text-danger bg-danger-soft border border-danger/20 rounded-lg px-3.5 py-2.5">
                      {pwError}
                    </div>
                  )}
                  {pwSuccess && (
                    <div className="text-xs text-success bg-success-soft border border-success/20 rounded-lg px-3.5 py-2.5">
                      Password changed successfully.
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={pwBusy}
                    className="w-full flex justify-center items-center h-10 px-4 rounded-lg bg-primary hover:bg-primary-deep text-[#0B1220] font-semibold text-sm transition disabled:opacity-50"
                  >
                    {pwBusy ? "Updating..." : "Update Password"}
                  </button>
                </form>
              </MotionCard>

              {/* MFA Setup Card */}
              {(user.role === "admin" || user.role === "analyst" || user.role === "compliance") && (
                <MotionCard index={2} className="p-6">
                  <h3 className="text-base font-bold text-text flex items-center gap-2 mb-1">
                    <ShieldCheckIcon className="h-4 w-4 text-primary" />
                    Two-Factor Authentication (MFA)
                  </h3>
                  <p className="text-xs text-text-muted mb-5">
                    Require an authenticator code (TOTP) from your mobile device upon each console login attempt.
                  </p>

                  {mfaEnrolled && !totpData ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-border bg-bg-elevated/40 p-4 flex items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary border border-primary/20">
                          <ShieldCheckIcon className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="block text-xs font-semibold text-text">2FA is currently active</span>
                          <span className="block text-[11px] text-text-muted mt-0.5">
                            Your account is secured with Google Authenticator (TOTP) codes.
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3">
                        <button
                          onClick={disableTotp}
                          disabled={totpDisabling}
                          className="flex-1 h-10 px-4 rounded-lg border border-[#F43F5E]/30 bg-bg hover:bg-[#F43F5E]/10 text-[#F43F5E] transition font-semibold text-sm disabled:opacity-50 cursor-pointer"
                        >
                          {totpDisabling ? "Disabling..." : "Disable 2FA"}
                        </button>
                        <button
                          onClick={startTotpReset}
                          disabled={totpResetting}
                          className="flex-1 h-10 px-4 rounded-lg border border-border bg-surface hover:bg-surface-elevated text-text hover:text-primary transition font-semibold text-sm disabled:opacity-50 cursor-pointer"
                        >
                          {totpResetting ? "Resetting..." : "Re-enrol device"}
                        </button>
                      </div>
                    </div>
                  ) : !mfaEnrolled && !totpData ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-border bg-bg-elevated/40 p-4 flex items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-yellow-500/10 text-yellow-500 border border-yellow-500/20">
                          <ShieldCheckIcon className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="block text-xs font-semibold text-text">2FA is currently disabled</span>
                          <span className="block text-[11px] text-text-muted mt-0.5">
                            Set up two-factor verification to add an extra layer of security to your admin account.
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={startTotpSetup}
                        disabled={totpResetting}
                        className="w-full h-10 px-4 rounded-lg bg-primary text-[#0B1220] hover:bg-primary-deep transition font-semibold text-sm disabled:opacity-50 cursor-pointer"
                      >
                        {totpResetting ? "Loading..." : "Setup Two-Factor Authentication"}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                          <span className="block text-xs text-text-muted font-medium mb-2">
                            1. Scan the SVG QR Code:
                          </span>
                          <div
                            className="bg-white rounded-lg p-2.5 inline-block"
                            dangerouslySetInnerHTML={{ __html: totpData?.qr_svg || "" }}
                          />
                          <div className="text-[10px] text-text-muted mt-2 font-mono break-all">
                            Or secret key: <span className="text-text-secondary select-all font-semibold">{totpData?.secret || ""}</span>
                          </div>
                        </div>

                        <form onSubmit={verifyTotp} className="space-y-4 flex flex-col justify-end">
                          <div>
                            <label className="block text-xs text-text-muted font-semibold uppercase tracking-wider mb-1.5">
                              2. Enter 6-digit Code
                            </label>
                            <input
                              value={totpCode}
                              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                              placeholder="123456"
                              autoFocus
                              className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-center text-lg font-mono tracking-[0.3em] text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                          </div>

                          {totpError && (
                            <div className="text-xs text-danger font-medium">{totpError}</div>
                          )}

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setTotpData(null);
                                setTotpError(null);
                                setTotpCode("");
                              }}
                              className="flex-1 h-10 px-3 rounded-lg border border-border hover:bg-surface text-xs font-semibold text-text-secondary hover:text-text transition"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={totpBusy}
                              className="flex-1 h-10 px-3 rounded-lg bg-primary text-[#0B1220] font-semibold text-xs disabled:opacity-50 hover:bg-primary-deep transition"
                            >
                              {totpBusy ? "Verifying..." : "Verify & Enrol"}
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>
                  )}
                </MotionCard>
              )}
            </motion.div>
          )}

          {activeTab === "activity" && (
            <motion.div
              key="activity"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-6"
            >
              {/* Active Sessions List */}
              <MotionCard index={1} className="p-6">
                <div className="flex items-center justify-between gap-3 mb-1">
                  <h3 className="text-base font-bold text-text flex items-center gap-2">
                    <LaptopIcon className="h-4 w-4 text-primary" />
                    Active Sessions
                  </h3>
                  <span className="text-xs px-2 py-0.5 rounded bg-surface border border-border text-text-muted font-semibold">
                    {sessions.filter((s) => !s.revoked_at).length} Active
                  </span>
                </div>
                <p className="text-xs text-text-muted mb-5">
                  Devices logged in with active tokens. You can revoke session access instantly here.
                </p>

                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {loadingSessions ? (
                    <div className="py-12 flex justify-center items-center">
                      <div className="h-6 w-6 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
                    </div>
                  ) : sessions.length === 0 ? (
                    <div className="py-8 text-center text-xs text-text-muted bg-bg-elevated/40 border border-dashed border-border rounded-xl">
                      No active sessions found.
                    </div>
                  ) : (
                    sessions.map((s) => {
                      const active = !s.revoked_at;
                      return (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-border bg-bg-elevated/40"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-text flex items-center gap-1.5">
                              {s.device_name ?? "Unknown Device"}
                              {s.is_current && (
                                <span className="text-[9px] uppercase tracking-wider text-primary font-bold px-1.5 py-0.5 rounded bg-primary-soft border border-primary/10">
                                  Current
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-text-muted mt-1 flex items-center gap-1 flex-wrap">
                              <span>{s.platform ?? "Unknown Platform"}</span>
                              <span>·</span>
                              <span>{s.ip_address ?? "—"}</span>
                              <span>·</span>
                              <span className="text-text-secondary">{s.location ?? "Unknown location"}</span>
                            </div>
                            <div className="text-[10px] text-text-muted mt-1.5 font-medium">
                              Active {formatRelative(s.last_seen_at)} · Created {formatRelative(s.created_at)}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {active ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-success font-semibold px-2 py-0.5 rounded bg-success-soft border border-success/10">
                                <span className="block h-1 w-1 rounded-full bg-success animate-pulse" />
                                Live
                              </span>
                            ) : (
                              <span className="text-[10px] text-text-muted px-2 py-0.5 rounded bg-surface border border-border">
                                Revoked
                              </span>
                            )}
                            {active && !s.is_current && (
                              <button
                                onClick={() => revokeSession(s.id)}
                                className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-danger-soft hover:text-danger hover:border-danger/30 text-text-secondary transition"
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
              </MotionCard>

              {/* Login History Activity */}
              <MotionCard index={2} className="p-6">
                <h3 className="text-base font-bold text-text flex items-center gap-2 mb-1">
                  <HistoryIcon className="h-4 w-4 text-primary" />
                  Recent Login History
                </h3>
                <p className="text-xs text-text-muted mb-5">
                  Record of the last 20 login attempts on this administrator account.
                </p>

                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {loadingEvents ? (
                    <div className="py-12 flex justify-center items-center">
                      <div className="h-6 w-6 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
                    </div>
                  ) : events.length === 0 ? (
                    <div className="py-8 text-center text-xs text-text-muted bg-bg-elevated/40 border border-dashed border-border rounded-xl">
                      No recent activity events.
                    </div>
                  ) : (
                    events.map((e) => (
                      <div
                        key={e.id}
                        className="flex items-center justify-between gap-4 p-3 rounded-lg border border-border/60 bg-bg-elevated/20 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="text-text font-semibold truncate flex items-center gap-1.5">
                            {e.device_name ?? e.platform ?? "Unknown Device"}
                            {e.reason && (
                              <span className="text-[10px] font-normal text-text-muted">({e.reason})</span>
                            )}
                          </div>
                          <div className="text-[11px] text-text-muted mt-0.5">
                            {e.ip_address ?? "—"} · {e.location ?? "unknown location"}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <StatusPill status={e.status} />
                          <span className="text-[10px] text-text-muted whitespace-nowrap">
                            {formatRelative(e.created_at)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </MotionCard>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ─── Child Toggles / Custom Components ─────────────────────────────────────

function TabButton({
  active,
  onClick,
  label,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`relative flex items-center gap-2 px-4 py-3 text-sm font-semibold transition-colors border-b-2 whitespace-nowrap outline-none focus:outline-none ${
        active
          ? "text-primary border-primary"
          : "text-text-secondary hover:text-text hover:border-border border-transparent"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

function ToggleSwitch({ checked, onChange, label, description, disabled }: ToggleSwitchProps) {
  return (
    <label className="flex items-start justify-between gap-4 cursor-pointer group py-3 px-4 rounded-xl border border-border bg-bg-elevated/40 hover:bg-bg-elevated/80 transition-all select-none">
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold text-text group-hover:text-primary transition-colors truncate">
          {label}
        </div>
        {description && (
          <div className="text-[10px] text-text-muted mt-0.5 line-clamp-2">
            {description}
          </div>
        )}
      </div>
      <div className="relative shrink-0 mt-0.5">
        <input
          type="checkbox"
          className="sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
        />
        <div
          className={`w-9 h-5 rounded-full transition-colors relative flex items-center p-0.5 ${
            checked ? "bg-primary" : "bg-border-strong group-hover:bg-text-muted/40"
          } ${disabled ? "opacity-50 pointer-events-none" : ""}`}
        >
          <div
            className={`w-4 h-4 rounded-full bg-bg shadow-sm transition-transform duration-200 transform ${
              checked ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </div>
      </div>
    </label>
  );
}

function PasswordInput({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <div className="block">
      <span className="block text-[11px] text-text-muted font-semibold uppercase tracking-wider mb-1.5">
        {label}
      </span>
      <input
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
      />
      {hint && <span className="block text-[10px] text-text-muted mt-1">{hint}</span>}
    </div>
  );
}

function StatusPill({ status }: { status: "success" | "failure" | "blocked" }) {
  const map = {
    success: { label: "Success", className: "bg-success-soft text-success border-success/10" },
    failure: { label: "Failed", className: "bg-danger-soft text-danger border-danger/10" },
    blocked: { label: "Blocked", className: "bg-warning-soft text-warning border-warning/10" },
  };
  const cfg = map[status];
  return (
    <span
      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}

// ─── Custom Premium SVG Icons ──────────────────────────────────────────────

function CameraIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM18.75 10.5h.008v.008h-.008V10.5Z"
      />
    </svg>
  );
}

function TrashIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m14.74 9-.346 9m-4.788 0L9 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0M4.5 7.5h15"
      />
    </svg>
  );
}

function UserIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
      />
    </svg>
  );
}

// Reuse LockIcon, HistoryIcon, BellIcon, LaptopIcon, ShieldCheckIcon
function LockIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0V10.5m-2.25 0h13.5c.621 0 1.125.504 1.125 1.125v7.497c0 .621-.504 1.125-1.125 1.125H4.875c-.621 0-1.125-.504-1.125-1.125v-7.497c0-.621.504-1.125 1.125-1.125Z"
      />
    </svg>
  );
}

function HistoryIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
      />
    </svg>
  );
}

function BellIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
      />
    </svg>
  );
}

function LaptopIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 17.25v1.007a3 3 0 0 1-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0 1 15 18.257V17.25m6-12V15a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 15V5.25m18 0A2.25 2.25 0 0 0 18.75 3H5.25A2.25 2.25 0 0 0 3 5.25m18 0V12a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 12V5.25"
      />
    </svg>
  );
}

function ShieldCheckIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z"
      />
    </svg>
  );
}
