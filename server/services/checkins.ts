import type { SupabaseClient } from "@supabase/supabase-js";
import { loadUserContext } from "../context";
import { createChatCompletion } from "../deepseek";
import { HttpError, parseJsonFromModel } from "../http";
import { PERSONALITIES, normalizePersonality, type Personality } from "../personalities";
import { addDaysIso, buildSystemPrompt, clip, isIsoDate } from "../prompts";

export type AnalyzeCheckinInput = {
  db: SupabaseClient;
  userId: string;
  checkinId?: string | null;
  entryDate?: string | null;
  personalityOverride?: string | null;
};

type CheckinRecord = {
  id: string;
  entry_date: string;
  mood: number | null;
  energy: number | null;
  win: string;
  missed: string;
  miss_reason: string;
  blocker: string;
  tomorrow_focus: string;
  note: string;
  ai_feedback: unknown;
};

type TodayMission = {
  id: string;
  title: string;
  status: string;
  category: string;
  priority: string;
  estimated_minutes: number | null;
  difficulty: number | null;
  completion_criteria: string;
  goal_id: string | null;
};

type UpcomingMission = {
  id: string;
  mission_date: string;
  title: string;
  estimated_minutes: number | null;
  difficulty: number | null;
  category: string;
};

type PastCheckin = {
  entry_date: string;
  mood: number | null;
  energy: number | null;
  win: string;
  missed: string;
  miss_reason: string;
  today_focus_note?: string;
  ai_feedback: unknown;
};

type CheckinMissType = "procrastination" | "genuine_difficulty" | "mixed" | "nothing_missed" | "unclear";
type MissionAdjustmentAction = "reschedule" | "reduce" | "replace" | "cancel";

type CheckinMissionAdjustment = {
  mission_id: string | null;
  title: string;
  action: MissionAdjustmentAction;
  suggested_date: string | null;
  suggested_minutes: number | null;
  reason: string;
};

type CheckinFeedback = {
  headline: string;
  assessment: string;
  performance_score: number | null;
  achievements: string[];
  patterns: string[];
  miss_analysis: { type: CheckinMissType; explanation: string };
  energy_read: string;
  next_steps: string[];
  mission_adjustments: CheckinMissionAdjustment[];
};

const MISS_TYPES: CheckinMissType[] = ["procrastination", "genuine_difficulty", "mixed", "nothing_missed", "unclear"];
const ADJUSTMENT_ACTIONS: MissionAdjustmentAction[] = ["reschedule", "reduce", "replace", "cancel"];

function schemaNotReady(): HttpError {
  return new HttpError(
    503,
    "SCHEMA_NOT_READY",
    "Run the latest supabase/schema.sql (migration 0006) so check-in reports and Zaza feedback can be saved.",
  );
}

function isMissingColumn(error: { code?: string | null; message?: string | null } | null): boolean {
  if (!error) return false;
  const code = String(error.code ?? "");
  const message = String(error.message ?? "");
  return code === "42703" || code === "PGRST204" || /missed|miss_reason|ai_feedback/.test(message);
}

