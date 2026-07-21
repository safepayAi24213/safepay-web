// Shared case display constants — used by the cases list and the case-detail
// page so status/priority styling and the workflow transitions stay in sync.

import type { CasePriority, CaseStatus } from "@/lib/cases-api";

export const STATUSES: CaseStatus[] = ["open", "under_review", "escalated", "closed"];
export const PRIORITIES: CasePriority[] = ["low", "medium", "high", "critical"];

export const STATUS_LABEL: Record<CaseStatus, string> = {
  open: "Open",
  under_review: "Under review",
  escalated: "Escalated",
  closed: "Closed",
};

export const STATUS_TONE: Record<CaseStatus, "primary" | "warning" | "danger" | "success"> = {
  open: "primary",
  under_review: "warning",
  escalated: "danger",
  closed: "success",
};

export const STATUS_DOT: Record<CaseStatus, string> = {
  open: "#06B6D4",
  under_review: "#F59E0B",
  escalated: "#EF4444",
  closed: "#10B981",
};

export const PRIORITY_TONE: Record<CasePriority, "muted" | "primary" | "warning" | "critical"> = {
  low: "muted",
  medium: "primary",
  high: "warning",
  critical: "critical",
};

// Allowed forward transitions per status (drives the workflow buttons).
export const TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  open: ["under_review", "escalated", "closed"],
  under_review: ["escalated", "closed"],
  escalated: ["closed"],
  closed: ["open"],
};

export const TRANSITION_LABEL: Record<CaseStatus, string> = {
  open: "Reopen",
  under_review: "Start review",
  escalated: "Escalate",
  closed: "Close case",
};
