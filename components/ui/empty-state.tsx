import type { ReactNode } from "react";

export type EmptyStateProps = {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
};

/**
 * Centered empty-state block. Used inside cards or tables when there's
 * nothing to show. Keep the title to one line and the description muted.
 *
 * Example:
 *   <EmptyState
 *     icon={<MyIcon />}
 *     title="No alerts yet"
 *     description="As soon as we flag a risky transaction it shows up here."
 *     action={<button className="…">Refresh</button>}
 *   />
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center px-6 py-12 ${className}`}
    >
      {icon && (
        <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-surface text-text-muted border border-border">
          {icon}
        </div>
      )}
      <div className="text-sm font-semibold text-text">{title}</div>
      {description && (
        <div className="mt-1 text-xs text-text-muted max-w-sm">{description}</div>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
