import type { UserRole } from "@/lib/api";

export type TabDef = { href: string; label: string; roles: UserRole[] };
export type GroupKey = "alerts" | "cases" | "subscribers" | "risk" | "admin";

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
    tabs: [
      { href: "/my-alerts", label: "My Alerts", roles: [A, D] },
      { href: "/alerts", label: "All Alerts", roles: [D, C] },
      { href: "/risk-score", label: "Risk Explanation", roles: [A, D, C] },
      { href: "/anomalies", label: "Anomalies", roles: [A, D, C] },
    ],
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
      { href: "/users", label: "Lookup", roles: [A, D, C] },
      { href: "/profiles", label: "Behavioural Profiles", roles: [A, D, C] },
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
    hubLabel: "Admin",
    tabs: [
      { href: "/approvals", label: "Approvals", roles: [D] },
      { href: "/admin-users", label: "Users", roles: [D] },
      { href: "/roles", label: "Roles", roles: [D] },
      { href: "/settings", label: "System", roles: [D] },
      { href: "/security", label: "Security", roles: [D] },
      { href: "/operations", label: "Operations", roles: [A, D] },
      { href: "/login-events", label: "Login Events", roles: [D, C] },
      { href: "/audit", label: "Audit Logs", roles: [D, C] },
    ],
  },
};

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
