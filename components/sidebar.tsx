"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { API_BASE_URL, type UserRole } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { type GroupKey, visibleTabs } from "@/lib/nav-config";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  /** Roles that can see this item (used for standalone items without a group). */
  roles: UserRole[];
  /** If set, this is a "hub" that opens to a page with these sub-tabs. */
  group?: GroupKey;
};

const A: UserRole = "analyst";
const D: UserRole = "admin";
const C: UserRole = "compliance";

// Consolidated, single flat list. Group hubs (Alerts, Cases, Subscribers, Risk,
// Admin) open to a page that shows their sub-tabs — see lib/nav-config.ts.
const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: <DashIcon />, roles: [A, D, C] },
  { href: "/alerts", label: "Alerts", icon: <BellIcon />, roles: [A, D, C], group: "alerts" },
  { href: "/cases", label: "Cases", icon: <FolderIcon />, roles: [A, D, C], group: "cases" },
  { href: "/users", label: "Subscribers", icon: <SearchIcon />, roles: [A, D, C], group: "subscribers" },
  { href: "/risk-engine", label: "Risk", icon: <ModelIcon />, roles: [D], group: "risk" },
  { href: "/analytics", label: "Analytics", icon: <ChartIcon />, roles: [D, C] },
  { href: "/reports", label: "Reports", icon: <ReportIcon />, roles: [A, D, C] },
  { href: "/admin-users", label: "Admin", icon: <SettingsIcon />, roles: [A, D, C], group: "admin" },
  { href: "/my-performance", label: "My Performance", icon: <TrophyIcon />, roles: [A, D] },
  { href: "/profile", label: "Profile & Password", icon: <ProfileIcon />, roles: [A, D, C] },
];

type ApiStatus = "ok" | "offline" | "unknown";

function useApiStatus(intervalMs: number = 12_000) {
  const [status, setStatus] = useState<ApiStatus>("unknown");
  const [latency, setLatency] = useState<number | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const ping = async () => {
      const started = performance.now();
      try {
        const ac = new AbortController();
        const timeout = setTimeout(() => ac.abort(), 4000);
        const res = await fetch(`${API_BASE_URL}/health`, {
          method: "GET",
          cache: "no-store",
          signal: ac.signal,
        });
        clearTimeout(timeout);
        if (!aliveRef.current) return;
        const elapsed = Math.round(performance.now() - started);
        setLatency(elapsed);
        setStatus(res.ok ? "ok" : "offline");
      } catch {
        if (!aliveRef.current) return;
        setLatency(null);
        setStatus("offline");
      } finally {
        if (aliveRef.current) {
          timer = setTimeout(ping, intervalMs);
        }
      }
    };

    void ping();
    return () => {
      aliveRef.current = false;
      if (timer) clearTimeout(timer);
    };
  }, [intervalMs]);

  return { status, latency };
}

