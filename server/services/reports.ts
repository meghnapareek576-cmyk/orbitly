import type { SupabaseClient } from "@supabase/supabase-js";
import { loadUserContext } from "../context";
import { createChatCompletion } from "../deepseek";
import { HttpError, parseJsonFromModel } from "../http";
import { PERSONALITIES, normalizePersonality, type Personality } from "../personalities";
import { addDaysIso, buildSystemPrompt, clip, isIsoDate, mondayOf, todayIso } from "../prompts";

export type WeeklyReportInput = {
  db: SupabaseClient;
  userId: string;
  weekStart?: string | null;
  personalityOverride?: string | null;
};

type MissionRowLite = {
  id: string;
  title: string;
  status: string;
  mission_date: string;
  goal_id: string | null;
  estimated_minutes: number | null;
  difficulty: number | null;
};
type EventRowLite = { event_type: string; mission_id: string; reason: string | null; created_at: string };
type CheckinRowLite = {
  entry_date: string;
  mood: number | null;
  energy: number | null;
  win?: string;
  missed?: string;
  miss_reason?: string;
  blocker?: string;
  tomorrow_focus?: string;
  ai_feedback?: unknown;
};
type XpRowLite = { amount: number };

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function stringList(value: unknown, maxItems = 4): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => clip(v, 240))
    .slice(0, maxItems);
}

function schemaNotReady(): HttpError {
  return new HttpError(
    503,
    "SCHEMA_NOT_READY",
    "Run the latest supabase/schema.sql (migration 0007) so weekly reports can store patterns, missed goals and areas to improve.",
  );
}

function isMissingColumn(error: { code?: string | null; message?: string | null } | null): boolean {
  if (!error) return false;
  const code = String(error.code ?? "");
  const message = String(error.message ?? "");
  return code === "42703" || code === "PGRST204" || /missions_missed|missions_rescheduled|consistency|patterns|missed_goals|areas_to_improve/.test(message);
}

function feedbackHeadline(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "";
  const headline = clip((raw as Record<string, unknown>).headline, 90);
  return headline ? ` [Zaza's check-in verdict: ${headline}]` : "";
}

/**
 * Builds the weekly performance report from saved missions, events, check-ins
 * and XP, asks DeepSeek to analyse the week, and upserts one row per user per
 * week. Existing reports for the same week are replaced.
 */
