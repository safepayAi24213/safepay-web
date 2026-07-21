"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import Link from "next/link";

import { admin, formatRelative, formatRWF, type AdminUser, type UserStatement, API_BASE_URL } from "@/lib/api";
import { profiles, type BehavioralProfileDTO } from "@/lib/profiles-api";
import { useAuth } from "@/lib/auth-context";
import { Badge } from "@/components/badge";
import { MotionCard } from "@/components/ui/motion-card";
import { EmptyState } from "@/components/ui/empty-state";

function idTypeLabel(t?: string | null): string {
  if (!t) return "—";
  const v = t.toLowerCase();
  if (v === "national_id" || v === "national id") return "National ID";
  if (v === "passport") return "Passport";
  return t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function IdDocThumb({ label, url }: { label: string; url?: string | null }) {
  return (
    <div className="flex flex-col">
      <span className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      {url ? (
        <a
          href={`${API_BASE_URL}${url}`}
          target="_blank"
          rel="noreferrer"
          className="group relative block overflow-hidden rounded-lg border border-border bg-black/30 hover:border-primary transition"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${API_BASE_URL}${url}`} alt={`ID ${label}`} className="h-44 w-full object-contain" />
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="rounded bg-bg-elevated px-2 py-1 text-[10px] font-semibold text-white shadow">
              Open
            </span>
          </div>
        </a>
      ) : (
        <div className="grid h-44 place-items-center rounded-lg border border-dashed border-border bg-surface/10 text-[11px] text-text-muted">
          Not uploaded
        </div>
      )}
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div>
      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
        {label}
      </span>
      <span className={`text-sm text-text ${mono ? "font-mono break-all" : ""}`}>{value}</span>
    </div>
  );
}

function StatementSection({
  userId,
  subscriberName,
  approved,
}: {
  userId: string;
  subscriberName: string;
  approved: boolean;
}) {
  const { user: staff } = useAuth();
  // Default to "This year" — a statement should show the account's activity on
  // open, and monthly windows can be empty for accounts that were last active
  // in a previous month. The user can still narrow to month/custom.
  const [period, setPeriod] = useState<"month" | "months3" | "year" | "custom">("year");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [dir, setDir] = useState<"" | "out" | "in">("");
  const [stat, setStat] = useState("");
  const [stmt, setStmt] = useState<UserStatement | null>(null);

  const now0 = new Date();
  const todayStr = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, "0")}-${String(now0.getDate()).padStart(2, "0")}`;

  const range = useMemo(() => {
    const now = new Date();
    if (period === "month") {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: s.toISOString(), end: now.toISOString(), label: "This month" };
    }
    if (period === "months3") {
      const s = new Date(now);
      s.setMonth(s.getMonth() - 3);
      s.setHours(0, 0, 0, 0);
      return { start: s.toISOString(), end: now.toISOString(), label: "Last 3 months" };
    }
    if (period === "year") {
      const s = new Date(now.getFullYear(), 0, 1);
      return { start: s.toISOString(), end: now.toISOString(), label: "This year" };
    }
    if (customStart && customEnd) {
      const s = new Date(`${customStart}T00:00:00`);
      const e = new Date(`${customEnd}T23:59:59`);
      return { start: s.toISOString(), end: e.toISOString(), label: "Custom range" };
    }
    return null;
  }, [period, customStart, customEnd]);

  useEffect(() => {
    if (!approved || !range) return;
    let cancelled = false;
    admin
      .userStatement(userId, range.start, range.end)
      .then((s) => !cancelled && setStmt(s))
      .catch(() => !cancelled && setStmt(null));
    return () => {
      cancelled = true;
    };
  }, [range, userId, approved]);

  // Client-side Direction + Status filters over the loaded statement.
  const statuses = useMemo(
    () => (stmt ? Array.from(new Set(stmt.transactions.map((t) => t.status))) : []),
    [stmt],
  );
  const visible = useMemo(() => {
    if (!stmt) return [];
    return stmt.transactions.filter(
      (t) => (!dir || t.direction === dir) && (!stat || t.status === stat),
    );
  }, [stmt, dir, stat]);
  const sum = useMemo(() => {
    let total_in = 0,
      total_out = 0,
      total_fees = 0;
    for (const t of visible) {
      if (t.direction === "in") total_in += parseFloat(t.amount);
      else {
        total_out += parseFloat(t.total);
        total_fees += parseFloat(t.fee);
      }
    }
    return { count: visible.length, total_in, total_out, total_fees, net: total_in - total_out };
  }, [visible]);

  const fmt = (n: number | string) => `RWF ${formatRWF(String(n), { hideSign: true })}`;

  const printStatement = () => {
    if (!stmt || visible.length === 0) return;
    const m = (v: string | number) => formatRWF(String(v), { hideSign: true });
    const genRef = `ST-${stmt.subscriber.id.slice(0, 8).toUpperCase()}`;
    const logoUrl = `${window.location.origin}/safepayai-logo.png`;
    const filterNote =
      (dir === "in" ? "Received only" : dir === "out" ? "Sent only" : "All transactions") +
      (stat ? ` · ${stat}` : "");
    const genOn = new Date().toISOString().replace("T", " ").replace(/\..+/, "") + " UTC";
    const genBy = `${staff?.full_name ?? "—"}${staff?.email ? ` (${staff.email})` : ""}`;
    const year = new Date().getFullYear();
    const rows = visible
      .map((t) => {
        const inbound = t.direction === "in";
        return `<tr>
          <td>${new Date(t.created_at).toLocaleString("en-GB")}</td>
          <td style="font-weight:700;color:${inbound ? "#0e7c50" : "#b91c1c"}">${inbound ? "Received" : "Sent"}</td>
          <td>${t.counterparty || "—"}<div class="sub">${t.recipient_phone || ""}</div></td>
          <td>${t.source}</td>
          <td style="text-align:right;font-weight:600;color:${inbound ? "#0e7c50" : "#b91c1c"}">${inbound ? "+" : "−"} RWF ${m(inbound ? t.amount : t.total)}</td>
          <td style="text-transform:capitalize">${t.status}</td>
        </tr>`;
      })
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Statement — ${subscriberName}</title>
      <style>
        *{font-family:Georgia,'Times New Roman',serif;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        body{margin:0;color:#0f172a}
        .watermark{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:58%;max-width:500px;height:500px;background:#06b6d4;opacity:.06;z-index:0;-webkit-mask:url(${logoUrl}) center/contain no-repeat;mask:url(${logoUrl}) center/contain no-repeat}
        .page{position:relative;z-index:1;padding:32px 36px 40px}
        h1{font-size:20px;margin:0}
        .muted{color:#64748b;font-size:12px}
        .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px}
        .brandleft{display:flex;align-items:center;gap:12px}
        .brandleft .mark{width:46px;height:46px;flex:none;background:#06b6d4;-webkit-mask:url(${logoUrl}) center/contain no-repeat;mask:url(${logoUrl}) center/contain no-repeat}
        .meta{margin:12px 0 16px;font-size:13px;line-height:1.7}
        table{width:100%;border-collapse:collapse;font-size:12px}
        th,td{border-bottom:1px solid #e2e8f0;padding:8px;text-align:left;vertical-align:top}
        th{background:#f1f5f9;font-size:10px;text-transform:uppercase;letter-spacing:.05em}
        .sub{color:#64748b;font-size:11px}
        .totals{margin-top:18px;width:290px;margin-left:auto;font-size:13px}
        .totals div{display:flex;justify-content:space-between;padding:4px 0}
        .totals .grand{border-top:2px solid #0f172a;font-weight:700;font-size:15px;margin-top:4px;padding-top:8px}
        .foot{margin-top:28px;color:#94a3b8;font-size:10px;text-align:center;line-height:1.6}
      </style></head><body><div class="watermark"></div><div class="page">
        <div class="head">
          <div class="brandleft">
            <div class="mark"></div>
            <div><h1>SafePayAI</h1><div class="muted">Account Statement</div></div>
          </div>
          <div class="muted" style="text-align:right">Ref ${genRef}</div>
        </div>
        <div class="meta">
          <b>${stmt.subscriber.full_name}</b> &nbsp;·&nbsp; ${stmt.subscriber.phone ?? "—"}<br/>
          Account ID: ${stmt.subscriber.id}<br/>
          Period: ${new Date(stmt.start).toLocaleDateString("en-GB")} – ${new Date(stmt.end).toLocaleDateString("en-GB")} &nbsp;·&nbsp; ${filterNote}
        </div>
        <table>
          <thead><tr>
            <th>Date</th><th>Direction</th><th>Counterparty</th><th>Source</th>
            <th style="text-align:right">Amount</th><th>Status</th>
          </tr></thead>
          <tbody>${rows || `<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px">No transactions for the selected filters.</td></tr>`}</tbody>
        </table>
        <div class="totals">
          <div><span>Transactions</span><span>${sum.count}</span></div>
          <div><span>Received</span><span style="color:#0e7c50">RWF ${m(sum.total_in)}</span></div>
          <div><span>Sent</span><span style="color:#b91c1c">RWF ${m(sum.total_out)}</span></div>
          <div><span>Fees</span><span>RWF ${m(sum.total_fees)}</span></div>
          <div class="grand"><span>Net</span><span>${sum.net < 0 ? "−" : "+"} RWF ${m(Math.abs(sum.net))}</span></div>
        </div>
        <div class="foot">Generated on: ${genOn} | Generated by: ${genBy} | © ${year} SafePayAI</div>
      </div></body></html>`;
    const w = window.open("", "_blank", "width=900,height=1000");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  return (
    <MotionCard index={2} interactive={false} className="relative overflow-hidden p-5">
      {approved && (
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center">
          <div
            className="h-64 w-64 bg-primary opacity-[0.05]"
            style={{
              WebkitMaskImage: "url(/safepayai-logo.png)",
              maskImage: "url(/safepayai-logo.png)",
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
              WebkitMaskPosition: "center",
              maskPosition: "center",
              WebkitMaskSize: "contain",
              maskSize: "contain",
            }}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-text">Account statement</h2>
        {approved && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
            {(["month", "months3", "year", "custom"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  period === p ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                }`}
              >
                {p === "month" ? "This month" : p === "months3" ? "3 months" : p === "year" ? "This year" : "Custom"}
              </button>
            ))}
          </div>
          {period === "custom" && (
            <div className="flex items-center gap-1">
              <input
                type="date"
                value={customStart}
                max={customEnd || todayStr}
                onChange={(e) => setCustomStart(e.target.value)}
                style={{ colorScheme: "dark" }}
                className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs text-text outline-none focus:border-primary"
              />
              <span className="text-text-muted">–</span>
              <input
                type="date"
                value={customEnd}
                min={customStart || undefined}
                max={todayStr}
                onChange={(e) => setCustomEnd(e.target.value)}
                style={{ colorScheme: "dark" }}
                className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs text-text outline-none focus:border-primary"
              />
            </div>
          )}
          <button
            onClick={printStatement}
            disabled={visible.length === 0}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-[#0B1220] transition hover:brightness-110 disabled:opacity-50"
          >
            Print / Save PDF
          </button>
        </div>
        )}
      </div>

      {approved && stmt && stmt.transactions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Direction</span>
            <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
              {([
                ["", "All"],
                ["in", "Received"],
                ["out", "Sent"],
              ] as const).map(([v, label]) => (
                <button
                  key={v || "all"}
                  onClick={() => setDir(v)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    dir === v ? "bg-primary text-[#0B1220]" : "text-text-secondary hover:text-text"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {statuses.length > 1 && (
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Status</span>
              <select
                value={stat}
                onChange={(e) => setStat(e.target.value)}
                style={{ colorScheme: "dark" }}
                className="h-8 rounded-lg border border-border bg-bg-elevated px-2 text-xs font-semibold capitalize text-text outline-none focus:border-primary"
              >
                <option value="">All statuses</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}
          <span className="ml-auto text-xs text-text-muted">
            Showing <span className="font-semibold text-text">{visible.length}</span> of {stmt.transactions.length}
          </span>
        </div>
      )}

      {!approved ? (
        <p className="mt-4 rounded-lg border border-dashed border-border bg-surface/40 px-4 py-6 text-center text-sm text-text-muted">
          Statements are only available for <b className="text-text">approved</b> accounts.
          Approve this account first to issue a statement.
        </p>
      ) : period === "custom" && !range ? (
        <p className="mt-4 text-sm text-text-muted">Choose a start and end date.</p>
      ) : !stmt ? (
        <p className="mt-4 text-sm text-text-muted">Loading…</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniKpi label="Received" value={fmt(sum.total_in)} />
            <MiniKpi label="Sent" value={fmt(sum.total_out)} />
            <MiniKpi label="Fees" value={fmt(sum.total_fees)} />
            <MiniKpi
              label="Net"
              value={`${sum.net < 0 ? "−" : "+"} ${fmt(Math.abs(sum.net))}`}
              strong
            />
          </div>

          <div className="mt-4 overflow-x-auto">
            {visible.length === 0 ? (
              <p className="py-6 text-center text-sm text-text-muted">
                No transactions match the selected filters.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-text-muted">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Direction</th>
                    <th className="py-2 pr-3">Counterparty</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((t) => {
                    const inbound = t.direction === "in";
                    return (
                      <tr key={t.id} className="border-b border-border/60">
                        <td className="py-2 pr-3 text-xs text-text-muted">
                          {new Date(t.created_at).toLocaleDateString("en-GB")}
                        </td>
                        <td className={`py-2 pr-3 font-semibold ${inbound ? "text-success" : "text-danger"}`}>
                          {inbound ? "Received" : "Sent"}
                        </td>
                        <td className="py-2 pr-3 text-text">{t.counterparty}</td>
                        <td className={`py-2 pr-3 text-right num-tabular font-semibold ${inbound ? "text-success" : "text-danger"}`}>
                          {inbound ? "+" : "−"} {fmt(inbound ? t.amount : t.total)}
                        </td>
                        <td className="py-2 capitalize text-text-secondary">{t.status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </MotionCard>
  );
}

function BehaviorSection({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<BehavioralProfileDTO | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    profiles
      .get(userId, 8)
      .then((p) => {
        if (cancelled) return;
        setProfile(p);
        setState(p.num_transactions > 0 ? "ready" : "empty");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const confidencePct = profile ? Math.round(profile.confidence_score * 100) : 0;
  const confColor =
    confidencePct >= 66 ? "var(--success)" : confidencePct >= 33 ? "var(--warning)" : "var(--danger)";
  const peakHours = profile
    ? Object.entries(profile.common_hours)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([h]) => `${String(h).padStart(2, "0")}:00`)
    : [];
  const topRecipients = profile
    ? Object.entries(profile.common_recipients)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
    : [];

  return (
    <MotionCard index={1} interactive={false} className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-text">Behavioural profile</h2>
          <p className="mt-0.5 text-xs text-text-muted">
            Risk baseline learned from this subscriber&apos;s own activity.
          </p>
        </div>
        <Link
          href={`/profiles?user=${userId}`}
          className="whitespace-nowrap rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-secondary transition hover:border-primary hover:text-text"
        >
          View full profile →
        </Link>
      </div>

      {state === "loading" && (
        <div className="mt-4 space-y-3">
          <div className="h-2 w-full animate-pulse rounded-full bg-bg-elevated" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-bg-elevated" />
            ))}
          </div>
        </div>
      )}

      {state === "error" && (
        <p className="mt-4 rounded-lg border border-dashed border-border bg-surface/40 px-4 py-6 text-center text-sm text-text-muted">
          Behavioural profile is unavailable right now.
        </p>
      )}

      {state === "empty" && (
        <p className="mt-4 rounded-lg border border-dashed border-border bg-surface/40 px-4 py-6 text-center text-sm text-text-muted">
          No behavioural baseline yet — this subscriber hasn&apos;t transacted.
        </p>
      )}

      {state === "ready" && profile && (
        <>
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-text-muted">Baseline confidence</span>
              <span className="num-tabular font-bold" style={{ color: confColor }}>
                {confidencePct}%
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg-elevated">
              <div className="h-full rounded-full transition-all" style={{ width: `${confidencePct}%`, background: confColor }} />
            </div>
            <div className="mt-1 text-[11px] text-text-muted">
              Strengthens with activity · {profile.num_transactions} transactions on file
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniKpi label="Transactions" value={String(profile.num_transactions)} />
            <MiniKpi label="Avg txn" value={`RWF ${formatRWF(profile.avg_amount, { hideSign: true })}`} />
            <MiniKpi label="Flagged" value={String(profile.flagged_count)} />
            <MiniKpi label="Blocked" value={String(profile.blocked_count)} strong />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Peak hours (UTC)</div>
              {peakHours.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {peakHours.map((h) => (
                    <span key={h} className="rounded-md bg-bg-elevated px-2 py-1 text-xs font-semibold text-text num-tabular">
                      {h}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-text-muted">Not enough data.</p>
              )}
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Typical recipients</div>
              {topRecipients.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {topRecipients.map(([phone, count]) => (
                    <li key={phone} className="flex items-center justify-between text-xs">
                      <span className="font-mono text-text">{phone}</span>
                      <span className="text-text-muted num-tabular">{count}×</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-text-muted">No repeat recipients yet.</p>
              )}
            </div>
          </div>

          <div className="mt-3 text-[11px] text-text-muted">
            Last active: {profile.last_transaction_at ? formatRelative(profile.last_transaction_at) : "—"}
          </div>
        </>
      )}
    </MotionCard>
  );
}

function MiniKpi({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{label}</div>
      <div className={`mt-1 text-sm ${strong ? "font-bold text-text" : "font-semibold text-text"}`}>
        {value}
      </div>
    </div>
  );
}

export default function UserReviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [rejectionReason, setRejectionReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!id) return;
    admin
      .user(id)
      .then((u) => {
        setUser(u);
        setLoadError(null);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Failed to load user"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);

  const approve = async () => {
    if (!user) return;
    setActionBusy(true);
    setActionError(null);
    try {
      setUser(await admin.approveUser(user.id));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to approve user");
    } finally {
      setActionBusy(false);
    }
  };

  const reject = async () => {
    if (!user) return;
    if (!rejectionReason.trim()) {
      setActionError("Please provide a rejection reason.");
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      setUser(await admin.rejectUser(user.id, rejectionReason));
      setRejectionReason("");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to reject user");
    } finally {
      setActionBusy(false);
    }
  };

  const toggleActive = async (makeActive: boolean) => {
    if (!user) return;
    setActionBusy(true);
    setActionError(null);
    try {
      setUser(await admin.setUserActive(user.id, makeActive));
    } catch (e) {
      setActionError(
        e instanceof Error ? e.message : `Failed to ${makeActive ? "reactivate" : "suspend"} user`,
      );
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-text-muted">Loading account…</div>;
  }
  if (loadError || !user) {
    return (
      <div className="p-8">
        <EmptyState title="Couldn’t load this account" description={loadError ?? "It may have been removed."} />
        <button onClick={() => router.push("/users")} className="mt-4 text-sm text-primary">
          ← Back to users
        </button>
      </div>
    );
  }

  const status = user.registration_status || "approved";
  const isPendingUser = user.role === "user" && status === "pending_review";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <button
          onClick={() => router.push("/users")}
          className="text-xs text-text-muted hover:text-text transition mb-3"
        >
          ← Users
        </button>
        <div className="flex flex-wrap items-center gap-4">
          {user.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`${API_BASE_URL}${user.avatar_url}`}
              alt={user.full_name}
              className="h-14 w-14 rounded-full border border-secondary/30 object-cover"
            />
          ) : (
            <div className="grid h-14 w-14 place-items-center rounded-full bg-secondary/20 text-secondary text-xl font-bold border border-secondary/30">
              {user.full_name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-text">{user.full_name}</h1>
              <Badge tone={status === "approved" ? "success" : status === "pending_review" ? "warning" : "danger"}>
                {status}
              </Badge>
            </div>
            <p className="text-xs text-text-muted font-mono mt-0.5">ID: {user.id}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Main */}
        <div className="space-y-5 lg:col-span-2">
          <MotionCard index={0} interactive={false} className="p-5">
            <h2 className="text-sm font-semibold text-text">Account details</h2>
            <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Field label="Phone number" value={user.phone ?? "—"} mono />
              <Field label="Email" value={user.email ?? "—"} />
              <Field label="Role" value={<span className="capitalize">{user.role}</span>} />
              <Field label="Registered" value={formatRelative(user.created_at)} />
              <Field
                label="Account"
                value={
                  <Badge tone={user.is_active ? "success" : "danger"}>
                    {user.is_active ? "Active" : "Suspended"}
                  </Badge>
                }
              />
            </div>
            {user.rejection_reason && (
              <div className="mt-4 rounded-lg bg-danger/10 p-4 border border-danger/30 text-danger">
                <span className="text-[10px] font-bold uppercase tracking-wider block mb-1">
                  Previous rejection reason
                </span>
                <p className="text-xs">{user.rejection_reason}</p>
              </div>
            )}
          </MotionCard>

          {/* KYC */}
          <MotionCard index={1} interactive={false} className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-text">KYC verification details</h2>
              {user.id_verified_at ? (
                <Badge tone="success">Verified</Badge>
              ) : user.id_document_url || user.national_id ? (
                <Badge tone="warning">Submitted</Badge>
              ) : (
                <Badge tone="muted">Not submitted</Badge>
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <Field label="ID type" value={idTypeLabel(user.id_type)} />
              <Field label="ID number" value={user.national_id ?? "—"} mono />
            </div>
            <div className="mt-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-2">
                Uploaded ID document
              </span>
              <div className="grid grid-cols-2 gap-4">
                <IdDocThumb label="Front" url={user.id_document_url} />
                <IdDocThumb label="Back" url={user.id_document_back_url} />
              </div>
            </div>
          </MotionCard>

          {/* Behavioural profile (risk baseline) */}
          <BehaviorSection userId={user.id} />

          {/* Account statement (service desk) */}
          <StatementSection
            userId={user.id}
            subscriberName={user.full_name}
            approved={(user.registration_status ?? "approved") === "approved"}
          />
        </div>

        {/* Sidebar — actions */}
        <div className="space-y-5">
          <MotionCard index={0} interactive={false} className="p-5">
            <h2 className="text-sm font-semibold text-text">Decision</h2>

            {actionError && (
              <div className="mt-3 text-xs text-danger bg-danger/10 border border-danger/20 p-3 rounded-lg">
                {actionError}
              </div>
            )}

            {isPendingUser ? (
              <div className="mt-4 space-y-4">
                <button
                  onClick={approve}
                  disabled={actionBusy}
                  className="h-11 w-full rounded-lg bg-success text-[#0B1220] font-semibold hover:brightness-110 disabled:opacity-50 transition"
                >
                  {actionBusy ? "Processing…" : "Approve & Verify"}
                </button>

                <div className="border-t border-border pt-4">
                  <label className="text-xs font-bold text-text-muted block mb-1.5">
                    Comment / reason for rejection
                  </label>
                  <textarea
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="e.g. ID photo blurry / name mismatch / expired document"
                    rows={3}
                    className="w-full rounded-lg border border-border bg-bg-elevated p-2 text-sm text-text outline-none focus:border-danger transition"
                  />
                  <p className="mt-1 text-[11px] text-text-muted">
                    Required to reject — this comment is shown to the user on their phone.
                  </p>
                  <button
                    onClick={reject}
                    disabled={actionBusy || !rejectionReason.trim()}
                    className="mt-2 h-11 w-full rounded-lg border border-danger text-danger font-semibold hover:bg-danger/10 disabled:opacity-50 disabled:hover:bg-transparent transition"
                  >
                    {actionBusy ? "Submitting…" : "Reject registration"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-text-muted">
                  This account is <b className="text-text">{status}</b>.
                </p>
                {user.role === "user" &&
                  (user.is_active ? (
                    <button
                      onClick={() => toggleActive(false)}
                      disabled={actionBusy}
                      className="h-11 w-full rounded-lg border border-danger/60 text-danger font-semibold hover:bg-danger/10 disabled:opacity-50 transition"
                    >
                      {actionBusy ? "Working…" : "Suspend account"}
                    </button>
                  ) : (
                    <button
                      onClick={() => toggleActive(true)}
                      disabled={actionBusy}
                      className="h-11 w-full rounded-lg bg-success text-[#0B1220] font-semibold hover:brightness-110 disabled:opacity-50 transition"
                    >
                      {actionBusy ? "Working…" : "Reactivate account"}
                    </button>
                  ))}
              </div>
            )}
          </MotionCard>
        </div>
      </div>
    </div>
  );
}
