"use client";

import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type PageTransitionProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Cross-fades + slides in the page on route change. Place inside the admin
 * layout around children.
 *
 * Example:
 *   <PageTransition>{children}</PageTransition>
 */
export function PageTransition({ children, className = "" }: PageTransitionProps) {
  const pathname = usePathname();
  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.32,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
