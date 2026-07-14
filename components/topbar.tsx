"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { admin, formatRelative, API_BASE_URL, type AdminAlert, type SearchResultItem } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { RiskBadge } from "@/components/badge";

export function Topbar() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [pending, setPending] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<AdminAlert[] | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Load the 5 most recent alerts the first time the panel is opened.
  useEffect(() => {
    if (!notifOpen || notifs !== null) return;
    let cancelled = false;
    admin
      .alerts({ limit: 5 })
      .then((r) => !cancelled && setNotifs(r.items))
      .catch(() => !cancelled && setNotifs([]));
    return () => {
      cancelled = true;
    };
  }, [notifOpen, notifs]);

  // Close the notification panel when clicking outside.
  useEffect(() => {
    if (!notifOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (!notifRef.current?.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [notifOpen]);

  // Poll pending alerts count every 30s so the bell badge stays current.
  useEffect(() => {
    if (!user || user.role === "user") return;
    let cancelled = false;
    const tick = async () => {
      try {
        const r = await admin.alerts({ status: "pending", limit: 1 });
        if (!cancelled) setPending(r.total);
      } catch {
        if (!cancelled) setPending(null);
      }
    };
    void tick();
    const id = setInterval(tick, 12_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [user]);

  // Close user menu when clicking outside.
  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [menuOpen]);

  const initials = (user?.full_name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <header className="sticky top-0 z-20 h-16 border-b border-border bg-bg-elevated/70 backdrop-blur-md">
      <div className="h-full px-6 flex items-center gap-4">
        {/* ── Global search ── */}
        <div className="flex-1 max-w-md mx-auto">
          <GlobalSearch onNavigate={(href) => router.push(href)} />
        </div>

        {/* ── Actions ── */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setNotifOpen((s) => !s)}
              className="relative grid h-9 w-9 place-items-center rounded-lg border border-border bg-surface text-text-secondary hover:text-text hover:border-primary/40 transition"
              title="Notifications"
            >
              <BellIcon className="h-4 w-4" />
              {pending != null && pending > 0 && (
                <span className="absolute -top-1 -right-1 grid h-4 min-w-4 px-1 place-items-center rounded-full bg-danger text-[9px] font-bold text-white">
                  {pending > 99 ? "99+" : pending}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-border bg-surface-elevated overflow-hidden z-30">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <span className="text-sm font-semibold text-text">Notifications</span>
                  {pending != null && pending > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[10px] font-bold text-white">
                      {pending > 99 ? "99+" : pending}
                    </span>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto">
                  {notifs === null ? (
                    <div className="px-4 py-6 text-center text-xs text-text-muted">Loading…</div>
                  ) : notifs.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-text-muted">
                      No notifications yet.
                    </div>
                  ) : (
                    notifs.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push(`/alerts/${a.id}`);
                        }}
                        className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:bg-surface"
                      >
                        <RiskBadge level={a.level} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm text-text">{a.summary}</div>
                          <div className="truncate text-[11px] text-text-muted">
                            {(a.user_name ?? a.user_phone ?? a.user_email ?? "unknown") + " · " + formatRelative(a.created_at)}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <Link
                  href="/alerts"
                  onClick={() => setNotifOpen(false)}
                  className="block border-t border-border px-4 py-2.5 text-center text-sm font-semibold text-primary hover:bg-surface transition"
                >
                  View all notifications
                </Link>
              </div>
            )}
          </div>

          {/* ── User menu ── */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen((s) => !s)}
              className="flex items-center gap-2 h-9 pl-1 pr-2.5 rounded-lg border border-border bg-surface hover:border-primary/40 transition select-none"
            >
              {user?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={
                    user.avatar_url.startsWith("http")
                      ? user.avatar_url
                      : `${API_BASE_URL}${user.avatar_url}`
                  }
                  alt={user.full_name}
                  className="h-7 w-7 rounded-full object-cover border border-secondary/40"
                />
              ) : (
                <span className="grid h-7 w-7 place-items-center rounded-full bg-secondary/30 text-secondary text-xs font-bold border border-secondary/40">
                  {initials || "?"}
                </span>
              )}
              <span className="hidden sm:inline text-xs font-semibold text-text">
                {user?.full_name?.split(/\s+/)[0] ?? "Account"}
              </span>
              <ChevronDownIcon className={`h-3.5 w-3.5 text-text-muted transition-transform ${menuOpen ? "rotate-180" : ""}`} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl border border-border bg-surface-elevated overflow-hidden z-30">
                <div className="px-4 py-3 border-b border-border flex items-center gap-3">
                  {user?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={
                        user.avatar_url.startsWith("http")
                          ? user.avatar_url
                          : `${API_BASE_URL}${user.avatar_url}`
                      }
                      alt={user.full_name}
                      className="h-9 w-9 rounded-full object-cover border border-secondary/40"
                    />
                  ) : (
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary/30 text-secondary text-xs font-bold border border-secondary/40">
                      {initials || "?"}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-text truncate">
                      {user?.full_name ?? "—"}
                    </div>
                    <div className="text-[10px] text-text-muted truncate">
                      {user?.email ?? ""}
                    </div>
                  </div>
                </div>
                <div className="py-1.5">
                  <MenuLink href="/profile" onClick={() => setMenuOpen(false)}>
                    Profile & password
                  </MenuLink>
                </div>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    signOut();
                  }}
                  className="w-full text-left px-4 py-2.5 text-sm font-medium text-danger border-t border-border hover:bg-danger-soft transition"
                >
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

/* ─── Global search ─── */

function GlobalSearch({ onNavigate }: { onNavigate: (href: string) => void }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // ⌘K / Ctrl+K → focus the input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Click-outside → close
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!inputRef.current?.contains(t) && !dropdownRef.current?.contains(t)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  // Debounce input → debounced
  useEffect(() => {
    const id = setTimeout(() => setDebounced(q.trim()), 220);
    return () => clearTimeout(id);
  }, [q]);

  // Fire search when debounced changes
  useEffect(() => {
    if (debounced.length < 2) {
      setResults([]);
      setCounts({});
      setLoading(false);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    admin.search(debounced, 5, ac.signal)
      .then((r) => {
        setResults(r.results);
        setCounts(r.counts);
        setActiveIdx(0);
      })
      .catch(() => {
        // ignored — request was aborted or backend hiccupped
      })
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, [debounced]);

  // Group results by kind for display
  const grouped = useMemo(() => {
    const order: SearchResultItem["kind"][] = ["user", "transaction", "alert"];
    const map: Record<string, SearchResultItem[]> = {};
    for (const r of results) {
      (map[r.kind] ||= []).push(r);
    }
    return order
      .map((kind) => ({ kind, items: map[kind] ?? [] }))
      .filter((g) => g.items.length > 0);
  }, [results]);

  // Flat list lined up with the visual order — used for keyboard nav
  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!flat.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % flat.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + flat.length) % flat.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const pick = flat[activeIdx];
      if (pick) navigate(pick.href);
    }
  };

  const navigate = (href: string) => {
    setOpen(false);
    setQ("");
    setDebounced("");
    onNavigate(href);
  };

  const showDropdown = open && (debounced.length >= 2 || loading);

  return (
    <div className="relative">
      <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted pointer-events-none" />
      <input
        ref={inputRef}
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        placeholder="Search transactions, users, alerts…"
        className="w-full h-9 pl-9 pr-12 rounded-lg border border-border bg-bg/60 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
      />
      {loading && (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-block h-3 w-3 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      )}

      {showDropdown && (
        <div
          ref={dropdownRef}
          className="absolute left-0 right-0 mt-2 max-h-[480px] overflow-y-auto rounded-xl border border-border bg-surface-elevated z-30"
        >
          {debounced.length < 2 ? (
            <div className="px-4 py-6 text-xs text-text-muted text-center">
              Type at least 2 characters to search.
            </div>
          ) : flat.length === 0 && !loading ? (
            <div className="px-4 py-6 text-xs text-text-muted text-center">
              No matches for <span className="text-text font-mono">{debounced}</span>.
            </div>
          ) : (
            <>
              <div className="px-4 py-2 border-b border-border flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Results
                </span>
                <span className="text-[10px] text-text-muted">
                  {(counts.user ?? 0) + (counts.transaction ?? 0) + (counts.alert ?? 0)} matches
                </span>
              </div>
              {grouped.map((g) => (
                <div key={g.kind}>
                  <div className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    {KIND_LABEL[g.kind]}
                  </div>
                  {g.items.map((item) => {
                    const idx = flat.indexOf(item);
                    const isActive = idx === activeIdx;
                    return (
                      <button
                        key={`${item.kind}-${item.id}`}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => navigate(item.href)}
                        className={`group w-full text-left flex items-center gap-3 px-4 py-2 transition ${
                          isActive
                            ? "bg-primary/10"
                            : "hover:bg-surface"
                        }`}
                      >
                        <KindBadge kind={item.kind} />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-text font-medium truncate">
                            {item.label}
                          </div>
                          {item.detail && (
                            <div className="text-xs text-text-muted truncate">
                              {item.detail}
                            </div>
                          )}
                        </div>
                        <ArrowEnter className="h-3.5 w-3.5 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="px-4 py-2 border-t border-border flex items-center gap-4 text-[10px] text-text-muted">
                <span><kbd className="px-1 bg-surface rounded">↑</kbd> <kbd className="px-1 bg-surface rounded">↓</kbd> navigate</span>
                <span><kbd className="px-1 bg-surface rounded">↵</kbd> open</span>
                <span><kbd className="px-1 bg-surface rounded">Esc</kbd> close</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const KIND_LABEL: Record<SearchResultItem["kind"], string> = {
  user: "Subscribers",
  transaction: "Transactions",
  alert: "Alerts",
};

const KIND_TONE: Record<SearchResultItem["kind"], string> = {
  user: "bg-secondary/30 text-secondary border-secondary/40",
  transaction: "bg-primary-soft text-primary border-primary/30",
  alert: "bg-warning-soft text-warning border-warning/30",
};

function KindBadge({ kind }: { kind: SearchResultItem["kind"] }) {
  return (
    <span
      className={`grid h-7 w-7 place-items-center rounded-md border text-[9px] font-bold uppercase tracking-wider shrink-0 ${KIND_TONE[kind]}`}
    >
      {kind === "user" ? "U" : kind === "transaction" ? "TX" : "AL"}
    </span>
  );
}

function MenuLink({
  href,
  onClick,
  children,
}: {
  href: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="block px-4 py-2 text-sm text-text-secondary hover:bg-surface hover:text-text transition"
    >
      {children}
    </Link>
  );
}

/* ─── icons ─── */
const ico = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};
function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...ico}>
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}
function BellIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...ico}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
function ChevronDownIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...ico}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}
function ArrowEnter({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...ico}>
      <polyline points="9 10 4 15 9 20" />
      <path d="M20 4v7a4 4 0 0 1-4 4H4" />
    </svg>
  );
}
