/**
 * Behavioral profiling client — admin/analyst.
 *
 * Self-contained so the page can import without waiting on api.ts stitching.
 */

import { API_BASE_URL, ApiError, getToken } from "@/lib/api";

export type ProfileUserSummary = {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: "user" | "analyst" | "admin";
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
};

export type ProfileTransaction = {
  id: string;
  reference: string;
  kind: string;
  recipient_name: string;
  recipient_phone: string;
  source: string;
  amount: string;
  fee: string;
  total: string;
  status: string;
  risk_score: string | null;
  risk_level: string | null;
  created_at: string;
};

export type BehavioralProfileDTO = {
  user: ProfileUserSummary;
  num_transactions: number;
  total_amount: string;
  avg_amount: string;
  max_amount: string;
  common_hours: Record<string, number>;
  common_recipients: Record<string, number>;
  frequent_billers: Record<string, number>;
  flagged_count: number;
  blocked_count: number;
  last_transaction_at: string | null;
  updated_at: string;
  confidence_score: number;
  recent_transactions: ProfileTransaction[];
};

async function get<T>(path: string): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const url = `${API_BASE_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { headers });
  } catch (err) {
    throw new ApiError(`Network error reaching ${url}`, 0, err);
  }
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (!res.ok) {
    const detail =
      parsed && typeof parsed === "object" && "detail" in parsed
        ? (parsed as { detail: unknown }).detail
        : parsed;
    const message =
      typeof detail === "string" ? detail : `Request failed (${res.status})`;
    throw new ApiError(message, res.status, parsed);
  }
  return parsed as T;
}

export const profiles = {
  get: (userId: string, recentLimit = 20) =>
    get<BehavioralProfileDTO>(
      `/api/v1/admin/profiles/${encodeURIComponent(userId)}?recent_limit=${recentLimit}`,
    ),
};