export function Sidebar() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const { status, latency } = useApiStatus();

  // Filter nav items by current user role. If role is null (e.g. before
  // hydration) we show admin-only as a sensible default.
  const role = (user?.role ?? "admin") as UserRole;
  // A hub is visible if the role can see at least one of its sub-tabs;
  // a standalone item is visible if the role is in its `roles`.
  const visibleNav = useMemo(() => {
    return NAV.filter((it) =>
      it.group ? visibleTabs(it.group, role).length > 0 : it.roles.includes(role),
    );
  }, [role]);

  return (
    <aside className="hidden lg:flex sticky top-0 h-screen w-64 shrink-0 flex-col border-r border-border bg-bg-elevated/60 backdrop-blur z-30">
      <div className="px-5 py-5 border-b border-border">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary-soft border border-primary/30">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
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
            <div className="font-bold text-text">SafePayAI</div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-primary capitalize">
              {role}
            </div>
          </div>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-0.5">
        {visibleNav.map((item) => {
          // For hubs, route to the first sub-tab the user can see, and stay
          // active across any of the group's sub-pages.
          const subTabs = item.group ? visibleTabs(item.group, role) : [];
          const href = item.group ? (subTabs[0]?.href ?? item.href) : item.href;
          const active = item.group
            ? subTabs.some((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={href}
              className={`group relative flex items-center gap-3 rounded-md pl-3 pr-3 py-1.5 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-primary/10 text-text"
                  : "text-text-secondary hover:bg-surface hover:text-text"
              }`}
            >
              {active && (
                <span
                  aria-hidden
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-primary"
                />
              )}
              <span
                className={`grid place-items-center transition-colors ${
                  active
                    ? "text-primary"
                    : "text-text-muted group-hover:text-text-secondary"
                }`}
              >
                {item.icon}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="px-3 py-3 border-t border-border space-y-2">
        <StatusPill status={status} latency={latency} />

        <div className="flex items-center gap-2.5 px-2 py-2">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-secondary/30 text-secondary text-sm font-bold border border-secondary/40">
            {(user?.full_name || "?").slice(0, 1).toUpperCase()}
          </div>
          <div className="flex-1 leading-tight overflow-hidden">
            <div className="text-sm font-semibold text-text truncate">
              {user?.full_name ?? "—"}
            </div>
            <div className="text-[11px] text-text-muted uppercase tracking-wider">
              {user?.role ?? "—"}
            </div>
          </div>
        </div>
        <button
          onClick={signOut}
          className="mt-1 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-secondary hover:bg-danger-soft hover:text-danger hover:border-danger/40 transition"
        >
          <SignOutIcon /> Sign out
        </button>
      </div>
    </aside>
  );
}

function StatusPill({
  status,
  latency,
}: {
  status: ApiStatus;
  latency: number | null;
}) {
  const tone =
    status === "ok"
      ? {
          dot: "bg-success",
          ring: "ring-success/40",
          text: "text-success",
          chip: "bg-success-soft border-success/30",
          label: "API online",
        }
      : status === "offline"
        ? {
            dot: "bg-danger",
            ring: "ring-danger/40",
            text: "text-danger",
            chip: "bg-danger-soft border-danger/30",
            label: "API offline",
          }
        : {
            dot: "bg-text-muted",
            ring: "ring-white/10",
            text: "text-text-muted",
            chip: "bg-surface border-border",
            label: "Checking…",
          };

  return (
    <div
      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-semibold ${tone.chip}`}
    >
      <span className="relative grid place-items-center">
        {status === "ok" && (
          <span
            className={`absolute inline-flex h-2 w-2 rounded-full ${tone.dot} opacity-60 animate-ping`}
          />
        )}
        <span className={`inline-block h-2 w-2 rounded-full ${tone.dot} ring-2 ${tone.ring}`} />
      </span>
      <span className={`uppercase tracking-wider ${tone.text}`}>{tone.label}</span>
      <span className="ml-auto num-tabular text-text-muted">
        {status === "ok" && latency != null ? `${latency}ms` : ""}
      </span>
    </div>
  );
}

/* ───────────────────────────── icons ───────────────────────────── */

const baseIcon = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function DashIcon() {
  return (
    <svg {...baseIcon}>
      <rect x="3" y="3" width="7" height="9" />
      <rect x="14" y="3" width="7" height="5" />
      <rect x="14" y="12" width="7" height="9" />
      <rect x="3" y="16" width="7" height="5" />
    </svg>
  );
}
function BellIcon() {
  return (
    <svg {...baseIcon}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
function FolderIcon() {
  return (
    <svg {...baseIcon}>
      <path d="M4 4h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
      <line x1="3" y1="12" x2="21" y2="12" />
    </svg>
  );
}
function SearchIcon() {
  return (
    <svg {...baseIcon}>
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}
function ReportIcon() {
  return (
    <svg {...baseIcon}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  );
}
function ModelIcon() {
  return (
    <svg {...baseIcon}>
      <circle cx="12" cy="12" r="2" />
      <circle cx="5" cy="6" r="1.5" />
      <circle cx="19" cy="6" r="1.5" />
      <circle cx="5" cy="18" r="1.5" />
      <circle cx="19" cy="18" r="1.5" />
      <line x1="6.5" y1="7" x2="10.5" y2="11" />
      <line x1="17.5" y1="7" x2="13.5" y2="11" />
      <line x1="6.5" y1="17" x2="10.5" y2="13" />
      <line x1="17.5" y1="17" x2="13.5" y2="13" />
    </svg>
  );
}
function ChartIcon() {
  return (
    <svg {...baseIcon}>
      <path d="M3 3v18h18" />
      <path d="M7 14l4-4 4 4 5-7" />
    </svg>
  );
}
function SettingsIcon() {
  return (
    <svg {...baseIcon}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06A2 2 0 1 1 4.27 16.96l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06A2 2 0 1 1 7.04 4.27l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06A2 2 0 1 1 19.73 7.04l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
function TrophyIcon() {
  return (
    <svg {...baseIcon}>
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M5 7H3a2 2 0 0 0 0 4h2" />
      <path d="M19 7h2a2 2 0 0 1 0 4h-2" />
    </svg>
  );
}
function ProfileIcon() {
  return (
    <svg {...baseIcon}>
      <circle cx="12" cy="9" r="3.5" />
      <path d="M5 21a7 7 0 0 1 14 0" />
    </svg>
  );
}
function SignOutIcon() {
  return (
    <svg {...baseIcon} width="14" height="14">
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}
