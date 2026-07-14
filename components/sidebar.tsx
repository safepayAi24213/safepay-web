"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { admin, cases, type UserRole } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { canAccess, landingFor, type GroupKey, visibleTabs } from "@/lib/nav-config";

type Section = "MONITOR" | "INSIGHTS" | "MANAGE" | "ACCOUNT";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  section: Section;
  /** Roles that can see this item (used for standalone items without a group). */
  roles: UserRole[];
  /** If set, this is a "hub" that opens to a page with these sub-tabs. */
  group?: GroupKey;
  /** Optional key for a live count badge. */
  badge?: "alerts" | "cases";
};

const SECTIONS: Section[] = ["MONITOR", "INSIGHTS", "MANAGE", "ACCOUNT"];

const A: UserRole = "analyst";
const D: UserRole = "admin";
const C: UserRole = "compliance";

// Consolidated, single flat list. Group hubs (Alerts, Cases, Subscribers, Risk,
// Admin) open to a page that shows their sub-tabs — see lib/nav-config.ts.
const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: <DashIcon />, section: "MONITOR", roles: [A, D] },
  { href: "/alerts", label: "Alerts", icon: <BellIcon />, section: "MONITOR", roles: [A, D, C], group: "alerts", badge: "alerts" },
  { href: "/cases", label: "Cases", icon: <FolderIcon />, section: "MONITOR", roles: [A, D, C], group: "cases", badge: "cases" },
  { href: "/users", label: "Subscribers", icon: <SearchIcon />, section: "MONITOR", roles: [A, D, C], group: "subscribers" },
  { href: "/analytics", label: "Analytics", icon: <ChartIcon />, section: "INSIGHTS", roles: [D] },
  { href: "/reports", label: "Reports", icon: <ReportIcon />, section: "INSIGHTS", roles: [A, D, C] },
  { href: "/risk-engine", label: "Risk", icon: <ModelIcon />, section: "MANAGE", roles: [D], group: "risk" },
  { href: "/admin-users", label: "Manage Staff", icon: <UsersIcon />, section: "MANAGE", roles: [A, D, C], group: "admin" },
  { href: "/operations", label: "System & Performance", icon: <SettingsIcon />, section: "MANAGE", roles: [D], group: "system" },
  { href: "/my-performance", label: "My Performance", icon: <TrophyIcon />, section: "ACCOUNT", roles: [A] },
  { href: "/profile", label: "Profile & Password", icon: <ProfileIcon />, section: "ACCOUNT", roles: [A, D, C] },
];

/** Live counts for the Alerts / Cases badges. Fails silently (e.g. compliance
 * can't call /overview) — a missing count just hides the badge. */
function useBadgeCounts() {
  const [counts, setCounts] = useState<{ alerts: number; cases: number }>({ alerts: 0, cases: 0 });

  useEffect(() => {
    let alive = true;
    admin
      .overview()
      .then((r) => alive && setCounts((c) => ({ ...c, alerts: r.kpis.alerts_pending })))
      .catch(() => {});
    cases
      .list({ limit: 1 })
      .then((r) => {
        if (!alive) return;
        const bs = r.by_status;
        const active = (bs.open ?? 0) + (bs.under_review ?? 0) + (bs.escalated ?? 0);
        setCounts((c) => ({ ...c, cases: active }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return counts;
}

export function Sidebar() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const badgeCounts = useBadgeCounts();

  // Filter nav items by current user role. If role is null (e.g. before
  // hydration) we show admin-only as a sensible default.
  const role = (user?.role ?? "admin") as UserRole;
  // A hub is visible if the role can see at least one of its sub-tabs; a
  // standalone item is visible if the role may actually open its route.
  // Visibility is derived from ROUTE_ROLES (the same map the layout guard
  // uses), so a link can never be shown for a page the guard would bounce.
  const visibleNav = useMemo(() => {
    return NAV.filter((it) =>
      it.group ? visibleTabs(it.group, role).length > 0 : canAccess(role, it.href),
    );
  }, [role]);

  return (
    <aside className="hidden lg:flex sticky top-0 h-screen w-64 shrink-0 flex-col border-r border-border bg-bg-elevated/60 backdrop-blur z-30 font-ui">
      <div className="px-5 py-5 border-b border-border">
        {/* Role-aware "home": compliance has no dashboard, so send each role to
            the landing page they can actually open. */}
        <Link href={landingFor(role)} className="flex flex-col items-start gap-1.5">
          {/* Official logo (full-colour wordmark). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/splashlogo.png"
            alt="SafePayAI"
            className="h-11 w-auto max-w-[180px] object-contain object-left select-none"
          />
          <span className="pl-0.5 text-[10px] font-semibold uppercase tracking-widest text-primary">
            {role}
          </span>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-1">
        {SECTIONS.map((section) => {
          const items = visibleNav.filter((it) => it.section === section);
          if (items.length === 0) return null;
          return (
            <div key={section} className="flex flex-col gap-1">
              <div className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-widest text-text-muted/70">
                {section}
              </div>
              {items.map((item) => {
                // For hubs, route to the first sub-tab the user can see, and stay
                // active across any of the group's sub-pages.
                const subTabs = item.group ? visibleTabs(item.group, role) : [];
                const href = item.group ? (subTabs[0]?.href ?? item.href) : item.href;
                const active = item.group
                  ? subTabs.some((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
                const count = item.badge ? badgeCounts[item.badge] : 0;
                return (
                  <Link
                    key={item.href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex items-center gap-3 rounded-xl py-2 pl-3 pr-3 text-sm transition-all duration-150 ${
                      active
                        ? "bg-primary/10 font-semibold text-text shadow-sm ring-1 ring-inset ring-primary/20"
                        : "font-medium text-text-secondary hover:bg-surface/70 hover:text-text"
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${
                        active
                          ? "bg-primary/15 text-primary"
                          : "text-text-muted group-hover:bg-surface group-hover:text-text-secondary"
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span className="flex-1 truncate">{item.label}</span>
                    {count > 0 && (
                      <span
                        className={`grid h-5 min-w-[20px] shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold ${
                          active ? "bg-primary text-[#0B1220]" : "bg-primary/15 text-primary"
                        }`}
                      >
                        {count > 9 ? "9+" : count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="px-3 py-3 border-t border-border space-y-2">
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
function UsersIcon() {
  return (
    <svg {...baseIcon}>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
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
