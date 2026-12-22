/* =========================================================
   Client for the backend AI service (/api/*).
   The AI key lives only on the server; this file only
   sends the signed-in user's Supabase access token.
   ========================================================= */

import { normalizeAnswers } from "../data/onboarding";
import type { CheckinFeedback, CheckinRow, MissionRow, WeeklyReportRow } from "./database.types";
import { supabase } from "./supabase";

export type Personality = "STRICT" | "SAVAGE" | "FLIRTY" | "SUPPORTIVE" | "MIXED";

export const PERSONALITY_LABELS: Record<Personality, string> = {
  STRICT: "Strict",
  SAVAGE: "Savage",
  FLIRTY: "Lightly flirty",
  SUPPORTIVE: "Supportive",
  MIXED: "Mixed",
};

/** Maps the saved onboarding preferences to one of the four coaching personalities. */
export function personalityFromAnswers(raw: unknown): Personality {
  const answers = normalizeAnswers(raw);
  const tone = answers.aiTone.toUpperCase();
  if (tone === "STRICT" || tone === "SAVAGE" || tone === "FLIRTY" || tone === "SUPPORTIVE" || tone === "MIXED") {
    return tone;
  }
  if (
    answers.accountabilityStyle === "strict" ||
    answers.challengeIntensity === "firm" ||
    answers.challengeIntensity === "relentless"
  ) {
    return "STRICT";
  }
  return "SUPPORTIVE";
}

export class AiApiError extends Error {
  status: number;
  code: string;
  retryAfterSeconds: number | undefined;

  constructor(status: number, code: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "AiApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");

async function getAccessToken(): Promise<string> {
  if (!supabase) {
    throw new AiApiError(0, "NOT_CONFIGURED", "Supabase is not connected. Add your keys to .env.local first.");
  }
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) {
    throw new AiApiError(401, "NOT_AUTHENTICATED", "Your session has expired. Please sign in again.");
  }
  return token;
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const token = await getAccessToken();

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AiApiError(
      0,
      "NETWORK",
      "We could not reach the AI service. Check that the backend is running (bun run dev:api) and try again.",
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON reply (for example a proxy error page).
  }

  if (!response.ok) {
    const err = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    const retryAfter = Number(response.headers.get("retry-after"));
    if (err?.code === "NOT_AUTHENTICATED" || response.status === 401) {
      // Keep the local session in sync when Supabase rejects the token.
      if (supabase) void supabase.auth.getSession();
    }
    throw new AiApiError(
      response.status,
      err?.code ?? "AI_ERROR",
      err?.message ?? "The AI service returned an error. Please try again.",
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    );
  }

  return payload as T;
}

/* ---------- Chat ---------- */

export type ChatProposalAction = "reschedule" | "reduce" | "cancel";

export type ChatMissionProposal = {
  mission_id: string;
  title: string;
  action: ChatProposalAction;
  suggested_date: string | null;
  suggested_minutes: number | null;
  reason: string;
};

export type ChatResponse = {
  conversationId: string;
  conversationTitle: string;
  personality: Personality;
  personalityStyles: Personality[];
  model: string;
  userMessage: { id: string; content: string; createdAt: string };
  assistantMessage: {
    id: string;
    content: string;
    createdAt: string;
    proposals: ChatMissionProposal[];
  };
};

export function sendChatMessage(input: {
  conversationId: string | null;
  message: string;
  personality?: Personality;
}): Promise<ChatResponse> {
  return postJson<ChatResponse>("/api/chat", input);
}

/* ---------- Chat: apply confirmed mission changes ---------- */

export type AppliedChatChange = {
  mission_id: string;
  title: string;
  action: ChatProposalAction;
  summary: string;
};

export type FailedChatChange = {
  mission_id: string;
  title: string;
  message: string;
};

export type ApplyChatChangesResponse = {
  messageId: string;
  applied: AppliedChatChange[];
  failed: FailedChatChange[];
  systemMessage: { id: string; content: string; createdAt: string };
};

/** Applies the mission changes proposed on one assistant message after the user confirms. */
export function applyChatMissionChanges(input: { messageId: string }): Promise<ApplyChatChangesResponse> {
  return postJson<ApplyChatChangesResponse>("/api/chat/mission-changes", input);
}

/* ---------- Daily mission generation ---------- */

export type PlanAdaptation = {
  mode: "gentle" | "steady" | "stretch";
  reason: string;
  target_count: number;
  total_minutes: number;
  available_minutes: number;
};

export type GenerateMissionsResponse = {
  date: string;
  model: string;
  personality: Personality;
  adaptation: PlanAdaptation;
  missions: MissionRow[];
  skipped_duplicates: number;
  replaced: number;
};

export function generateMissions(
  input: {
    date?: string;
    count?: number;
    personality?: Personality;
    /** Replace today's open AI missions with a fresh plan. */
    replace?: boolean;
  } = {},
) {
  return postJson<GenerateMissionsResponse>("/api/missions/generate", input);
}

/* ---------- Check-in analysis ---------- */

export type AnalyzeCheckinResponse = {
  checkinId: string;
  entryDate: string;
  personality: Personality;
  model: string;
  feedback: CheckinFeedback;
};

export function analyzeCheckin(input: { checkinId?: string; entryDate?: string; personality?: Personality } = {}) {
  return postJson<AnalyzeCheckinResponse>("/api/checkins/analyze", input);
}

/* ---------- Weekly report ---------- */

export type WeeklyReportResponse = {
  report: WeeklyReportRow;
  model: string;
  personality: Personality;
};

export function generateWeeklyReport(input: { weekStart?: string; personality?: Personality } = {}) {
  return postJson<WeeklyReportResponse>("/api/reports/weekly", input);
}

/* ---------- Health ---------- */

export type ApiHealth = {
  ok: boolean;
  service: string;
  ai: { configured: boolean; provider: string; model: string };
  supabase: { configured: boolean };
};

export async function getApiHealth(): Promise<ApiHealth> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/health`);
  } catch {
    throw new AiApiError(0, "NETWORK", "The AI service is not reachable. Start it with bun run dev:api.");
  }
  if (!response.ok) throw new AiApiError(response.status, "HEALTH_FAILED", "The AI service health check failed.");
  return (await response.json()) as ApiHealth;
}

export type { CheckinRow };
