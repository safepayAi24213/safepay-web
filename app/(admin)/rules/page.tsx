"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime, formatRelative } from "@/lib/api";
import {
  rules,
  type DetectionRuleDTO,
  type RuleAction,
  type RuleCategory,
  type RuleCreatePayload,
} from "@/lib/rules-api";

const CATEGORIES: { value: RuleCategory; label: string }[] = [
  { value: "amount", label: "Amount" },
  { value: "velocity", label: "Velocity" },
  { value: "location", label: "Location" },
  { value: "time", label: "Time" },
  { value: "other", label: "Other" },
];

const ACTIONS: RuleAction[] = ["allow", "flag", "block"];

const CATEGORY_TONES: Record<string, "primary" | "ai" | "secondary" | "warning" | "muted"> = {
  amount: "primary",
  velocity: "ai",
  location: "secondary",
  time: "warning",
  other: "muted",
};

function actionBadge(action: string) {
  if (action === "block") return <Badge tone="critical">{action}</Badge>;
  if (action === "flag") return <Badge tone="warning">{action}</Badge>;
  if (action === "allow") return <Badge tone="success">{action}</Badge>;
  return <Badge tone="muted">{action}</Badge>;
}

function categoryBadge(category: string) {
  const tone = CATEGORY_TONES[category];
  if (tone === "secondary") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-secondary/30 bg-secondary-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
        {category}
      </span>
    );
  }
  return <Badge tone={tone ?? "muted"}>{category}</Badge>;
}

// ─── Expression sandbox evaluator ──────────────────────────────────────────
type SandboxContext = {
  amount: number;
  kind: "send" | "bill";
  recipient_phone: string;
  txn_count_last_hour: number;
  hour_of_day: number;
};

type SandboxOutcome =
  | { ok: true; result: boolean }
  | { ok: false; error: string };

