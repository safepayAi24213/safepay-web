"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

import { CountUp } from "./count-up";
import { Sparkline } from "./sparkline";

export type StatCardTone =
  | "primary"
  | "success"
  | "danger"
  | "warning"
  | "ai"
  | "muted";

export type StatCardProps = {
  label: string;
  value: number | string;
  hint?: ReactNode;
  tone?: StatCardTone;
  icon?: ReactNode;
  sparkline?: number[];
  /** Animate entrance + count-up. Default true. */
  animate?: boolean;
  /** Order in a row for staggered entrance. */
  index?: number;
  /** Optional prefix/suffix for numeric values (e.g. " RWF"). */
  prefix?: string;
  suffix?: string;
  className?: string;
};

const TONE_TEXT: Record<StatCardTone, string> = {
  primary: "text-primary",
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
  ai: "text-ai",
  muted: "text-text",
};

const TONE_CHIP: Record<StatCardTone, string> = {
  primary: "bg-primary-soft text-primary border-primary/30",
  success: "bg-success-soft text-success border-success/30",
  danger: "bg-danger-soft text-danger border-danger/30",
  warning: "bg-warning-soft text-warning border-warning/30",
  ai: "bg-ai-soft text-ai border-ai/30",
  muted: "bg-surface text-text-muted border-border",
};

/**
 * KPI tile. Numeric values tick up; string values render as-is.
 *
 * Example:
 *   <StatCard
 *     label="Pending alerts"
 *     value={overview.kpis.alerts_pending}
 *     hint={`${overview.kpis.alerts_total} all-time`}
 *     tone="warning"
 *     sparkline={trend.map(p => p.alerts)}
 *   />
 */
export function StatCard({
  label,
  value,
  hint,
  tone = "muted",
  icon,
  sparkline,
  animate = true,
  index = 0,
  prefix,
  suffix,
  className = "",
}: StatCardProps) {
  const isNumeric = typeof value === "number" && Number.isFinite(value);

  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${TONE_CHIP[tone]}`}
        >
          {icon && <span className="grid place-items-center">{icon}</span>}
          {label}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div
          className={`num-tabular text-[28px] leading-none font-extrabold ${TONE_TEXT[tone]}`}
        >
          {isNumeric ? (
            animate ? (
              <CountUp
                value={value as number}
                prefix={prefix}
                suffix={suffix}
              />
            ) : (
              <span>
                {prefix}
                {(value as number).toLocaleString("en-US")}
                {suffix}
              </span>
            )
          ) : (
            <span>
              {prefix}
              {value}
              {suffix}
            </span>
          )}
        </div>
        {sparkline && sparkline.length > 0 && (
          <Sparkline
            data={sparkline}
            width={64}
            height={22}
            color={`var(--${tone === "muted" ? "primary" : tone})`}
          />
        )}
      </div>

      {hint && (
        <div className="mt-2 text-xs text-text-muted leading-snug">{hint}</div>
      )}
    </>
  );

  if (!animate) {
    return (
      <div
        className={`rounded-xl border border-border bg-surface-elevated/60 backdrop-blur p-5 shadow-soft ${className}`}
      >
        {inner}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: "spring",
        stiffness: 220,
        damping: 22,
        mass: 0.8,
        delay: Math.min(0.3, index * 0.05),
      }}
      whileHover={{ y: -2 }}
      className={`rounded-xl border border-border bg-surface-elevated/60 backdrop-blur p-5 shadow-soft ${className}`}
    >
      {inner}
    </motion.div>
  );
}
