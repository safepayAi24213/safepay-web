import type { ReactNode } from "react";

import { PageHeader } from "@/components/page-header";

/**
 * Lightweight placeholder used for nav items whose feature work isn't done
 * yet. Renders a normal PageHeader plus a calm "coming soon" card listing
 * the planned capabilities — so the route works, the breadcrumb is correct,
 * and the user knows what to expect.
 */
export function ComingSoon({
  title,
  subtitle,
  icon,
  bullets,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  bullets?: string[];
}) {
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />

      <div className="rounded-xl border border-border bg-surface-elevated/60 backdrop-blur p-10 max-w-2xl">
        <div className="flex items-start gap-4">
          {icon && (
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary-soft border border-primary/30 text-primary shrink-0">
              {icon}
            </div>
          )}
          <div className="flex-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              Coming soon
            </div>
            <h2 className="mt-2 text-xl font-bold text-text">{title}</h2>
            {subtitle && (
              <p className="mt-1.5 text-sm text-text-secondary">{subtitle}</p>
            )}

            {bullets && bullets.length > 0 && (
              <ul className="mt-5 space-y-2.5">
                {bullets.map((b) => (
                  <li
                    key={b}
                    className="flex items-start gap-2.5 text-sm text-text-secondary"
                  >
                    <span className="mt-1.5 block h-1 w-1 rounded-full bg-primary/60 shrink-0" />
                    {b}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
