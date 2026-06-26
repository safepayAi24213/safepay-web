"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { UserRole } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { groupForPath, visibleTabs } from "@/lib/nav-config";

/**
 * Section sub-tabs. Auto-detects which group the current page belongs to and
 * renders the role-filtered tab strip. Renders nothing when the page isn't in a
 * group or the user can only see one tab. Mounted once in the (admin) layout.
 */
export function SubTabs() {
  const pathname = usePathname();
  const { user } = useAuth();
  const role = (user?.role ?? "admin") as UserRole;

  const group = groupForPath(pathname);
  if (!group) return null;
  const tabs = visibleTabs(group, role);
  if (tabs.length <= 1) return null;

  return (
    <div className="mb-6 flex items-center gap-1 border-b border-border overflow-x-auto">
      {tabs.map((t) => {
        const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`relative whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors ${
              active ? "text-text" : "text-text-secondary hover:text-text"
            }`}
          >
            {t.label}
            {active && (
              <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-primary" />
            )}
          </Link>
        );
      })}
    </div>
  );
}
