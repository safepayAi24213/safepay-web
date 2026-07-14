"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api";
import { landingFor } from "@/lib/nav-config";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading: bootstrapping, mfaVerified, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (bootstrapping) return;
    if (user && mfaVerified) router.replace(landingFor(user.role));
    else if (user && !mfaVerified) router.replace("/2fa");
  }, [bootstrapping, user, mfaVerified, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await login(email, password);
      if (result.mfa_required) {
        router.replace("/2fa");
      } else {
        // Web roles always require TOTP, so this branch is a safe fallback only.
        router.replace("/dashboard");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 min-h-[calc(100vh-0px)]">
      {/* ─── LEFT PANEL · splash logo (top) + skyline (bottom) ─── */}
      <div className="hidden lg:flex w-1/2 relative overflow-hidden bg-[#070C16]">
        <div className="relative z-10 flex flex-col items-center p-12 w-full">
          {/* Splash logo painted in a single brand color via CSS mask */}
          <div
            role="img"
            aria-label="SafePayAI"
            className="w-2/3 max-w-md select-none aspect-[781/412]"
            style={{
              backgroundColor: "#06B6D4",
              WebkitMaskImage: "url(/safepayai-logo.png)",
              maskImage: "url(/safepayai-logo.png)",
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
              WebkitMaskSize: "contain",
              maskSize: "contain",
              WebkitMaskPosition: "center",
              maskPosition: "center",
            }}
          />
        </div>

        {/* Skyline illustration — anchored to the bottom */}
        <SkylineIllustration />
      </div>

      {/* ─── RIGHT PANEL · the form ─── */}
      <div className="flex flex-1 lg:w-1/2 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          {/* compact brand for mobile (when left pane is hidden) */}
          <div className="lg:hidden mb-6 flex justify-center">
            <Logo />
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-text">
            Welcome back
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            Sign in to the SafePayAI admin.
          </p>

          <form
            onSubmit={submit}
            className="mt-8 rounded-2xl border border-border bg-surface-elevated/60 backdrop-blur p-6 shadow-soft"
          >
            <div className="flex flex-col gap-5">
              <Field
                label="Email"
                type="email"
                value={email}
                onChange={setEmail}
                placeholder="you@safepay.app"
                autoComplete="username"
                autoFocus
              />

              <PasswordField
                value={password}
                onChange={setPassword}
                show={showPw}
                onToggleShow={() => setShowPw((s) => !s)}
              />

              {error && (
                <div className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !email || !password}
                className="mt-2 inline-flex h-12 cursor-pointer items-center justify-center rounded-xl bg-primary px-4 font-semibold transition-all hover:bg-primary-deep hover:shadow-lg hover:shadow-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ color: "#0B1220" }}
              >
                {busy ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="h-4 w-4 rounded-full border-2 border-[#0B1220]/30 border-t-[#0B1220] animate-spin" />
                    Signing in…
                  </span>
                ) : (
                  "Sign in"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ─── components ─── */

function SkylineIllustration() {
  // The PNG already has a transparent sky — display it directly at full panel
  // width (edge-to-edge) and use a CSS filter to shift its blue palette toward
  // our brand cyan, so every bit of the original shading survives.
  return (
    <div
      aria-hidden
      className="absolute inset-x-0 bottom-0 pointer-events-none select-none"
    >
      {/* Soft cyan glow behind the buildings */}
      <div
        className="absolute inset-x-0 bottom-0 h-[80%]"
        style={{
          background:
            "radial-gradient(55% 75% at 50% 100%, rgba(6,182,212,0.16) 0%, transparent 65%)",
        }}
      />
      <img
        src="/login.png"
        alt=""
        className="relative block w-full h-auto"
        style={{
          filter:
            "hue-rotate(-22deg) saturate(1.55) brightness(1.05) contrast(1.02)",
        }}
      />
    </div>
  );
}

function Field({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
  autoFocus,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete?: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        className="h-11 rounded-lg border border-border bg-bg-elevated px-3.5 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
      />
    </label>
  );
}

function PasswordField({
  value,
  onChange,
  show,
  onToggleShow,
}: {
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggleShow: () => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
        Password
      </span>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="••••••••"
          autoComplete="current-password"
          className="h-11 w-full rounded-lg border border-border bg-bg-elevated pl-3.5 pr-11 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
        />
        <button
          type="button"
          onClick={onToggleShow}
          tabIndex={-1}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-md text-text-muted hover:text-text hover:bg-surface transition"
        >
          {show ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
    </label>
  );
}

function Logo() {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary-soft border border-primary/30 shadow-soft">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2L4 5v7c0 5 3.5 9.4 8 10 4.5-.6 8-5 8-10V5l-8-3z"
            stroke="#06B6D4"
            strokeWidth="2"
            strokeLinejoin="round"
            fill="rgba(6,182,212,0.2)"
          />
          <path
            d="M8.5 12l2.5 2.5L16 9"
            stroke="#06B6D4"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="leading-none">
        <div className="font-bold text-text text-xl tracking-tight">SafePayAI</div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
          Admin Control Plane
        </div>
      </div>
    </div>
  );
}

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3-8 10-8 10 8 10 8-3 8-10 8-10-8-10-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EyeOffIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-10-8-10-8a18.78 18.78 0 0 1 4.06-5.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 10 8 10 8a18.78 18.78 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12A3 3 0 1 1 9.88 9.88" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}
