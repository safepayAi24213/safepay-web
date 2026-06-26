"use client";

import { useEffect, useRef, useState } from "react";

export type CountUpProps = {
  value: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
  /** Group with commas (default true). Set false for raw numbers. */
  grouping?: boolean;
};

/**
 * Animates a numeric value from its previous render value (or 0) to the new one.
 * Uses requestAnimationFrame and ease-out cubic.
 *
 * Example:
 *   <CountUp value={overview.kpis.users_total} suffix=" users" />
 */
export function CountUp({
  value,
  duration = 800,
  prefix = "",
  suffix = "",
  decimals = 0,
  className,
  grouping = true,
}: CountUpProps) {
  const [display, setDisplay] = useState<number>(value);
  const rafRef = useRef<number | null>(null);
  const fromRef = useRef<number>(value);
  const lastValueRef = useRef<number>(value);

  useEffect(() => {
    if (lastValueRef.current === value) return;
    fromRef.current = lastValueRef.current;
    lastValueRef.current = value;

    const start = performance.now();
    const from = fromRef.current;
    const delta = value - from;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / Math.max(1, duration));
      // ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + delta * eased);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setDisplay(value);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, [value, duration]);

  const formatter =
    grouping
      ? new Intl.NumberFormat("en-US", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : null;

  const text = formatter
    ? formatter.format(display)
    : display.toFixed(decimals);

  return (
    <span className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {prefix}
      {text}
      {suffix}
    </span>
  );
}