export async function runWeeklyReport(input: WeeklyReportInput) {
  const { db, userId } = input;

  // Make sure the report columns exist before spending an AI call.
  const probe = await db
    .from("weekly_reports")
    .select("id, missions_missed, missions_rescheduled, consistency, patterns, missed_goals, areas_to_improve")
    .limit(1);
  if (probe.error) {
    if (isMissingColumn(probe.error)) throw schemaNotReady();
    throw new HttpError(500, "DATABASE_ERROR", "Could not read your weekly reports. Please try again.");
  }

  const today = todayIso();
  const anchor = isIsoDate(input.weekStart) ? input.weekStart : today;
  const weekStart = mondayOf(anchor);
  const weekEnd = addDaysIso(weekStart, 6);
  const nextStart = addDaysIso(weekStart, 7);
  const startTs = `${weekStart}T00:00:00Z`;
  const endTs = `${nextStart}T00:00:00Z`;

  const [missionsRes, eventsRes, checkinsRes, xpRes] = await Promise.all([
    db
      .from("missions")
      .select("id, title, status, mission_date, goal_id, estimated_minutes, difficulty")
      .eq("user_id", userId)
      .gte("mission_date", weekStart)
      .lte("mission_date", weekEnd)
      .order("mission_date", { ascending: true })
      .order("sort_order", { ascending: true }),
    db
      .from("mission_events")
      .select("event_type, mission_id, reason, created_at")
      .eq("user_id", userId)
      .gte("created_at", startTs)
      .lt("created_at", endTs),
    db
      .from("checkins")
      .select("*")
      .eq("user_id", userId)
      .gte("entry_date", weekStart)
      .lte("entry_date", weekEnd)
      .order("entry_date", { ascending: true }),
    db.from("xp_events").select("amount").eq("user_id", userId).gte("created_at", startTs).lt("created_at", endTs),
  ]);

  const firstError = missionsRes.error ?? eventsRes.error ?? checkinsRes.error ?? xpRes.error;
  if (firstError) throw new HttpError(500, "DATABASE_ERROR", "We could not load your week data. Please try again.");

  const missions = (missionsRes.data ?? []) as MissionRowLite[];
  const events = (eventsRes.data ?? []) as EventRowLite[];
  const checkins = (checkinsRes.data ?? []) as CheckinRowLite[];
  const xpRows = (xpRes.data ?? []) as XpRowLite[];

  if (missions.length === 0 && events.length === 0 && checkins.length === 0) {
    throw new HttpError(
      422,
      "NO_DATA",
      "There is nothing to report for this week yet. Complete a mission or a check-in first.",
    );
  }

  const activeMissions = missions.filter((m) => m.status !== "cancelled");
  const missionsPlanned = activeMissions.length;
  const missionsCompleted = activeMissions.filter((m) => m.status === "completed").length;
  const missionsSkipped = activeMissions.filter((m) => m.status === "skipped").length;
  const missedList = activeMissions.filter((m) => {
    if (m.status === "completed" || m.status === "skipped") return false;
    // A mission counts as missed when its day has passed (or the whole week is over).
    return m.mission_date < today || weekEnd < today;
  });
  const missionsMissed = missedList.length;
  const missionsRescheduled = events.filter((e) => e.event_type === "rescheduled").length;
  const completionRate = missionsPlanned > 0 ? round1((missionsCompleted / missionsPlanned) * 100) : null;
  const xpEarned = xpRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const moods = checkins.map((c) => c.mood).filter((v): v is number => typeof v === "number");
  const energies = checkins.map((c) => c.energy).filter((v): v is number => typeof v === "number");
  const avgMood = moods.length > 0 ? round1(moods.reduce((a, b) => a + b, 0) / moods.length) : null;
  const avgEnergy = energies.length > 0 ? round1(energies.reduce((a, b) => a + b, 0) / energies.length) : null;
  const checkinDays = checkins.length;

  const context = await loadUserContext(db, userId);
  const requested = String(input.personalityOverride ?? "").trim().toUpperCase();
  const personality: Personality = (PERSONALITIES as string[]).includes(requested)
    ? normalizePersonality(requested)
    : context.personality;

  const goalTitleById = new Map(context.goals.map((g) => [g.id, g.title]));

  const system = buildSystemPrompt({
    task: `Write the weekly progress report for ${weekStart} to ${weekEnd}. Analyse achievements, missed goals, consistency, patterns and areas to improve.`,
    personality,
    context: context.text,
    neverJokeAbout: context.neverJokeAbout,
    extraRules:
      "Reply with valid JSON only, no extra text. Shape: " +
      '{"summary":"one honest paragraph of 90 to 150 words about the week",' +
      '"consistency":"1 to 2 sentences about how consistent the user was, using the real numbers (days with missions, check-ins, completion rate)",' +
      '"highlights":["1 to 4 specific real achievements from this week; empty array if nothing was done"],' +
      '"missed_goals":["0 to 4 specific missions or goals that were missed, skipped or left open, with their status; empty array if none"],' +
      '"patterns":["0 to 3 repeating patterns across the week\'s missions, check-ins and check-in feedback; empty array if the data is too thin"],' +
      '"areas_to_improve":["1 to 3 practical areas to improve, specific to this user\'s week"],' +
      '"challenges":["0 to 3 real obstacles that got in the way, such as low energy, late shifts or overloading; use only what the data shows"],' +
      '"suggestions":["1 to 4 concrete next steps for next week"]}. ' +
      "Rules: " +
      "1) Use ONLY the numbers and events in the week data below. Never invent missions, numbers, mood values or events. If a value is missing, do not mention it. " +
      "2) Recognise achievements only when specific real actions are in the data. Never praise blindly. " +
      "3) Name missed missions plainly and fairly, in your personality, without humiliating or insulting the user. " +
      "4) If low mood or energy, or check-in feedback, points to genuine exhaustion, illness or a hard week, respect it: do not push more work, and make the suggestions gentler. " +
      "5) Patterns need at least two data points. Say so briefly if there are not enough. " +
      "6) Suggestions and areas to improve must be specific and realistic for this person's goals and routine, never generic motivational quotes.",
  });

  const missionLines = missions
    .slice(0, 40)
    .map((m) => {
      const goal = m.goal_id && goalTitleById.get(m.goal_id) ? ` | goal: ${clip(goalTitleById.get(m.goal_id), 70)}` : "";
      return `- ${m.mission_date} [${m.status}] ${clip(m.title, 110)}${goal}`;
    });

  const eventLines = events.slice(0, 25).map((e) => `- ${e.created_at.slice(0, 10)} ${e.event_type}${e.reason ? `: ${clip(e.reason, 90)}` : ""}`);

  const checkinLines = checkins.slice(0, 10).map((c) => {
    const parts = [
      c.mood != null ? `mood ${c.mood}/10` : "",
      c.energy != null ? `energy ${c.energy}/10` : "",
      c.win ? `completed: ${clip(c.win, 120)}` : "",
      c.missed ? `missed: ${clip(c.missed, 110)}` : "",
      c.miss_reason ? `why: ${clip(c.miss_reason, 90)}` : "",
      !c.missed && c.blocker ? `blocker: ${clip(c.blocker, 90)}` : "",
    ].filter(Boolean);
    return `- ${c.entry_date}: ${parts.join("; ") || "no details"}${feedbackHeadline(c.ai_feedback)}`;
  });

  const userPrompt = [
    `WEEK DATA (${weekStart} to ${weekEnd}, today is ${today})`,
    `Missions planned: ${missionsPlanned}; completed: ${missionsCompleted}; skipped: ${missionsSkipped}; missed (not done by the day or week end): ${missionsMissed}; rescheduled: ${missionsRescheduled}; completion rate: ${completionRate != null ? `${completionRate}%` : "not available"}`,
    `Check-ins: ${checkinDays}; average mood: ${avgMood != null ? `${avgMood}/10` : "not available"}; average energy: ${avgEnergy != null ? `${avgEnergy}/10` : "not available"}`,
    `XP earned: ${xpEarned}`,
    "",
    "MISSIONS THIS WEEK",
    ...(missionLines.length > 0 ? missionLines : ["- none"]),
    "",
    "MISSION EVENTS THIS WEEK",
    ...(eventLines.length > 0 ? eventLines : ["- none"]),
    "",
    "CHECK-INS THIS WEEK",
    ...(checkinLines.length > 0 ? checkinLines : ["- none"]),
    "",
    "Return only the JSON object.",
  ].join("\n");

  const result = await createChatCompletion({
    messages: [
      { role: "system", content: system },
      { role: "user", content: userPrompt },
    ],
    json: true,
    temperature: 0.6,
    maxTokens: 1500,
  });

  const parsed = parseJsonFromModel(result.content) as Record<string, unknown>;
  const summary = clip(parsed.summary, 2000);
  if (!summary) {
    throw new HttpError(502, "AI_INVALID_RESPONSE", "The AI service did not return a usable report. Please try again.");
  }

  const row = {
    user_id: userId,
    week_start: weekStart,
    week_end: weekEnd,
    missions_planned: missionsPlanned,
    missions_completed: missionsCompleted,
    missions_skipped: missionsSkipped,
    missions_missed: missionsMissed,
    missions_rescheduled: missionsRescheduled,
    checkins_count: checkinDays,
    completion_rate: completionRate,
    xp_earned: xpEarned,
    avg_mood: avgMood,
    avg_energy: avgEnergy,
    summary,
    consistency: clip(parsed.consistency, 500),
    highlights: stringList(parsed.highlights),
    missed_goals: stringList(parsed.missed_goals),
    patterns: stringList(parsed.patterns, 3),
    challenges: stringList(parsed.challenges, 3),
    suggestions: stringList(parsed.suggestions),
    areas_to_improve: stringList(parsed.areas_to_improve, 3),
    generated_by: "ai",
    model: result.model,
  };

  const { data: saved, error: saveError } = await db
    .from("weekly_reports")
    .upsert(row, { onConflict: "user_id,week_start" })
    .select("*")
    .single();
  if (saveError) {
    if (isMissingColumn(saveError)) throw schemaNotReady();
    throw new HttpError(500, "DATABASE_ERROR", "The report was written but could not be saved. Please try again.");
  }

  return { report: saved, model: result.model, personality };
}
