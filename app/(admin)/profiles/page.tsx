"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";

import {
  admin,
  formatDateTime,
  formatRWF,
  formatRelative,
  type AdminUser,
} from "@/lib/api";
import {
  profiles,
  type BehavioralProfileDTO,
  type ProfileTransaction,
} from "@/lib/profiles-api";
import { Badge, RiskBadge, StatusBadge } from "@/components/badge";
import { Card, CardHeader, PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

// ─── Helpers ────────────────────────────────────────────────────────────

function parseAmount(v: string | null | undefined): number {
  if (!v) return 0;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function topN(
  obj: Record<string, number> | undefined,
  n: number,
): Array<{ key: string; count: number }> {
  if (!obj) return [];
  return Object.entries(obj)
    .map(([key, count]) => ({ key, count: Number(count) || 0 }))
    .filter((e) => e.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

function hoursHistogram(
  obj: Record<string, number> | undefined,
): Array<{ hour: number; count: number }> {
  const buckets = new Array(24).fill(0).map((_, hour) => ({ hour, count: 0 }));
  if (!obj) return buckets;
  for (const [k, v] of Object.entries(obj)) {
    const h = Number(k);
    if (h >= 0 && h < 24) buckets[h].count = Number(v) || 0;
  }
  return buckets;
}

function confidenceTone(
  c: number,
): "muted" | "warning" | "primary" | "success" {
  if (c >= 0.75) return "success";
  if (c >= 0.4) return "primary";
  if (c > 0) return "warning";
  return "muted";
}

function confidenceLabel(c: number): string {
  if (c >= 0.75) return "high";
  if (c >= 0.4) return "moderate";
  if (c > 0) return "low";
  return "insufficient";
}

// A transaction is "deviant" if its amount is >= 5× the user's avg amount and avg > 0.
function isDeviant(amount: number, avg: number): boolean {
  return avg > 0 && amount >= 5 * avg;
}

function UserPickIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────

export default function ProfilesPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [results, setResults] = useState<AdminUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [profile, setProfile] = useState<BehavioralProfileDTO | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickerRef = useRef<HTMLDivElement | null>(null);

  // Deep-link: /profiles?user=<id> preselects the subscriber (e.g. from the
  // "View full profile" link on the subscriber page).
  useEffect(() => {
    const uid = new URLSearchParams(window.location.search).get("user");
    if (!uid) return;
    let cancelled = false;
    admin
      .user(uid)
      .then((u) => {
        if (cancelled) return;
        setSelectedUser(u);
        setSearch(u.full_name);
      })
      .catch(() => {
        /* ignore — falls back to manual search */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounce the search input — only fetch when user has typed something
  useEffect(() => {
    if (!search.trim()) {
      setResults([]);
      setSearching(false);
      return;
    }
    const id = setTimeout(() => {
      setSearching(true);
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(id);
  }, [search]);

  // Fetch users for the picker
  useEffect(() => {
    if (!debouncedSearch.trim()) return;
    let cancelled = false;
    admin
      .users({ q: debouncedSearch, role: "user", limit: 20 })
      .then((r) => {
        if (cancelled) return;
        setResults(r.items);
      })
      .catch(() => {
        if (cancelled) return;
        setResults([]);
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!pickerRef.current) return;
      if (!pickerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Load profile when selectedUser changes
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- intentional reset + loading flag on user change */
    if (!selectedUser) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    setProfileLoading(true);
    setError(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    profiles
      .get(selectedUser.id, 20)
      .then((p) => {
        if (cancelled) return;
        setProfile(p);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "Failed to load profile";
        setError(msg);
        setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setProfileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedUser]);

  const handleSelect = (u: AdminUser) => {
    setSelectedUser(u);
    setSearch(u.full_name);
    setShowDropdown(false);
  };

  const handleExport = () => {
    if (!profile) return;
    // Placeholder — wired up in a future ticket. We at least give analyst
    // feedback so they don't think the button is broken.
    window.alert(
      `Export queued for ${profile.user.full_name}. (CSV/PDF export is coming in a later release.)`,
    );
  };

  return (
    <div>
      <PageHeader
        title="Subscriber Behavioural Profile"
        subtitle="The per-subscriber baseline — counterparties, timing and spend — to judge whether a flag is anomalous for this user, not a global threshold."
        action={
          <button
            type="button"
            onClick={handleExport}
            disabled={!profile}
            className="h-10 rounded-lg border border-border bg-bg-elevated px-4 text-sm font-semibold text-text-secondary transition hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Export profile
          </button>
        }
      />

      <MotionCard index={0} interactive={false} className="mb-6">
        <CardHeader
          title="Select an end-user"
          subtitle="Search by name or phone — only role 'user' is shown."
        />
        <div className="p-5">
          <div ref={pickerRef}>
            <input
              value={search}
              onChange={(e) => {
                const val = e.target.value;
                setSearch(val);
                setShowDropdown(val.trim().length > 0);
              }}
              onFocus={() => {
                if (search.trim().length > 0) setShowDropdown(true);
              }}
              placeholder="Type a name or phone…"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="h-10 w-full rounded-lg border border-border bg-bg-elevated px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
            />
            {showDropdown && (
              <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-border bg-surface-elevated">
                {searching && results.length === 0 && (
                  <div className="px-4 py-3 text-sm text-text-muted">
                    Searching…
                  </div>
                )}
                {!searching && results.length === 0 && (
                  <div className="px-4 py-3 text-sm text-text-muted italic">
                    No matching users found.
                  </div>
                )}
                {results.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleSelect(u)}
                    className="flex w-full items-center gap-3 border-b border-border px-4 py-2.5 text-left transition last:border-b-0 hover:bg-surface"
                  >
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-secondary/40 bg-secondary/30 text-xs font-bold text-secondary">
                      {u.full_name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-text">
                        {u.full_name}
                      </div>
                      <div className="truncate text-xs text-text-muted">
                        {u.phone ?? "—"}
                      </div>
                    </div>
                    {!u.is_active && <Badge tone="danger">disabled</Badge>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </MotionCard>

      {!selectedUser && (
        <Card>
          <EmptyState
            icon={<UserPickIcon />}
            title="Pick a user to begin"
            description="Search above to load their behavioural fingerprint, recipients, and recent activity."
          />
        </Card>
      )}

      {selectedUser && profileLoading && (
        <Card>
          <div className="px-5 py-6 space-y-3">
            <Skeleton className="h-5 w-1/3 rounded" />
            <Skeleton lines={4} className="h-3 rounded" />
          </div>
        </Card>
      )}

      {selectedUser && error && !profileLoading && (
        <Card>
          <div className="px-5 py-10 text-center text-danger">{error}</div>
        </Card>
      )}

      {selectedUser && profile && !profileLoading && !error && (
        // Key on user id so the entire view re-mounts (and re-animates) only on user change.
        <ProfileView key={profile.user.id} profile={profile} />
      )}
    </div>
  );
}

// ─── Sub-components ─────────────────────────────────────────────────────

function ProfileView({ profile }: { profile: BehavioralProfileDTO }) {
  const avg = parseAmount(profile.avg_amount);
  const confidence = profile.confidence_score;
  const confidencePct = Math.round(confidence * 100);

  const deviantCount = useMemo(
    () =>
      profile.recent_transactions.filter((t) =>
        isDeviant(parseAmount(t.amount), avg),
      ).length,
    [profile.recent_transactions, avg],
  );

  return (
    <div className="space-y-5">
      {/* Identity & confidence */}
      <MotionCard index={0} interactive={false}>
        <div className="flex flex-wrap items-center justify-between gap-5 px-5 py-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-secondary/40 bg-secondary/30 text-lg font-bold text-secondary">
              {profile.user.full_name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold text-text">
                  {profile.user.full_name}
                </span>
                {profile.user.is_active ? (
                  <Badge tone="success">active</Badge>
                ) : (
                  <Badge tone="danger">disabled</Badge>
                )}
                <Badge tone={profile.user.is_verified ? "success" : "warning"}>
                  {profile.user.is_verified ? "KYC verified" : "KYC pending"}
                </Badge>
              </div>
              <div className="mt-0.5 truncate text-xs text-text-muted">
                {profile.user.email}
                {profile.user.phone ? ` · ${profile.user.phone}` : ""}
              </div>
            </div>
          </div>

          <div className="w-full sm:w-[240px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Baseline confidence
              </span>
              <Badge tone={confidenceTone(confidence)}>{confidencePct}%</Badge>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-bg-elevated">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-primary via-secondary to-ai"
                initial={{ width: 0 }}
                animate={{ width: `${confidencePct}%` }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <div className="mt-1 text-[11px] text-text-muted">
              {confidenceLabel(confidence)} · strengthens with activity ({profile.num_transactions} txns)
            </div>
          </div>
        </div>
      </MotionCard>

      {/* Baseline metrics — one consistent grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile index={1} label="Transactions" value={String(profile.num_transactions)} />
        <KpiTile index={2} label="Total volume" value={`RWF ${formatRWF(profile.total_amount)}`} />
        <KpiTile index={3} label="Average txn" value={`RWF ${formatRWF(profile.avg_amount)}`} />
        <KpiTile index={4} label="Largest txn" value={`RWF ${formatRWF(profile.max_amount)}`} />
        <KpiTile index={5} label="Flagged" value={String(profile.flagged_count)} hint="medium / high risk" tone="warning" />
        <KpiTile index={6} label="Blocked" value={String(profile.blocked_count)} hint="hard-blocked" tone="critical" />
        <KpiTile
          index={7}
          label="Deviant (recent)"
          value={String(deviantCount)}
          hint="≥ 5× average"
          tone={deviantCount > 0 ? "danger" : "muted"}
        />
        <KpiTile
          index={8}
          label="Last active"
          value={profile.last_transaction_at ? formatRelative(profile.last_transaction_at) : "—"}
        />
      </div>

      {/* Distributions */}
      <div className="grid gap-4 lg:grid-cols-3">
        <MotionCard index={9} interactive={false} className="lg:col-span-2">
          <CardHeader title="Time-of-day distribution" subtitle="When this subscriber typically transacts (UTC)" />
          <div className="px-5 py-5">
            <HoursHistogram data={hoursHistogram(profile.common_hours)} />
          </div>
        </MotionCard>

        <MotionCard index={10} interactive={false}>
          <CardHeader title="Typical counterparties" subtitle="Most-frequent recipients" />
          <FrequencyList
            entries={topN(profile.common_recipients, 6)}
            keyLabel="Phone"
            emptyHint="No peer transfers yet."
          />
        </MotionCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <MotionCard index={11} interactive={false}>
          <CardHeader title="Frequent billers" subtitle="Most-paid merchants" />
          <FrequencyList
            entries={topN(profile.frequent_billers, 6)}
            keyLabel="Biller"
            emptyHint="No bill payments yet."
          />
        </MotionCard>

        <MotionCard index={12} interactive={false}>
          <CardHeader title="Profile metadata" />
          <div className="space-y-3 px-5 py-5 text-sm">
            <Row
              label="Last transaction"
              value={profile.last_transaction_at ? formatDateTime(profile.last_transaction_at) : "—"}
            />
            <Row label="Profile updated" value={formatRelative(profile.updated_at)} />
            <Row
              label="Baseline confidence"
              value={`${confidencePct}% · ${confidenceLabel(confidence)}`}
            />
            <Row label="Member since" value={formatDateTime(profile.user.created_at)} />
          </div>
        </MotionCard>
      </div>

      {/* Timeline */}
      <MotionCard index={13} interactive={false} className="overflow-hidden">
        <CardHeader
          title="Behavioural history"
          subtitle={`Last ${profile.recent_transactions.length} transactions — rows tinted red are ≥ 5× this subscriber's average.`}
        />
        <TimelineTable transactions={profile.recent_transactions} avg={avg} />
      </MotionCard>
    </div>
  );
}

function KpiTile({
  label,
  value,
  hint,
  tone = "default",
  index = 0,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "warning" | "critical" | "danger" | "muted";
  index?: number;
}) {
  const toneCls =
    tone === "warning"
      ? "text-warning"
      : tone === "critical"
        ? "text-critical"
        : tone === "danger"
          ? "text-danger"
          : tone === "muted"
            ? "text-text-secondary"
            : "text-text";
  return (
    <MotionCard index={index} interactive={false}>
      <div className="px-5 py-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          {label}
        </div>
        <div className={`mt-2 text-xl font-semibold num-tabular ${toneCls}`}>
          {value}
        </div>
        {hint && <div className="mt-1 text-xs text-text-muted">{hint}</div>}
      </div>
    </MotionCard>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border pb-2 last:border-b-0 last:pb-0">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      <span className="text-right text-sm text-text-secondary">{value}</span>
    </div>
  );
}

function HoursHistogram({
  data,
}: {
  data: Array<{ hour: number; count: number }>;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const totalEvents = data.reduce((s, d) => s + d.count, 0);

  if (totalEvents === 0) {
    return (
      <div className="py-6 text-center text-text-muted italic">
        No timing data yet.
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height: 120 }}>
        {data.map((d) => {
          const pct = (d.count / max) * 100;
          const isPeak = d.count > 0 && d.count === max;
          return (
            <div
              key={d.hour}
              className="flex flex-1 flex-col items-center gap-1 h-full justify-end"
              title={`${d.hour.toString().padStart(2, "0")}:00 — ${d.count} txn`}
            >
              <motion.div
                className={`w-full rounded-t ${
                  isPeak
                    ? "bg-ai"
                    : d.count > 0
                      ? "bg-primary/70"
                      : "bg-bg-elevated"
                }`}
                initial={{ height: 4 }}
                animate={{ height: `${Math.max(4, pct)}%` }}
                transition={{
                  duration: 0.5,
                  delay: Math.min(0.3, d.hour * 0.012),
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
              <div className="text-[10px] text-text-muted">
                {d.hour.toString().padStart(2, "0")}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-3 text-[11px] text-text-muted">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-ai" /> peak
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-primary/70" /> active
        </span>
        <span className="ml-auto">{totalEvents} timed events</span>
      </div>
    </div>
  );
}

function FrequencyList({
  entries,
  keyLabel,
  emptyHint,
}: {
  entries: Array<{ key: string; count: number }>;
  keyLabel: string;
  emptyHint: string;
}) {
  if (entries.length === 0) {
    return (
      <div className="px-5 py-8 text-center text-text-muted italic">
        {emptyHint}
      </div>
    );
  }
  const max = Math.max(...entries.map((e) => e.count));
  return (
    <div className="px-5 py-4">
      <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-text-muted">
        <span>{keyLabel}</span>
        <span>Count</span>
      </div>
      <ul className="space-y-2">
        {entries.map((e, i) => {
          const pct = (e.count / max) * 100;
          return (
            <li key={e.key}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate font-mono text-xs text-text-secondary">
                  {e.key}
                </span>
                <span className="font-semibold text-text num-tabular">{e.count}</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
                <motion.div
                  className="h-full rounded-full bg-secondary"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(4, pct)}%` }}
                  transition={{
                    duration: 0.6,
                    delay: Math.min(0.25, i * 0.05),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TimelineTable({
  transactions,
  avg,
}: {
  transactions: ProfileTransaction[];
  avg: number;
}) {
  const columns: DataTableColumn<ProfileTransaction>[] = [
    {
      key: "when",
      header: "When",
      render: (t) => (
        <div className="text-xs text-text-muted">
          <div>{formatRelative(t.created_at)}</div>
          <div className="text-[10px]">{formatDateTime(t.created_at)}</div>
        </div>
      ),
    },
    {
      key: "reference",
      header: "Reference",
      render: (t) => (
        <span className="font-mono text-xs text-text-secondary">{t.reference}</span>
      ),
    },
    {
      key: "recipient",
      header: "Recipient",
      render: (t) => (
        <div>
          <div className="font-medium text-text">{t.recipient_name}</div>
          <div className="text-xs text-text-muted">{t.recipient_phone}</div>
        </div>
      ),
    },
    {
      key: "kind",
      header: "Kind",
      render: (t) => (
        <Badge tone={t.kind === "bill" ? "ai" : "primary"}>{t.kind}</Badge>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      numeric: true,
      render: (t) => (
        <span className="font-semibold text-text">RWF {formatRWF(t.amount)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (t) => <StatusBadge status={t.status} />,
    },
    {
      key: "risk",
      header: "Risk",
      render: (t) => <RiskBadge level={t.risk_level} />,
    },
    {
      key: "deviation",
      header: "Deviation",
      render: (t) => {
        const amt = parseAmount(t.amount);
        const deviant = isDeviant(amt, avg);
        const ratio = avg > 0 ? amt / avg : null;
        if (ratio === null)
          return <span className="text-xs text-text-muted">—</span>;
        return deviant ? (
          <Badge tone="danger">{ratio.toFixed(1)}× avg</Badge>
        ) : (
          <span className="text-xs text-text-muted num-tabular">
            {ratio.toFixed(2)}× avg
          </span>
        );
      },
    },
  ];

  return (
    <DataTable
      rows={transactions}
      columns={columns}
      rowKey={(t) => t.id}
      empty={
        <EmptyState
          title="No transactions for this user yet"
          description="As soon as they transact we'll surface it here."
        />
      }
    />
  );
}
