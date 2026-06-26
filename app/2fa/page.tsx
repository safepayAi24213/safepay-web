"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";

import { ApiError, auth, type TotpSetupDTO } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const CODE_LENGTH = 6;

export default function TwoFactorPage() {
  const router = useRouter();
  const { user, loading: bootstrapping, mfaVerified, applyMfa, signOut } = useAuth();
  const [setup, setSetup] = useState<TotpSetupDTO | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // If we already finished MFA earlier, bounce to dashboard.
  // If the user isn't logged in at all, send them to /login.
  useEffect(() => {
    if (bootstrapping) return;
    if (!user) router.replace("/login");
    else if (mfaVerified) router.replace("/dashboard");
  }, [bootstrapping, user, mfaVerified, router]);

  // On mount, hit /totp/setup so we know whether to show the QR.
  // The backend is idempotent — if the secret already exists it returns the
  // same one, just with enrolled=true so we can skip the QR.
  useEffect(() => {
    if (!user || mfaVerified) return;
    let cancelled = false;
    auth.totpSetup()
      .then((s) => { if (!cancelled) setSetup(s); })
      .catch((err) => {
        if (!cancelled) setSetupError(err instanceof ApiError ? err.message : "Failed to start 2FA setup.");
      });
    return () => { cancelled = true; };
  }, [user, mfaVerified]);

  // Auto-submit when 6 digits typed
  useEffect(() => {
    if (code.length === CODE_LENGTH && !busy) {
      void verify(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  async function verify(value: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await auth.totpVerify(value);
      applyMfa({ access_token: r.access_token }, r.mfa_enrolled);
      setSuccess(true);
      setTimeout(() => router.replace("/dashboard"), 700);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Verification failed.");
      setCode("");
      // refocus first cell
      inputRefs.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  }

  const copySecret = async () => {
    if (!setup?.secret) return;
    try {
      await navigator.clipboard.writeText(setup.secret);
      setSecretCopied(true);
      setTimeout(() => setSecretCopied(false), 1800);
    } catch {
      /* clipboard may be denied */
    }
  };

  if (bootstrapping || !user) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  const enrolled = !!setup?.enrolled;
  const headline = enrolled
    ? "Enter your 6-digit code"
    : "Set up your authenticator";
  const subline = enrolled
    ? `Open Google Authenticator and type the current code for ${user.email}.`
    : "Scan the QR code with Google Authenticator (or any TOTP app), then enter the 6-digit code below to finish setup.";

  return (
    <div className="flex flex-1 min-h-[100vh] items-center justify-center px-4 py-6">
      {/* mesh backdrop */}
      <div aria-hidden className="fixed inset-0 bg-mesh-2 -z-10" />

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="w-full max-w-2xl"
      >
        {/* mini brand */}
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary-soft border border-primary/30">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L4 5v7c0 5 3.5 9.4 8 10 4.5-.6 8-5 8-10V5l-8-3z" stroke="#06B6D4" strokeWidth="2" strokeLinejoin="round" fill="rgba(6,182,212,0.2)" />
                <path d="M8.5 12l2.5 2.5L16 9" stroke="#06B6D4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="leading-none">
              <div className="font-bold text-text">SafePayAI</div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                Two-factor verification
              </div>
            </div>
          </div>
          <button
            onClick={signOut}
            className="text-xs font-semibold text-text-muted hover:text-danger transition"
          >
            Cancel & sign out
          </button>
        </div>

        <div className="overflow-hidden">
          <div className="px-7 py-4">
            <h1 className="text-xl font-bold tracking-tight text-text">{headline}</h1>
            <p className="mt-1 text-sm text-text-secondary max-w-lg">{subline}</p>
          </div>

          <div className={`grid ${enrolled ? "" : "md:grid-cols-[1fr_1fr]"}`}>
            {/* — Left: QR + secret (only when not enrolled) — */}
            <AnimatePresence>
              {!enrolled && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="p-5 border-b md:border-b-0 md:border-r border-border bg-bg-elevated/30"
                >
                  <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted mb-2">
                    Scan with your authenticator
                  </div>
                  <div className="rounded-2xl bg-white p-2.5 inline-block">
                    {setup ? (
                      <div
                        className="h-36 w-36 [&_svg]:h-full [&_svg]:w-full"
                        dangerouslySetInnerHTML={{ __html: setup.qr_svg }}
                      />
                    ) : (
                      <div className="h-36 w-36 grid place-items-center text-bg text-xs">
                        {setupError ? "Failed" : "Generating QR…"}
                      </div>
                    )}
                  </div>

                  <div className="mt-4">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted">
                      Or enter secret manually
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <code className="flex-1 rounded-lg border border-border bg-bg-elevated px-3 py-2 text-xs font-mono text-text-secondary break-all">
                        {setup?.secret ?? "…"}
                      </code>
                      <button
                        onClick={copySecret}
                        className="h-9 px-3 rounded-lg border border-border bg-surface text-xs font-semibold text-text-secondary hover:text-primary hover:border-primary/40 transition"
                      >
                        {secretCopied ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] text-text-muted">
                      Issuer: <span className="text-text-secondary">{setup?.issuer ?? "—"}</span>{" "}
                      · Account: <span className="text-text-secondary">{setup?.account ?? user.email}</span>
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* — Right: OTP input — */}
            <div className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted mb-3">
                {enrolled ? "Your 6-digit code" : "Then enter the 6-digit code"}
              </div>

              <OtpCells
                length={CODE_LENGTH}
                value={code}
                onChange={setCode}
                disabled={busy || success}
                refs={inputRefs}
                state={success ? "success" : error ? "error" : "idle"}
              />

              <AnimatePresence>
                {error && !success && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mt-4 rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger"
                  >
                    {error}
                  </motion.div>
                )}
                {success && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-4 rounded-lg border border-success/40 bg-success-soft px-3 py-2 text-sm text-success inline-flex items-center gap-2"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    Verified · entering the control plane…
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                onClick={() => verify(code)}
                disabled={busy || success || code.length !== CODE_LENGTH}
                className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-10 font-semibold transition-all hover:bg-primary-deep hover:shadow-lg hover:shadow-primary/30 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ color: "#0B1220" }}
              >
                {busy ? "Verifying…" : "Continue"}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ─── OTP cells (6 boxes, auto-advance, paste-aware) ─── */

function OtpCells({
  length,
  value,
  onChange,
  disabled,
  refs,
  state,
}: {
  length: number;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  refs: React.MutableRefObject<(HTMLInputElement | null)[]>;
  state: "idle" | "error" | "success";
}) {
  const onCell = (idx: number, raw: string) => {
    const digit = raw.replace(/\D/g, "");
    if (!digit) return;
    // Paste-style: if multiple digits, fill across.
    const chars = (value + digit).slice(0, length).split("");
    const next = chars.join("");
    onChange(next);
    // focus next empty cell
    const focusIdx = Math.min(next.length, length - 1);
    refs.current[focusIdx]?.focus();
  };

  const onKey = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (value[idx]) {
        onChange(value.slice(0, idx) + value.slice(idx + 1));
      } else if (idx > 0) {
        const trimmed = value.slice(0, -1);
        onChange(trimmed);
        refs.current[idx - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < length - 1) {
      refs.current[idx + 1]?.focus();
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const txt = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!txt) return;
    e.preventDefault();
    onChange(txt);
    refs.current[Math.min(txt.length, length - 1)]?.focus();
  };

  const cellState =
    state === "success"
      ? "border-success/60 bg-success-soft text-success ring-2 ring-success/30"
      : state === "error"
        ? "border-danger/60 bg-danger-soft text-danger ring-2 ring-danger/20"
        : "border-border bg-bg-elevated text-text focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30";

  return (
    <div className="flex items-center gap-2">
      {Array.from({ length }).map((_, i) => {
        const ch = value[i] ?? "";
        return (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={ch}
            onChange={(e) => onCell(i, e.target.value)}
            onKeyDown={(e) => onKey(i, e)}
            onPaste={onPaste}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={1}
            disabled={disabled}
            autoFocus={i === 0}
            className={`h-14 w-14 rounded-none border-2 text-center text-2xl font-bold tabular-nums outline-none transition-all ${cellState}`}
          />
        );
      })}
    </div>
  );
}
