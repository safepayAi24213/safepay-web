"use client";

import { useEffect, useState } from "react";

import { system, type SystemInfo } from "@/lib/api";
import { PageHeader, Card, CardHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";

const tones = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  muted: "text-text-muted",
  primary: "text-primary",
} as const;

function StatusDot({ tone }: { tone: keyof typeof tones }) {
  const map = {
    success: "bg-success",
    warning: "bg-warning",
    danger: "bg-danger",
    muted: "bg-text-muted",
    primary: "bg-primary",
  };
  return <span className={`block h-1.5 w-1.5 rounded-full ${map[tone]}`} />;
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-border first:border-t-0 text-sm">
      <span className="text-text-muted uppercase text-[11px] tracking-wider font-semibold">
        {label}
      </span>
      <span className="text-text font-medium">{children}</span>
    </div>
  );
}

export default function SettingsPage() {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    system
      .info()
      .then((r) => {
        if (!cancelled) setInfo(r);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && !info) {
    return (
      <div>
        <PageHeader title="System Settings" subtitle="Loading platform configuration…" />
        <Card className="p-8 text-sm text-text-muted">Connecting to the API…</Card>
      </div>
    );
  }

  if (error || !info) {
    return (
      <div>
        <PageHeader title="System Settings" />
        <Card className="p-8">
          <div className="text-danger font-semibold">Couldn't load system info</div>
          <div className="text-xs text-text-muted mt-2">{error ?? "Unknown error"}</div>
        </Card>
      </div>
    );
  }

  const envTone: keyof typeof tones =
    info.environment === "production"
      ? "danger"
      : info.environment === "staging"
        ? "warning"
        : "primary";

  const totalUsers =
    info.users_by_role.user +
    info.users_by_role.analyst +
    info.users_by_role.admin +
    info.users_by_role.compliance;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="System Settings"
        subtitle="Live platform configuration — read directly from the running API and database."
      />

      {/* ── Top strip: environment + version ──────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MotionCard index={0} interactive={false}>
          <div className="p-5">
            <div className="text-[11px] uppercase tracking-widest text-text-muted font-bold">
              Environment
            </div>
            <div className={`mt-1 text-2xl font-bold capitalize ${tones[envTone]}`}>
              {info.environment}
            </div>
            <div className="mt-1 text-xs text-text-muted">
              Debug mode {info.debug ? "ON" : "OFF"}
            </div>
          </div>
        </MotionCard>

        <MotionCard index={1} interactive={false}>
          <div className="p-5">
            <div className="text-[11px] uppercase tracking-widest text-text-muted font-bold">
              API
            </div>
            <div className="mt-1 text-2xl font-bold text-text">{info.app_name}</div>
            <div className="mt-1 text-xs text-text-muted">
              v{info.api_version} · Python {info.python_version}
            </div>
          </div>
        </MotionCard>

        <MotionCard index={2} interactive={false}>
          <div className="p-5">
            <div className="text-[11px] uppercase tracking-widest text-text-muted font-bold">
              Database
            </div>
            <div className="mt-1 text-2xl font-bold uppercase text-text">
              {info.db_url_kind}
            </div>
            <div className="mt-1 text-xs text-text-muted">
              {info.transactions_total.toLocaleString()} transactions stored
            </div>
          </div>
        </MotionCard>
      </div>

      {/* ── Detail cards ────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader title="People" subtitle={`${totalUsers.toLocaleString()} accounts total`} />
          <Row label="Mobile users">
            <span className="num-tabular">{info.users_by_role.user.toLocaleString()}</span>
          </Row>
          <Row label="Analysts">
            <span className="num-tabular">{info.users_by_role.analyst.toLocaleString()}</span>
          </Row>
          <Row label="Compliance">
            <span className="num-tabular">{info.users_by_role.compliance.toLocaleString()}</span>
          </Row>
          <Row label="Admins">
            <span className="num-tabular">{info.users_by_role.admin.toLocaleString()}</span>
          </Row>
          <Row label="Bootstrap admin">
            <span className="font-mono text-xs">{info.bootstrap_admin_email}</span>
          </Row>
        </Card>

        <Card>
          <CardHeader
            title="Fraud signals"
            subtitle={`${info.alerts_total.toLocaleString()} alerts lifetime`}
          />
          <Row label="Pending">
            <span className="inline-flex items-center gap-2">
              <StatusDot tone="warning" />
              <span className="num-tabular">
                {info.alerts_by_status.pending.toLocaleString()}
              </span>
            </span>
          </Row>
          <Row label="Confirmed by user">
            <span className="inline-flex items-center gap-2">
              <StatusDot tone="primary" />
              <span className="num-tabular">
                {info.alerts_by_status.confirmed.toLocaleString()}
              </span>
            </span>
          </Row>
          <Row label="Reported as fraud">
            <span className="inline-flex items-center gap-2">
              <StatusDot tone="danger" />
              <span className="num-tabular">
                {info.alerts_by_status.reported.toLocaleString()}
              </span>
            </span>
          </Row>
          <Row label="Auto-blocked">
            <span className="inline-flex items-center gap-2">
              <StatusDot tone="success" />
              <span className="num-tabular">
                {info.alerts_by_status.auto_blocked.toLocaleString()}
              </span>
            </span>
          </Row>
        </Card>

        <Card>
          <CardHeader
            title="Rules engine"
            subtitle={`${info.rules_active}/${info.rules_total} active`}
          />
          <Row label="Total rules">
            <span className="num-tabular">{info.rules_total}</span>
          </Row>
          <Row label="Active rules">
            <span className="num-tabular text-success">{info.rules_active}</span>
          </Row>
          <Row label="Disabled">
            <span className="num-tabular text-text-muted">
              {Math.max(0, info.rules_total - info.rules_active)}
            </span>
          </Row>
        </Card>

        <Card>
          <CardHeader
            title="Billers / Merchants"
            subtitle="Currently routable via bill-pay"
          />
          <Row label="Active billers">
            <span className="num-tabular text-success">{info.billers_active}</span>
          </Row>
          <Row label="Server started">
            <span className="text-xs text-text-muted">
              {info.server_started_at
                ? new Date(info.server_started_at).toLocaleString()
                : "—"}
            </span>
          </Row>
        </Card>
      </div>

      {/* ── Caveat ──────────────────────────────────────────────────── */}
      <Card className="p-5">
        <div className="text-xs text-text-muted leading-relaxed">
          This page reflects the <span className="text-text-secondary font-semibold">live</span>{" "}
          state of the API. To rotate the bootstrap admin or change SMS / mobile-money credentials,
          update the backend{" "}
          <code className="font-mono text-text-secondary bg-bg-elevated px-1.5 py-0.5 rounded">
            .env
          </code>{" "}
          and restart the server — there is no in-app override by design (compliance).
        </div>
      </Card>
    </div>
  );
}
