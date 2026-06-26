"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { admin, type SearchResultItem } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

// Map current route → readable breadcrumb. Source-of-truth for visible labels.
const ROUTE_LABELS: Record<string, { section: string; page: string }> = {
  "/dashboard": { section: "Overview", page: "Dashboard" },
  "/my-alerts": { section: "Investigate", page: "My Alerts" },
  "/alerts": { section: "Investigate", page: "All Alerts" },
  "/cases": { section: "Investigate", page: "Case Files" },
  "/users": { section: "Investigate", page: "Subscriber Lookup" },
  "/audit": { section: "Investigate", page: "Audit Logs" },
  "/login-events": { section: "Investigate", page: "Login events" },
  "/rules": { section: "Configure", page: "Rule Management" },
  "/admin-users": { section: "Configure", page: "User Management" },
  "/risk-engine": { section: "Configure", page: "Model Performance" },
  "/analytics": { section: "Configure", page: "Reports & Analytics" },
  "/settings": { section: "Configure", page: "System Settings" },
  "/my-performance": { section: "Personal", page: "My Performance" },
  "/profile": { section: "Personal", page: "Profile & Password" },
  "/transactions": { section: "Investigate", page: "Transactions" },
  "/anomalies": { section: "Investigate", page: "Anomalies" },
  "/profiles": { section: "Investigate", page: "Profiles" },
  "/operations": { section: "Configure", page: "Operations" },
  "/feedback": { section: "Configure", page: "Feedback" },
  "/security": { section: "Configure", page: "Security" },
};

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [pending, setPending] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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

  const crumb = ROUTE_LABELS[pathname] ?? { section: "SafePayAI", page: pathname };
  const initials = (user?.full_name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <header className="sticky top-0 z-20 h-16 border-b border-border bg-bg-elevated/70 backdrop-blur-md">
      <div className="h-full px-6 flex items-center gap-4">
        {/* ── Breadcrumb ── */}
        <nav className="flex items-center gap-2 text-sm min-w-0 shrink-0">
          <span className="text-text-muted hidden md:inline">{crumb.section}</span>
          <span className="text-text-muted hidden md:inline">/</span>
          <span className="text-text font-semibold truncate">{crumb.page}</span>
        </nav>

        {/* ── Global search ── */}
        <div className="flex-1 max-w-md mx-auto">
          <GlobalSearch onNavigate={(href) => router.push(href)} />
        </div>

        {/* ── Actions ── */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/alerts"
            className="relative grid h-9 w-9 place-items-center rounded-lg border border-border bg-surface text-text-secondary hover:text-text hover:border-primary/40 transition"
            title="Pending alerts"
          >
            <BellIcon className="h-4 w-4" />
            {pending != null && pending > 0 && (
              <span className="absolute -top-1 -right-1 grid h-4 min-w-4 px-1 place-items-center rounded-full bg-danger text-[9px] font-bold text-white">
                {pending > 99 ? "99+" : pending}
              </span>
            )}
          </Link>

          <button
            className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-surface text-text-secondary hover:text-text hover:border-primary/40 transition"
            title="Help"
          >
            <HelpIcon className="h-4 w-4" />
          </button>

          {/* ── User menu ── */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen((s) => !s)}
              className="flex items-center gap-2 h-9 pl-1 pr-2.5 rounded-lg border border-border bg-surface hover:border-primary/40 transition"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-secondary/30 text-secondary text-xs font-bold border border-secondary/40">
                {initials || "?"}
              </span>
              <span className="hidden sm:inline text-xs font-semibold text-text">
                {user?.full_name?.split(/\s+/)[0] ?? "Account"}
              </span>
              <ChevronDownIcon className={`h-3.5 w-3.5 text-text-muted transition-transform ${menuOpen ? "rotate-180" : ""}`} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl border border-border bg-surface-elevated shadow-elevated overflow-hidden">
                <div className="px-4 py-3 border-b border-border">
                  <div className="text-sm font-semibold text-text truncate">
                    {user?.full_name ?? "—"}
                  </div>
                  <div className="text-xs text-text-muted truncate">
                    {user?.email}
                  </div>
                  <div className="mt-2 inline-flex px-2 py-0.5 rounded-md bg-primary-soft text-primary text-[10px] font-bold uppercase tracking-wider">
                    {user?.role}
                  </div>
                </div>
                <div className="py-1.5">
                  <MenuLink href="/profile" onClick={() => setMenuOpen(false)}>
                    Profile & password
                  </MenuLink>
                  <MenuLink href="/my-performance" onClick={() => setMenuOpen(false)}>
                    My performance
                  </MenuLink>
                </div>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    signOut();
                  }}
                  className="w-full text-left px-4 py-2.5 text-sm font-medium text-danger border-t border-border hover:bg-danger-soft transition"
                >
                  Sign out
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
      {!loading && (
        <kbd className="hidden md:inline absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold tracking-wider text-text-muted bg-surface border border-border rounded px-1.5 py-0.5">
          ⌘K
        </kbd>
      )}
      {loading && (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-block h-3 w-3 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      )}

      {showDropdown && (
        <div
          ref={dropdownRef}
          className="absolute left-0 right-0 mt-2 max-h-[480px] overflow-y-auto rounded-xl border border-border bg-surface-elevated shadow-elevated z-30"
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
function HelpIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...ico}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.3-1 .9-1 1.7" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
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