function toStringArray(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const text = clip(item, maxLength);
    if (text.length >= 3) out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function toScore(value: unknown): number | null {
  if (value == null) return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(10, Math.max(1, Math.round(n)));
}

/**
 * Evaluates a saved daily check-in with DeepSeek against the user's real
 * missions, recent check-ins and profile. Stores the structured feedback on
 * the check-in row and returns it.
 */
export async function runCheckinAnalysis(input: AnalyzeCheckinInput) {
  const { db, userId } = input;

  // Make sure the report columns exist before any AI work.
  const probe = await db.from("checkins").select("id, missed, miss_reason, ai_feedback").limit(1);
  if (probe.error) {
    if (isMissingColumn(probe.error)) throw schemaNotReady();
    throw new HttpError(500, "DATABASE_ERROR", "Could not read your check-ins. Please try again.");
  }

  const base = db
    .from("checkins")
    .select("id, entry_date, mood, energy, win, missed, miss_reason, blocker, tomorrow_focus, note, ai_feedback")
    .eq("user_id", userId);

  let query = base;
  if (input.checkinId) {
    query = query.eq("id", input.checkinId);
  } else if (isIsoDate(input.entryDate)) {
    query = query.eq("entry_date", input.entryDate);
  } else {
    query = query.order("entry_date", { ascending: false }).limit(1);
  }

  const { data: checkinData, error: checkinError } = await query.maybeSingle();
  if (checkinError) throw new HttpError(500, "DATABASE_ERROR", "We could not load that check-in. Please try again.");
  if (!checkinData) {
    throw new HttpError(404, "CHECKIN_NOT_FOUND", "No check-in found yet. Save a daily check-in first.");
  }
  const checkin = checkinData as CheckinRecord;
  const date = checkin.entry_date;

  const windowEnd = addDaysIso(date, 14);
  const [context, todayRes, upcomingRes, historyRes] = await Promise.all([
    loadUserContext(db, userId),
    db
      .from("missions")
      .select("id, title, status, category, priority, estimated_minutes, difficulty, completion_criteria, goal_id")
      .eq("user_id", userId)
      .eq("mission_date", date)
      .order("sort_order", { ascending: true }),
    db
      .from("missions")
      .select("id, mission_date, title, estimated_minutes, difficulty, category")
      .eq("user_id", userId)
      .in("status", ["planned", "in_progress", "rescheduled"])
      .gt("mission_date", date)
      .lte("mission_date", windowEnd)
      .order("mission_date", { ascending: true })
      .limit(15),
    db
      .from("checkins")
      .select("entry_date, mood, energy, win, missed, miss_reason, ai_feedback")
      .eq("user_id", userId)
      .lt("entry_date", date)
      .order("entry_date", { ascending: false })
      .limit(7),
  ]);

  const firstError = todayRes.error ?? upcomingRes.error ?? historyRes.error;
  if (firstError) throw new HttpError(500, "DATABASE_ERROR", "We could not load your recent activity. Please try again.");

  const todayMissions = (todayRes.data ?? []) as TodayMission[];
  const upcomingMissions = (upcomingRes.data ?? []) as UpcomingMission[];
  const history = (historyRes.data ?? []) as PastCheckin[];

  const requested = String(input.personalityOverride ?? "").trim().toUpperCase();
  const personality: Personality = (PERSONALITIES as string[]).includes(requested)
    ? normalizePersonality(requested)
    : context.personality;

  const goalTitleById = new Map(context.goals.map((g) => [g.id, g.title]));
  const doneToday = todayMissions.filter((m) => m.status === "completed");
  const skippedToday = todayMissions.filter((m) => m.status === "skipped");
  const openToday = todayMissions.filter((m) => m.status === "planned" || m.status === "in_progress" || m.status === "rescheduled");

  const system = buildSystemPrompt({
    task: `Evaluate the daily check-in report for ${date}. Judge the user's real performance, explain what is happening, and give honest, useful feedback.`,
    personality,
    context: context.text,
    neverJokeAbout: context.neverJokeAbout,
    extraRules:
      "Reply with valid JSON only, no extra text. Shape: " +
      '{"headline":"max 90 characters, one honest line that sums up the day",' +
      '"assessment":"3 to 5 sentences evaluating actual performance against today\'s missions and recent history, in your personality",' +
      '"performance_score":number from 1 to 10 or null,' +
      '"achievements":["0 to 3 specific things the user really did, taken only from the data; empty array if nothing real was done"],' +
      '"patterns":["0 to 3 recurring patterns across recent check-ins and missions, each with evidence from the data; empty array if none yet"],' +
      '"miss_analysis":{"type":"procrastination|genuine_difficulty|mixed|nothing_missed|unclear","explanation":"1 to 3 sentences separating avoidance from real obstacles, using the user\'s stated reason and the evidence"},' +
      '"energy_read":"1 to 2 sentences about the user\'s energy and feelings that respects rest and exhaustion",' +
      '"next_steps":["1 to 3 realistic, concrete next steps for tomorrow"],' +
      '"mission_adjustments":[{"mission_id":"id from UPCOMING OPEN MISSIONS or null","title":"exact mission title","action":"reschedule|reduce|replace|cancel","suggested_date":"YYYY-MM-DD or null","suggested_minutes":number or null,"reason":"short why"}]}. ' +
      "Rules: " +
      "1) Use ONLY real events and numbers from the data. Never invent missions, numbers, goals or events. " +
      "2) Judge performance honestly. Name missed missions plainly in your style, but never humiliate, insult, demean or mock the person's worth, body, family, money, health or faith. " +
      "3) Recognise achievements only when specific real actions are in the data. Never praise blindly and never praise what was not done. " +
      "4) Never encourage overworking, skipping sleep or meals, or pushing through illness. " +
      "5) Judge procrastination vs genuine difficulty fairly. If the reason is illness, exhaustion, injury, a family emergency, caregiving, grief, a mental health crisis or another real obstacle, choose genuine_difficulty or mixed as the evidence fits, protect the user's rest, and do not push more work. " +
      "6) If the user missed nothing, use nothing_missed and say so plainly. If evidence is too thin to judge, use unclear. " +
      "7) Suggest mission_adjustments only when the check-in, energy or recent performance clearly calls for them. At most 3. Only reference missions listed under UPCOMING OPEN MISSIONS. suggested_date must be after the check-in date and at most 14 days later. Use reduce with suggested_minutes for an easier version on a hard day. Otherwise return an empty array. " +
      "8) next_steps must fit the user's real energy, schedule and current missions. On a low-energy or hard day, make them smaller and include rest. " +
      "9) Patterns need at least two data points. If there is not enough history, say so briefly and keep patterns empty. " +
      "10) Headline, assessment and next steps must refer to this specific check-in, never generic motivational quotes.",
  });

  const formatFeedbackHint = (raw: unknown): string => {
    if (!raw || typeof raw !== "object") return "";
    const headline = clip((raw as Record<string, unknown>).headline, 90);
    return headline ? ` [previous Zaza verdict: ${headline}]` : "";
  };

  const userPrompt = [
    `DAILY CHECK-IN REPORT for ${date}`,
    `1. What did you complete today? ${checkin.win ? clip(checkin.win, 800) : "not given"}`,
    `2. What did you miss? ${checkin.missed ? clip(checkin.missed, 800) : "not given"}`,
    `3. Why did you miss it? ${checkin.miss_reason ? clip(checkin.miss_reason, 600) : "not given"}`,
    `4. Energy: ${checkin.energy != null ? `${checkin.energy}/10` : "not given"}`,
    `5. Feeling (mood): ${checkin.mood != null ? `${checkin.mood}/10` : "not given"}${checkin.note ? ` — ${clip(checkin.note, 400)}` : ""}`,
    checkin.blocker ? `Extra note: ${clip(checkin.blocker, 300)}` : "",
    checkin.tomorrow_focus ? `Stated focus for tomorrow: ${clip(checkin.tomorrow_focus, 300)}` : "",
    "",
    `TODAY'S MISSIONS for ${date} (${doneToday.length} completed, ${skippedToday.length} skipped, ${openToday.length} still open${todayMissions.length === 0 ? "; no missions were planned" : ""}):`,
    todayMissions.length === 0
      ? "- None planned."
      : todayMissions
          .map(
            (m) =>
              `- [${m.status}] ${clip(m.title, 120)} (${m.category}, ${m.estimated_minutes ?? "?"} min, difficulty ${m.difficulty ?? "?"}, priority ${m.priority}` +
              `${m.goal_id && goalTitleById.get(m.goal_id) ? `, goal: ${clip(goalTitleById.get(m.goal_id), 80)}` : ""}` +
              `${m.completion_criteria ? `, done when: ${clip(m.completion_criteria, 140)}` : ""})`,
          )
          .join("\n"),
    "",
    "UPCOMING OPEN MISSIONS (use these ids if you suggest adjustments):",
    upcomingMissions.length === 0
      ? "- None."
      : upcomingMissions
          .map(
            (m) =>
              `- ${m.id} | ${m.mission_date} | ${clip(m.title, 120)} | ${m.estimated_minutes ?? "?"} min | difficulty ${m.difficulty ?? "?"} | ${m.category}`,
          )
          .join("\n"),
    "",
    "PREVIOUS CHECK-INS (newest first):",
    history.length === 0
      ? "- No earlier check-ins."
      : history
          .map(
            (c) =>
              `- ${c.entry_date}: mood ${c.mood != null ? `${c.mood}/10` : "?"}, energy ${c.energy != null ? `${c.energy}/10` : "?"}; ` +
              `completed: ${c.win ? clip(c.win, 180) : "not given"}; missed: ${c.missed ? clip(c.missed, 180) : "not given"}; ` +
              `why: ${c.miss_reason ? clip(c.miss_reason, 160) : "not given"}${formatFeedbackHint(c.ai_feedback)}`,
          )
          .join("\n"),
    "",
    "Return only the JSON object.",
  ]
    .filter((line) => line !== "")
    .join("\n");

  const result = await createChatCompletion({
    messages: [
      { role: "system", content: system },
      { role: "user", content: userPrompt },
    ],
    json: true,
    temperature: personality === "STRICT" ? 0.55 : 0.7,
    maxTokens: 1500,
  });

  /* ---------- Validate the model output ---------- */
  const raw = parseJsonFromModel(result.content) as Record<string, unknown>;
  const headline = clip(raw.headline, 90);
  const assessment = clip(raw.assessment, 1100);
  const energyRead = clip(raw.energy_read, 600);
  const rawMiss = (raw.miss_analysis && typeof raw.miss_analysis === "object" ? raw.miss_analysis : {}) as Record<string, unknown>;
  const rawMissType = String(rawMiss.type ?? "").trim().toLowerCase();
  const missType: CheckinMissType = (MISS_TYPES as string[]).includes(rawMissType) ? (rawMissType as CheckinMissType) : "unclear";
  const missExplanation = clip(rawMiss.explanation, 500);

  if (!headline || !assessment || !energyRead || !missExplanation) {
    throw new HttpError(502, "AI_INVALID_RESPONSE", "The AI service did not return usable feedback. Please try again.");
  }

  const upcomingById = new Map(upcomingMissions.map((m) => [m.id, m]));
  const upcomingByTitle = new Map(upcomingMissions.map((m) => [m.title.trim().toLowerCase(), m]));
  const adjustments: CheckinMissionAdjustment[] = [];
  const rawAdjustments = Array.isArray(raw.mission_adjustments) ? raw.mission_adjustments : [];
  const latestAllowed = addDaysIso(date, 14);

  for (const item of rawAdjustments) {
    if (adjustments.length >= 3) break;
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const rawAction = String(a.action ?? "").trim().toLowerCase();
    if (!(ADJUSTMENT_ACTIONS as string[]).includes(rawAction)) continue;
    const action = rawAction as MissionAdjustmentAction;

    const rawId = typeof a.mission_id === "string" ? a.mission_id.trim() : "";
    const rawTitle = typeof a.title === "string" ? a.title.trim().toLowerCase() : "";
    const target = (rawId && upcomingById.get(rawId)) || (rawTitle && upcomingByTitle.get(rawTitle)) || null;
    if (!target) continue; // only real, still-open upcoming missions can be adjusted
    if (adjustments.some((x) => x.mission_id === target.id)) continue;

    const reason = clip(a.reason, 220);
    if (!reason) continue;

    let suggestedDate: string | null = null;
    if (action === "reschedule") {
      if (!isIsoDate(a.suggested_date) || a.suggested_date <= date || a.suggested_date > latestAllowed) continue;
      suggestedDate = a.suggested_date;
    }

    let suggestedMinutes: number | null = null;
    if (action === "reduce") {
      const n = typeof a.suggested_minutes === "number" ? a.suggested_minutes : Number(a.suggested_minutes);
      if (!Number.isFinite(n)) continue;
      suggestedMinutes = Math.min(120, Math.max(5, Math.round(n)));
      if (target.estimated_minutes != null && suggestedMinutes >= target.estimated_minutes) {
        // A "reduce" that is not shorter is not an adjustment.
        suggestedMinutes = Math.max(5, target.estimated_minutes - 5);
      }
    }

    adjustments.push({
      mission_id: target.id,
      title: target.title,
      action,
      suggested_date: suggestedDate,
      suggested_minutes: suggestedMinutes,
      reason,
    });
  }

  const feedback: CheckinFeedback = {
    headline,
    assessment,
    performance_score: toScore(raw.performance_score),
    achievements: toStringArray(raw.achievements, 3, 180),
    patterns: toStringArray(raw.patterns, 3, 240),
    miss_analysis: { type: missType, explanation: missExplanation },
    energy_read: energyRead,
    next_steps: toStringArray(raw.next_steps, 3, 220),
    mission_adjustments: adjustments,
  };

  const now = new Date().toISOString();
  const { error: saveError } = await db
    .from("checkins")
    .update({
      ai_insight: clip(assessment, 1000),
      ai_insight_at: now,
      ai_feedback: feedback,
      ai_feedback_at: now,
    })
    .eq("id", checkin.id)
    .eq("user_id", userId);
  if (saveError) {
    if (isMissingColumn(saveError)) throw schemaNotReady();
    throw new HttpError(500, "DATABASE_ERROR", "The feedback arrived but could not be saved. Please try again.");
  }

  return {
    checkinId: checkin.id,
    entryDate: date,
    personality,
    model: result.model,
    feedback,
  };
}
