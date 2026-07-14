import type { UserRole } from "@/lib/api";

export type TabDef = { href: string; label: string; roles: UserRole[] };
export type GroupKey = "alerts" | "cases" | "subscribers" | "risk" | "admin" | "system";

const A: UserRole = "analyst";
const D: UserRole = "admin";
const C: UserRole = "compliance";

/**
 * Sub-tab groups. Each top-level sidebar "hub" opens to a page that shows these
 * tabs. Roles control which sub-tabs (and therefore which hub) a user sees.
 */
export const TAB_GROUPS: Record<GroupKey, { hubLabel: string; tabs: TabDef[] }> = {
  alerts: {
    hubLabel: "Alerts",
    // One un-categorized view: the full alerts list. A single tab makes the
    // sub-tab strip hide itself, so "Alerts" opens straight to the list.
    tabs: [{ href: "/alerts", label: "Alerts", roles: [A, D] }],
  },
  cases: {
    hubLabel: "Cases",
    tabs: [
      { href: "/cases", label: "Case Files", roles: [A, D, C] },
      { href: "/feedback", label: "Feedback & Learning", roles: [A, D] },
    ],
  },
  subscribers: {
    hubLabel: "Subscribers",
    tabs: [
      { href: "/users", label: "Lookup", roles: [A, D] },
      { href: "/profiles", label: "Behavioural Profiles", roles: [A, D] },
    ],
  },
  risk: {
    hubLabel: "Risk",
    tabs: [
      { href: "/model-performance", label: "Model Performance", roles: [D] },
      { href: "/risk-engine", label: "Risk Engine", roles: [D] },
      { href: "/rules", label: "Rules", roles: [D] },
    ],
  },
  admin: {
    hubLabel: "Manage Staff",
    tabs: [
      { href: "/admin-users", label: "Staff", roles: [D] },
      { href: "/roles", label: "Roles", roles: [D] },
    ],
  },
  system: {
    hubLabel: "System & Performance",
    tabs: [
      { href: "/operations", label: "Operations", roles: [A, D] },
      { href: "/operations/health", label: "Diagnostics", roles: [D] },
      { href: "/operations/logins", label: "Global Logins", roles: [D] },
      { href: "/operations/logs", label: "Audit Logs", roles: [D, C] },
    ],
  },
};

/**
 * Canonical route → allowed-roles map. This is the SINGLE source of truth for
 * who may open a page, used by both the sidebar (which links to render) and the
 * route guard in the admin layout (which pages may actually load).
 *
 * Each entry mirrors the backend `require_role` guard for the endpoints that
 * page calls — if the API would 403, the page must not be reachable. Hiding a
 * sidebar link is not a guard; without the layout check a user could simply
 * type the URL and land on a page that 403s into an empty shell.
 */
export const ROUTE_ROLES: { href: string; roles: UserRole[] }[] = [
  { href: "/dashboard", roles: [A, D] }, // period_summary/series, transactions => AnalystOrAdmin
  { href: "/alerts", roles: [A, D] }, // list_alerts => AnalystOrAdmin
  { href: "/my-alerts", roles: [A, D] },
  { href: "/anomalies", roles: [A, D] }, // list_anomalies => AnalystOrAdmin
  { href: "/transactions", roles: [A, D] }, // list_transactions => AnalystOrAdmin
  { href: "/cases", roles: [A, D, C] }, // cases => StaffAccess
  { href: "/feedback", roles: [A, D] },
  { href: "/users", roles: [A, D] }, // list_users => AnalystOrAdmin
  { href: "/approvals", roles: [D] }, // approve_user/reject_user => AdminOnly
  { href: "/profiles", roles: [A, D] },
  { href: "/analytics", roles: [D] },
  { href: "/reports", roles: [A, D, C] },
  { href: "/model-performance", roles: [D] },
  { href: "/risk-engine", roles: [D] },
  { href: "/risk-score", roles: [D] },
  { href: "/rules", roles: [D] },
  { href: "/admin-users", roles: [D] }, // create_user => AdminOnly
  { href: "/roles", roles: [D] },
  { href: "/operations/health", roles: [D] },
  { href: "/operations/logins", roles: [D] },
  { href: "/operations/logs", roles: [D, C] },
  { href: "/operations", roles: [A, D] }, // operations router => AnalystOrAdmin
  { href: "/my-performance", roles: [A] },
  { href: "/profile", roles: [A, D, C] },
];

/** Allowed roles for a path — longest matching prefix wins, so
 * /operations/logs resolves to its own rule rather than /operations. */
export function rolesForPath(pathname: string): UserRole[] | null {
  let best: { href: string; roles: UserRole[] } | null = null;
  for (const r of ROUTE_ROLES) {
    if (pathname === r.href || pathname.startsWith(`${r.href}/`)) {
      if (!best || r.href.length > best.href.length) best = r;
    }
  }
  return best ? best.roles : null;
}

/** May this role open this path? Unlisted paths are permitted (they carry no
 * privileged data); listed ones must name the role explicitly. */
export function canAccess(role: UserRole | null | undefined, pathname: string): boolean {
  if (!role) return false;
  const roles = rolesForPath(pathname);
  return roles ? roles.includes(role) : true;
}

/** Where a role should land after login. Dashboard is analyst/admin only;
 * compliance (read-only oversight) starts on Case Files. */
export function landingFor(role: UserRole | null | undefined): string {
  return role === "compliance" ? "/cases" : "/dashboard";
}

/** Which group (if any) the current path belongs to. */
export function groupForPath(pathname: string): GroupKey | null {
  for (const key of Object.keys(TAB_GROUPS) as GroupKey[]) {
    if (
      TAB_GROUPS[key].tabs.some(
        (t) => pathname === t.href || pathname.startsWith(`${t.href}/`),
      )
    ) {
      return key;
    }
  }
  return null;
}

/** The tabs in a group visible to a given role. */
export function visibleTabs(group: GroupKey, role: UserRole): TabDef[] {
  return TAB_GROUPS[group].tabs.filter((t) => t.roles.includes(role));
}
