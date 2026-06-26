import type { ReactNode } from "react";

type Tone =
  | "primary"
  | "ai"
  | "success"
  | "warning"
  | "danger"
  | "critical"
  | "muted";

const TONE_CLS: Record<Tone, string> = {
  primary: "bg-primary-soft text-primary border-primary/30",
  ai: "bg-ai-soft text-ai border-ai/30",
  success: "bg-success-soft text-success border-success/30",
  warning: "bg-warning-soft text-warning border-warning/30",
  danger: "bg-danger-soft text-danger border-danger/30",
  critical: "bg-critical-soft text-critical border-critical/40",
  muted: "bg-surface text-text-muted border-border",
};

export function Badge({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${TONE_CLS[tone]}`}
    >
      {children}
    </span>
  );
}

const RISK_TONE: Record<string, Tone> = {
  low: "success",
  medium: "warning",
  high: "danger",
  blocked: "critical",
};

export function RiskBadge({ level }: { level: string | null | undefined }) {
  if (!level) return <Badge tone="muted">—</Badge>;
  return <Badge tone={RISK_TONE[level] ?? "muted"}>{level}</Badge>;
}

const STATUS_TONE: Record<string, Tone> = {
  completed: "success",
  pending: "warning",
  failed: "danger",
  blocked: "critical",
  queued: "muted",
  auto_blocked: "critical",
  confirmed: "primary",
  reported: "danger",
  success: "success",
  failure: "danger",
};

export function StatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <Badge tone="muted">—</Badge>;
  return <Badge tone={STATUS_TONE[status] ?? "muted"}>{status}</Badge>;
}
