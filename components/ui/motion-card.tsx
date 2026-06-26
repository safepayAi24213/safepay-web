"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import type { ReactNode } from "react";

export type MotionCardProps = Omit<HTMLMotionProps<"div">, "children"> & {
  children: ReactNode;
  className?: string;
  /** Stagger offset for ordered grids. Multiplied by 0.04s. */
  index?: number;
  /** Disable the hover lift. Default true. */
  interactive?: boolean;
};

/**
 * Card wrapper with a fade+rise entrance and a small hover lift.
 * Uses the same visual surface as <Card /> from page-header.tsx.
 *
 * Example:
 *   <MotionCard index={0} className="p-5">…</MotionCard>
 */
export function MotionCard({
  children,
  className = "",
  index = 0,
  interactive = true,
  ...rest
}: MotionCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: "spring",
        stiffness: 220,
        damping: 22,
        mass: 0.8,
        delay: Math.min(0.3, index * 0.04),
      }}
      whileHover={interactive ? { y: -2 } : undefined}
      className={`rounded-xl border border-border bg-surface-elevated/60 backdrop-blur shadow-soft ${className}`}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
