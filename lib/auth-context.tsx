"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import { ApiError, auth, getToken, setToken, type TokenDTO, type UserDTO } from "./api";

const MFA_KEY = "safepay.admin.mfa_verified";
const MFA_ENROLLED_KEY = "safepay.admin.mfa_enrolled";

function readMfaVerified(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(MFA_KEY) === "1";
}
function writeMfaVerified(v: boolean) {
  if (typeof window === "undefined") return;
  if (v) window.localStorage.setItem(MFA_KEY, "1");
  else window.localStorage.removeItem(MFA_KEY);
}
function readMfaEnrolled(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(MFA_ENROLLED_KEY) === "1";
}
function writeMfaEnrolled(v: boolean) {
  if (typeof window === "undefined") return;
  if (v) window.localStorage.setItem(MFA_ENROLLED_KEY, "1");
  else window.localStorage.removeItem(MFA_ENROLLED_KEY);
}

type LoginResult = {
  mfa_required: boolean;
  mfa_enrolled: boolean;
};

type AuthState = {
  user: UserDTO | null;
  loading: boolean;
  mfaVerified: boolean;
  mfaEnrolled: boolean;
  /** Resolves to MFA status so the caller can decide where to navigate next */
  login: (email: string, password: string) => Promise<LoginResult>;
  /** Promote token + record MFA verification (called by /2fa page on success) */
  applyMfa: (tok: { access_token: string }, enrolled: boolean) => void;
  signOut: () => void;
  updateUser: (u: UserDTO) => void;
  disableMfa: () => void;
};

const AuthCtx = createContext<AuthState>({
  user: null,
  loading: true,
  mfaVerified: false,
  mfaEnrolled: false,
  login: async () => {
    throw new Error("not initialised");
  },
  applyMfa: () => {},
  signOut: () => {},
  updateUser: () => {},
  disableMfa: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [mfaVerified, setMfaVerified] = useState(false);
  const [mfaEnrolled, setMfaEnrolled] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    auth.me()
      .then((u) => {
        if (cancelled) return;
        if (u.role === "user") {
          // mobile-only role — don't admit to the web
          setToken(null);
          setUser(null);
          writeMfaVerified(false);
        } else {
          setUser(u);
          setMfaVerified(readMfaVerified());
          setMfaEnrolled(readMfaEnrolled());
        }
      })
      .catch(() => {
        if (!cancelled) {
          setToken(null);
          setUser(null);
          writeMfaVerified(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    const result: TokenDTO = await auth.login(email.trim(), password);
    if (result.user.role === "user") {
      throw new ApiError(
        "This account doesn't have web access. Use the mobile app instead.",
        403,
        null,
      );
    }
    setToken(result.access_token);
    setUser(result.user);
    setMfaVerified(result.mfa_verified);
    setMfaEnrolled(result.mfa_enrolled);
    writeMfaVerified(result.mfa_verified);
    writeMfaEnrolled(result.mfa_enrolled);
    return { mfa_required: result.mfa_required, mfa_enrolled: result.mfa_enrolled };
  }, []);

  const applyMfa = useCallback((tok: { access_token: string }, enrolled: boolean) => {
    setToken(tok.access_token);
    setMfaVerified(true);
    setMfaEnrolled(enrolled);
    writeMfaVerified(true);
    writeMfaEnrolled(enrolled);
  }, []);

  const updateUser = useCallback((u: UserDTO) => {
    setUser(u);
  }, []);

  const disableMfa = useCallback(() => {
    setMfaEnrolled(false);
    writeMfaEnrolled(false);
  }, []);

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    setMfaVerified(false);
    writeMfaVerified(false);
    // Keep mfa_enrolled — returning user skips QR setup next time
    router.replace("/login");
  }, [router]);

  const value = useMemo<AuthState>(
    () => ({ user, loading, mfaVerified, mfaEnrolled, login, applyMfa, signOut, updateUser, disableMfa }),
    [user, loading, mfaVerified, mfaEnrolled, login, applyMfa, signOut, updateUser, disableMfa],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  return useContext(AuthCtx);
}