function evaluateExpression(
  expr: string,
  ctx: SandboxContext,
): SandboxOutcome {
  if (!expr.trim()) return { ok: false, error: "Empty expression" };

  let js = expr
    .replace(/\band\b/g, "&&")
    .replace(/\bor\b/g, "||")
    .replace(/\bnot\b/g, "!")
    .replace(/\bTrue\b/g, "true")
    .replace(/\bFalse\b/g, "false")
    .replace(/\bNone\b/g, "null");

  js = js.replace(/\.startswith\(/g, ".startsWith(");
  js = js.replace(/\.endswith\(/g, ".endsWith(");

  try {
    const fn = new Function(
      "amount",
      "kind",
      "recipient_phone",
      "txn_count_last_hour",
      "hour_of_day",
      `return (${js});`,
    );
    const out = fn(
      ctx.amount,
      ctx.kind,
      ctx.recipient_phone,
      ctx.txn_count_last_hour,
      ctx.hour_of_day,
    );
    return { ok: true, result: Boolean(out) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Evaluation error",
    };
  }
}

// ─── Page ─────────────────────────────────────────────────────────────────

type Draft = RuleCreatePayload;

const EMPTY_DRAFT: Draft = {
  name: "",
  category: "amount",
  expression: "",
  action: "flag",
  priority: 100,
  is_active: true,
};

export default function RulesPage() {
  const [items, setItems] = useState<DetectionRuleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [creating, setCreating] = useState(false);

  // Table filters
  const [q, setQ] = useState("");
  const [catFilter, setCatFilter] = useState<RuleCategory | "">("");
  const [actionFilter, setActionFilter] = useState<RuleAction | "">("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "paused">("");

  const [sandboxId, setSandboxId] = useState<string | null>(null);
  const [sandboxAmount, setSandboxAmount] = useState<string>("75000");
  const [sandboxKind, setSandboxKind] = useState<"send" | "bill">("send");
  const [sandboxPhone, setSandboxPhone] = useState<string>("250788123456");
  const [sandboxVelocity, setSandboxVelocity] = useState<string>("2");
  const [sandboxHour, setSandboxHour] = useState<string>("14");

  useEffect(() => {
    let cancelled = false;
    rules
      .list()
      .then((r) => {
        if (!cancelled) setItems(r.items);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load rules");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeCount = useMemo(
    () => items.filter((r) => r.is_active).length,
    [items],
  );

  const blockCount = useMemo(
    () => items.filter((r) => r.action === "block").length,
    [items],
  );

  const flagCount = useMemo(
    () => items.filter((r) => r.action === "flag").length,
    [items],
  );

  const visibleRules = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter(
      (r) =>
        (!needle || r.name.toLowerCase().includes(needle) || r.expression.toLowerCase().includes(needle)) &&
        (!catFilter || r.category === catFilter) &&
        (!actionFilter || r.action === actionFilter) &&
        (!statusFilter || (statusFilter === "active" ? r.is_active : !r.is_active)),
    );
  }, [items, q, catFilter, actionFilter, statusFilter]);

  const filtersActive = Boolean(q || catFilter || actionFilter || statusFilter);

  const sandboxCtx: SandboxContext = useMemo(
    () => ({
      amount: Number(sandboxAmount) || 0,
      kind: sandboxKind,
      recipient_phone: sandboxPhone,
      txn_count_last_hour: Number(sandboxVelocity) || 0,
      hour_of_day: Number(sandboxHour) || 0,
    }),
    [sandboxAmount, sandboxKind, sandboxPhone, sandboxVelocity, sandboxHour],
  );

  async function patchRule(
    id: string,
    payload: Partial<RuleCreatePayload>,
  ) {
    setBusyId(id);
    try {
      const updated = await rules.update(id, payload);
      setItems((prev) => prev.map((r) => (r.id === id ? updated : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function removeRule(id: string) {
    if (!confirm("Delete this rule? This cannot be undone.")) return;
    setBusyId(id);
    try {
      await rules.remove(id);
      setItems((prev) => prev.filter((r) => r.id !== id));
      if (sandboxId === id) setSandboxId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  async function submitCreate() {
    if (!draft.name.trim() || !draft.expression.trim()) {
      setError("Name and expression are required");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const created = await rules.create(draft);
      setItems((prev) =>
        [...prev, created].sort((a, b) => a.priority - b.priority),
      );
      setDraft(EMPTY_DRAFT);
      setShowCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  }

  const activeSandboxRule = items.find((r) => r.id === sandboxId) ?? null;
  const sandboxOutcome = activeSandboxRule
    ? evaluateExpression(activeSandboxRule.expression, sandboxCtx)
    : null;

  const columns: DataTableColumn<DetectionRuleDTO>[] = [
    {
      key: "priority",
      header: "Priority",
      width: "110px",
      render: (r) => {
        const busy = busyId === r.id;
        return (
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => patchRule(r.id, { priority: r.priority - 1 })}
              disabled={busy}
              title="Increase priority (lower number)"
              className="grid h-7 w-7 place-items-center rounded-md border border-border bg-bg-elevated text-text-secondary hover:text-text hover:border-primary/50 transition disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                <path d="M18 15l-6-6-6 6" />
              </svg>
            </button>
            <input
              type="number"
              value={r.priority}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) {
                  setItems((prev) =>
                    prev.map((x) => (x.id === r.id ? { ...x, priority: v } : x)),
                  );
                }
              }}
              onBlur={(e) =>
                patchRule(r.id, { priority: Number(e.target.value) || 0 })
              }
              className="h-7 w-12 rounded-md border border-border bg-bg-elevated px-1.5 text-center text-xs num-tabular text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
            <button
              type="button"
              onClick={() => patchRule(r.id, { priority: r.priority + 1 })}
              disabled={busy}
              title="Decrease priority (higher number)"
              className="grid h-7 w-7 place-items-center rounded-md border border-border bg-bg-elevated text-text-secondary hover:text-text hover:border-primary/50 transition disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
          </div>
        );
      },
    },
    {
      key: "rule",
      header: "Rule",
      render: (r) => (
        <div className="min-w-0">
          <div className="font-semibold text-text">{r.name}</div>
          <div className="mt-1 max-w-md break-words rounded-md border border-border bg-bg-elevated px-2 py-1 font-mono text-[11px] text-text-secondary">
            {r.expression}
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (r) => categoryBadge(r.category),
    },
    {
      key: "action",
      header: "Action",
      render: (r) => actionBadge(r.action),
    },
    {
      key: "traffic",
      header: "Recent (30d)",
      render: (r) => {
        const fpPct = Math.round(r.false_positive_rate * 100);
        const fpTone =
          r.decided_count === 0
            ? "text-text-muted"
            : fpPct >= 50
              ? "text-danger"
              : fpPct >= 25
                ? "text-warning"
                : "text-success";
        return (
          <div className="text-xs">
            <div className="text-text">
              <span className="font-semibold tabular-nums">{r.match_count}</span>{" "}
              <span className="text-text-muted">matches</span>
            </div>
            <div className={`tabular-nums ${fpTone}`}>
              {r.decided_count === 0 ? "no feedback yet" : `${fpPct}% false-positive`}
            </div>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (r) => {
        const busy = busyId === r.id;
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              patchRule(r.id, { is_active: !r.is_active });
            }}
            disabled={busy}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
              r.is_active ? "bg-success" : "bg-surface"
            } border ${r.is_active ? "border-success/60" : "border-border"}`}
            title={r.is_active ? "Deactivate" : "Activate"}
          >
            <motion.span
              animate={{ x: r.is_active ? 22 : 4 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
              className="inline-block h-4 w-4 rounded-full bg-white"
            />
          </button>
        );
      },
    },
    {
      key: "updated",
      header: "Updated",
      render: (r) => (
        <div className="text-xs text-text-muted">
          <div title={formatDateTime(r.updated_at)}>{formatRelative(r.updated_at)}</div>
          <div className="text-text-muted/70">by {r.created_by_email ?? "system"}</div>
        </div>
      ),
    },
    {
      key: "tools",
      header: "Tools",
      align: "right",
      render: (r) => {
        const busy = busyId === r.id;
        const active = sandboxId === r.id;
        return (
          <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setSandboxId(active ? null : r.id)}
              className={`h-8 rounded-md border px-3 text-xs font-semibold transition ${
                active
                  ? "border-primary bg-primary text-[#0B1220]"
                  : "border-border bg-bg-elevated text-text-secondary hover:text-text hover:border-primary/50"
              }`}
            >
              Test
            </button>
            <button
              type="button"
              onClick={() => removeRule(r.id)}
              disabled={busy}
              className="h-8 rounded-md border border-border bg-bg-elevated px-3 text-xs font-semibold text-danger hover:border-danger/50 transition disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Rule Management"
        subtitle={`${items.length} detection rules • ${activeCount} active`}
        action={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-success">
              <span className="block h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
              Live
            </span>
            <motion.button
              onClick={() => setShowCreate((s) => !s)}
              whileTap={{ scale: 0.97 }}
              className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-[#0B1220] hover:bg-primary/90 transition inline-flex items-center gap-2"
            >
              <motion.svg
                animate={{ rotate: showCreate ? 45 : 0 }}
                transition={{ type: "spring", stiffness: 280, damping: 20 }}
                viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"
              >
                <path d="M12 5v14M5 12h14" />
              </motion.svg>
              {showCreate ? "Close" : "New rule"}
            </motion.button>
          </div>
        }
      />

      <div className="mb-5 flex items-start gap-2 rounded-lg border border-success/25 bg-success/5 px-4 py-2.5 text-xs text-text-secondary">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-success">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <path d="m9 11 3 3L22 4" />
        </svg>
        <span>
          Active rules are <b className="text-text">evaluated live</b> on every transaction. A <b className="text-text">block</b> rule
          forces the blocked band, <b className="text-text">flag</b> raises the score, and <b className="text-text">allow</b> whitelists —
          changes apply to the next transaction with no restart.
        </span>
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <StatCard
          label="Total rules"
          value={items.length}
          hint="across all categories"
          tone="primary"
          index={0}
        />
        <StatCard
          label="Active"
          value={activeCount}
          hint={`${items.length - activeCount} paused`}
          tone="success"
          index={1}
        />
        <StatCard
          label="Block actions"
          value={blockCount}
          hint="auto-decline matches"
          tone="danger"
          index={2}
        />
        <StatCard
          label="Flag actions"
          value={flagCount}
          hint="raise alert + review"
          tone="warning"
          index={3}
        />
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCreate && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="mb-6 overflow-hidden"
          >
            <MotionCard interactive={false}>
              <div className="px-5 py-4 border-b border-border">
                <h3 className="font-semibold text-text">Create a new rule</h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Expression is evaluated per transaction. Variables: amount, kind, recipient_phone, txn_count_last_hour, hour_of_day.
                </p>
              </div>
              <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
                <Field label="Name">
                  <input
                    value={draft.name}
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    placeholder="e.g. Block sends above RWF 250,000"
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </Field>
                <Field label="Category">
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, category: e.target.value as RuleCategory }))
                    }
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Action">
                  <select
                    value={draft.action}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, action: e.target.value as RuleAction }))
                    }
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  >
                    {ACTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Priority (lower runs first)">
                  <input
                    type="number"
                    value={draft.priority}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, priority: Number(e.target.value) || 0 }))
                    }
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text num-tabular outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </Field>
                <div className="md:col-span-2">
                  <Field label="Expression">
                    <textarea
                      value={draft.expression}
                      onChange={(e) => setDraft((d) => ({ ...d, expression: e.target.value }))}
                      placeholder="amount > 100000 and kind == 'send'"
                      rows={3}
                      className="w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 font-mono text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </Field>
                </div>
                <div className="md:col-span-2 flex items-center gap-2">
                  <input
                    id="rule-active"
                    type="checkbox"
                    checked={draft.is_active}
                    onChange={(e) => setDraft((d) => ({ ...d, is_active: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  <label htmlFor="rule-active" className="text-sm text-text-secondary">
                    Activate immediately
                  </label>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
                <button
                  onClick={() => {
                    setDraft(EMPTY_DRAFT);
                    setShowCreate(false);
                  }}
                  className="h-9 rounded-lg border border-border bg-bg-elevated px-4 text-sm font-semibold text-text-secondary hover:text-text transition"
                >
                  Cancel
                </button>
                <motion.button
                  onClick={submitCreate}
                  disabled={creating}
                  whileTap={{ scale: 0.97 }}
                  className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-[#0B1220] hover:bg-primary/90 transition disabled:opacity-60"
                >
                  {creating ? "Creating…" : "Create rule"}
                </motion.button>
              </div>
            </MotionCard>
          </motion.div>
        )}
      </AnimatePresence>

      <MotionCard index={4} interactive={false}>
        <div className="flex flex-col gap-3 px-5 py-4 border-b border-border">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-text">Detection rules</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Rules execute in priority order. Click Test to evaluate a rule against a hypothetical transaction.
              </p>
            </div>
            {filtersActive && (
              <span className="text-xs text-text-muted">
                Showing <span className="font-semibold text-text">{visibleRules.length}</span> of {items.length}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or expression…"
              className="h-9 min-w-[200px] flex-1 rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />
            <FilterPills
              label="Category"
              value={catFilter}
              onChange={(v) => setCatFilter(v as RuleCategory | "")}
              options={["", ...CATEGORIES.map((c) => c.value)]}
            />
            <FilterPills
              label="Action"
              value={actionFilter}
              onChange={(v) => setActionFilter(v as RuleAction | "")}
              options={["", ...ACTIONS]}
            />
            <FilterPills
              label="Status"
              value={statusFilter}
              onChange={(v) => setStatusFilter(v as "" | "active" | "paused")}
              options={["", "active", "paused"]}
            />
            {filtersActive && (
              <button
                onClick={() => {
                  setQ("");
                  setCatFilter("");
                  setActionFilter("");
                  setStatusFilter("");
                }}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <DataTable
          rows={visibleRules}
          columns={columns}
          rowKey={(r) => r.id}
          loading={loading && items.length === 0}
          empty={
            filtersActive ? (
              <EmptyState
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                }
                title="No rules match"
                description="Try clearing the search or filters."
              />
            ) : (
              <EmptyState
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                    <path d="M9 11l3 3L22 4" />
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  </svg>
                }
                title="No detection rules yet"
                description='Start with "New rule" — try amount &gt; 100000 and kind == "send" to flag big sends.'
                action={
                  <button
                    type="button"
                    onClick={() => setShowCreate(true)}
                    className="h-9 px-4 rounded-lg bg-primary text-[#0B1220] text-xs font-semibold hover:opacity-90 transition"
                  >
                    Create your first rule
                  </button>
                }
              />
            )
          }
        />
      </MotionCard>

      <AnimatePresence mode="wait">
        {activeSandboxRule && (
          <motion.div
            key={activeSandboxRule.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ type: "spring", stiffness: 220, damping: 22, mass: 0.8 }}
            className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4"
          >
            {/* LEFT: form */}
            <MotionCard interactive={false}>
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary-soft text-primary">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                        <path d="M2 12h6l3-9 4 18 3-9h4" />
                      </svg>
                    </span>
                    <h3 className="font-semibold text-text truncate">
                      Test sandbox · {activeSandboxRule.name}
                    </h3>
                  </div>
                  <p className="text-xs text-text-muted mt-0.5">
                    Evaluated client-side. Supports: amount, kind, recipient_phone, txn_count_last_hour, hour_of_day.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSandboxId(null)}
                  className="text-xs font-semibold text-text-muted hover:text-text transition"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
                <Field label="Amount (RWF)">
                  <input
                    type="number"
                    value={sandboxAmount}
                    onChange={(e) => setSandboxAmount(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text num-tabular outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </Field>
                <Field label="Kind">
                  <select
                    value={sandboxKind}
                    onChange={(e) => setSandboxKind(e.target.value as "send" | "bill")}
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  >
                    <option value="send">send</option>
                    <option value="bill">bill</option>
                  </select>
                </Field>
                <Field label="Recipient phone">
                  <input
                    value={sandboxPhone}
                    onChange={(e) => setSandboxPhone(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 font-mono text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </Field>
                <Field label="Txns last hour">
                  <input
                    type="number"
                    value={sandboxVelocity}
                    onChange={(e) => setSandboxVelocity(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text num-tabular outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </Field>
                <div className="md:col-span-2">
                  <Field label="Hour of day (0–23)">
                    <input
                      type="number"
                      value={sandboxHour}
                      onChange={(e) => setSandboxHour(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text num-tabular outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                    />
                  </Field>
                </div>
              </div>
            </MotionCard>

            {/* RIGHT: verdict */}
            <MotionCard interactive={false} className="bg-mesh-1">
              <div className="px-5 py-4 border-b border-border">
                <h3 className="font-semibold text-text">Verdict</h3>
                <p className="text-xs text-text-muted mt-0.5">Live evaluation against current inputs.</p>
              </div>
              <div className="px-5 py-5 space-y-4">
                <AnimatePresence mode="wait">
                  {sandboxOutcome?.ok ? (
                    <motion.div
                      key={sandboxOutcome.result ? "match" : "nomatch"}
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: "spring", stiffness: 280, damping: 22 }}
                      className={`rounded-xl border p-4 text-center ${
                        sandboxOutcome.result
                          ? "border-critical/40 bg-critical-soft"
                          : "border-success/40 bg-success-soft"
                      }`}
                    >
                      <div className="text-[11px] font-bold uppercase tracking-widest text-text-muted">
                        {sandboxOutcome.result ? "Match" : "No match"}
                      </div>
                      <div
                        className={`mt-2 text-2xl font-extrabold ${
                          sandboxOutcome.result ? "text-critical" : "text-success"
                        }`}
                      >
                        {sandboxOutcome.result
                          ? `Action: ${activeSandboxRule.action.toUpperCase()}`
                          : "Rule did not trigger"}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="error"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className="rounded-xl border border-warning/40 bg-warning-soft p-4"
                    >
                      <div className="text-[11px] font-bold uppercase tracking-widest text-warning">
                        Evaluation error
                      </div>
                      <div className="mt-1.5 text-xs text-text-secondary break-words">
                        {sandboxOutcome?.error}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="rounded-lg border border-border bg-bg-elevated/40 px-3 py-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                    Expression
                  </div>
                  <div className="mt-1 font-mono text-xs text-text-secondary break-words">
                    {activeSandboxRule.expression}
                  </div>
                </div>

                <div className="text-[11px] text-text-muted leading-relaxed">
                  Created {formatDateTime(activeSandboxRule.created_at)}<br />
                  Last edited {formatRelative(activeSandboxRule.updated_at)} by{" "}
                  {activeSandboxRule.created_by_email ?? "system"}
                </div>
              </div>
            </MotionCard>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

function FilterPills({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</span>
      <div className="flex items-center gap-1 rounded-lg border border-border bg-bg-elevated p-1">
        {options.map((o) => {
          const active = value === o;
          return (
            <button
              key={o || "all"}
              onClick={() => onChange(o)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition ${
                active ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
              }`}
            >
              {o === "" ? "all" : o}
            </button>
          );
        })}
      </div>
    </div>
  );
}
