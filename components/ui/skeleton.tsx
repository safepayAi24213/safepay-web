export type SkeletonProps = {
  className?: string;
  /** When provided, renders `lines` stacked blocks of the same className. */
  lines?: number;
};

/**
 * Pulse-animated translucent block.
 *
 * Example:
 *   <Skeleton className="h-4 w-32 rounded" />
 *   <Skeleton lines={3} className="h-3 rounded" />
 */
export function Skeleton({ className = "", lines = 1 }: SkeletonProps) {
  if (lines > 1) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: lines }).map((_, i) => (
          <div
            key={i}
            className={`skeleton-pulse bg-white/[0.06] ${className}`}
            style={i === lines - 1 ? { width: "70%" } : undefined}
          />
        ))}
      </div>
    );
  }
  return <div className={`skeleton-pulse bg-white/[0.06] ${className}`} />;
}
