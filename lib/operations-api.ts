/**
 * Typed client for the Operations & Bandwidth admin endpoints.
 *
 * Self-contained: duplicates the small bits of fetch + token plumbing from
 * @/lib/api so this module can stand alone before the stitch step folds the
 * `operations` export into the main api client.
 */

const API_BASE_URL =
  (process.env.NEXT_PUBLIC_API_URL as string | undefined) ?? "http://127.0.0.1:8000";

const TOKEN_KEY = "safepay.admin.token";

function readToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export type ThroughputPoint = {
  minute: string;
  transactions: number;
};

export type OperationsHealth = {
  api_ok: boolean;
  ml_loaded: boolean;
  model_version: string | null;
  txn_count_60m: number;
  txn_count_24h: number;
  alerts_count_24h: number;
  blocked_count_24h: number;
  avg_txns_per_min_last_60m: number;
  active_accounts: number;
  server_time: string;
  throughput_60m: ThroughputPoint[];
};

export type PingResult = {
  ok: boolean;
  status: number;
  latency_ms: number;
  body: unknown;
};

async function authedJson<T>(path: string): Promise<T> {
  const token = readToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Request to ${path} failed (${res.status}): ${text.slice(0, 200)}`,
    );
  }
  return (await res.json()) as T;
}

export const operations = {
  /** Aggregated platform health + throughput series. */
  health: () => authedJson<OperationsHealth>("/api/v1/admin/operations/health"),

  /**
   * Hits the public /health endpoint and measures wall-clock latency.
   * Used to give operators a live readout of API reachability.
   */
  ping: async (): Promise<PingResult> => {
    const started = performance.now();
    try {
      const res = await fetch(`${API_BASE_URL}/health`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const latency = performance.now() - started;
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      return {
        ok: res.ok,
        status: res.status,
        latency_ms: Math.round(latency),
        body,
      };
    } catch (err) {
      const latency = performance.now() - started;
      return {
        ok: false,
        status: 0,
        latency_ms: Math.round(latency),
        body: err instanceof Error ? err.message : String(err),
      };
    }
  },
};
