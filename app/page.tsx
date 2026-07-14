"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";

import { useAuth } from "@/lib/auth-context";
import { landingFor } from "@/lib/nav-config";

export default function RootRedirect() {
  const router = useRouter();
  const { user, loading, mfaVerified } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login");
    else if (!mfaVerified) router.replace("/2fa");
    else router.replace(landingFor(user.role));
  }, [loading, user, mfaVerified, router]);

  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden">
      <div className="bg-mesh-1 pointer-events-none absolute inset-0 -z-10" aria-hidden />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center gap-5"
      >
        <div className="relative grid h-20 w-20 place-items-center">
          {/* expanding cyan ring 1 */}
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-2xl border border-primary/50"
            animate={{
              scale: [1, 1.35, 1.35],
              opacity: [0.6, 0, 0],
            }}
            transition={{
              duration: 1.8,
              repeat: Infinity,
              ease: "easeOut",
            }}
          />
          {/* expanding cyan ring 2 (offset) */}
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-2xl border border-primary/40"
            animate={{
              scale: [1, 1.35, 1.35],
              opacity: [0.6, 0, 0],
            }}
            transition={{
              duration: 1.8,
              repeat: Infinity,
              ease: "easeOut",
              delay: 0.9,
            }}
          />
          {/* solid shield surface */}
          <motion.div
            className="relative grid h-16 w-16 place-items-center rounded-2xl border border-primary/30 bg-primary-soft shadow-soft"
            animate={{
              boxShadow: [
                "0 0 0 0 rgba(6,182,212,0.0)",
                "0 0 0 10px rgba(6,182,212,0.18)",
                "0 0 0 0 rgba(6,182,212,0.0)",
              ],
            }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          >
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M12 2L4 5v7c0 5 3.5 9.4 8 10 4.5-.6 8-5 8-10V5l-8-3z"
                stroke="#06B6D4"
                strokeWidth="2"
                strokeLinejoin="round"
                fill="rgba(6,182,212,0.22)"
              />
              <motion.path
                d="M8.5 12l2.5 2.5L16 9"
                stroke="#06B6D4"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.7, delay: 0.15, ease: "easeOut" }}
              />
            </svg>
          </motion.div>
        </div>

        <div className="flex flex-col items-center gap-1">
          <span className="text-sm font-semibold text-text tracking-tight">
            SafePayAI
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-text-muted">
            Securing your session
          </span>
        </div>

        {/* shimmer bar */}
        <div className="relative h-[3px] w-32 overflow-hidden rounded-full bg-border">
          <motion.span
            aria-hidden
            className="absolute inset-y-0 left-0 w-1/3 rounded-full"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(6,182,212,0.9), transparent)",
            }}
            animate={{ x: ["-100%", "300%"] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </motion.div>
    </div>
  );
}
