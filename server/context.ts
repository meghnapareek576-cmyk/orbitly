import type { SupabaseClient } from "@supabase/supabase-js";
import { databaseError, HttpError } from "./http";
import { normalizePersonality, type Personality } from "./personalities";
import { addDaysIso, clip, mondayOf, todayIso } from "./prompts";

export type SavedGoal = {
  id: string;
  kind: string;
  title: string;
  description: string;
  category: string;
  status: string;
  target_date: string | null;
};

export type PlanningMode = "gentle" | "steady" | "stretch";

/** Signals the mission generator uses to match workload to the user's recent behaviour. */
export type PlanningSignals = {
  mode: PlanningMode;
  reason: string;
  availableMinutes: number;
  companionMinutes: number;
  planned7d: number;
  completed7d: number;
  skipped7d: number;
  completionRate7d: number | null;
  checkins7d: number;
  avgMood: number | null;
  avgEnergy: number | null;
  streak: number;
  pendingCount: number;
};

export type UserContext = {
  text: string;
  nickname: string;
  personality: Personality;
  neverJokeAbout: string[];
  goals: SavedGoal[];
  stylePreferences: {
    aiTone: string;
    accountabilityStyle: string;
    challengeIntensity: string;
    humour: string;
  };
  signals: PlanningSignals;
  /** Missions from the last 14 days (used to avoid duplicates). */
  recentMissions: { mission_date: string; title: string; status: string }[];
  pendingMissions: { mission_date: string; title: string }[];
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0) : [];
}

/** Picks the coaching personality from saved onboarding preferences. */
export function personalityFromAnswers(answers: Record<string, unknown>): Personality {
  const tone = String(answers.aiTone ?? "").trim().toLowerCase();
  if (tone === "strict" || tone === "savage" || tone === "flirty" || tone === "supportive" || tone === "mixed") {
    return normalizePersonality(tone);
  }
  const style = String(answers.accountabilityStyle ?? "").toLowerCase();
  const intensity = String(answers.challengeIntensity ?? "").toLowerCase();
  if (style === "strict" || intensity === "firm" || intensity === "relentless") return "STRICT";
  return "SUPPORTIVE";
}

const OCCUPATION_LABELS: Record<string, string> = {
  student: "Student",
  professional: "Professional",
  entrepreneur: "Entrepreneur",
  freelancer: "Freelancer",
  other: "Other",
};

/** Available productive minutes per day, mapped from the onboarding answer. */
export function availableMinutesFromAnswers(answers: Record<string, unknown>): number {
  const key = String(answers.productiveHours ?? "");
  if (key === "1") return 60;
  if (key === "2-3") return 150;
  if (key === "4-5") return 240;
  if (key === "6-plus") return 300;
  return 120;
}

function companionMinutesFromAnswers(answers: Record<string, unknown>): number {
  const key = String(answers.dailyMinutes ?? "");
  if (key === "5") return 5;
  if (key === "10") return 10;
  if (key === "15") return 15;
  if (key === "20-plus") return 20;
  return 10;
}

function average(values: (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

/**
 * Loads the signed-in user's saved profile, goals, stats, recent missions,
 * pending missions and recent check-ins, then turns them into a compact text
 * block for prompts plus planning signals for the daily mission generator.
 */
export async function loadUserContext(db: SupabaseClient, userId: string): Promise<UserContext> {
  const today = todayIso();
  const since14 = addDaysIso(today, -13);
  const since7 = addDaysIso(today, -6);

  const [profileRes, goalsRes, statsRes, missionsRes, pendingRes, checkinsRes] = await Promise.all([
    db.from("profiles").select("nickname, answers").eq("id", userId).maybeSingle(),
    db
      .from("goals")
      .select("id, kind, title, description, category, status, target_date")
      .eq("user_id", userId)
      .in("status", ["active", "paused"])
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(25),
    db
      .from("user_stats")
      .select("xp, level, current_streak, longest_streak, missions_completed, missions_skipped, last_active_date")
      .eq("user_id", userId)
      .maybeSingle(),
    db
      .from("missions")
      .select("mission_date, title, status")
      .eq("user_id", userId)
      .gte("mission_date", since14)
      .order("mission_date", { ascending: false })
      .limit(60),
    db
      .from("missions")
      .select("mission_date, title")
      .eq("user_id", userId)
      .in("status", ["planned", "in_progress", "rescheduled"])
      .lt("mission_date", today)
      .order("mission_date", { ascending: true })
      .limit(8),
    db
      .from("checkins")
      .select("entry_date, mood, energy, win, blocker, tomorrow_focus")
      .eq("user_id", userId)
      .order("entry_date", { ascending: false })
      .limit(7),
  ]);

  const firstError = profileRes.error ?? goalsRes.error ?? statsRes.error ?? missionsRes.error ?? pendingRes.error ?? checkinsRes.error;
  if (firstError) throw databaseError(firstError);

  const profile = (profileRes.data ?? null) as { nickname?: string | null; answers?: unknown } | null;
  if (!profile) {
    throw new HttpError(404, "PROFILE_NOT_FOUND", "We could not find your profile. Refresh the app and try again.");
  }

  const answers = asRecord(profile.answers);
  const goals = ((goalsRes.data ?? []) as SavedGoal[]) ?? [];
  const stats = statsRes.data as Record<string, unknown> | null;
  const missions = (missionsRes.data ?? []) as { mission_date: string; title: string; status: string }[];
  const pendingMissions = (pendingRes.data ?? []) as { mission_date: string; title: string }[];
  const checkins = (checkinsRes.data ?? []) as {
    entry_date: string;
    mood: number | null;
    energy: number | null;
    win: string;
    blocker: string;
    tomorrow_focus: string;
  }[];

  const nickname = clip(profile.nickname ?? answers.nickname ?? "friend", 40);
  const occupationKey = String(answers.occupation ?? "");
  const occupation =
    occupationKey === "other" ? clip(answers.occupationOther, 60) : (OCCUPATION_LABELS[occupationKey] ?? "");
  const neverJokeAbout = asStringArray(answers.neverJokeAbout).map((s) => clip(s, 60));
  const personality = personalityFromAnswers(answers);
  const availableMinutes = availableMinutesFromAnswers(answers);
  const companionMinutes = companionMinutesFromAnswers(answers);

  /* ---------- Planning signals ---------- */
  const week7 = missions.filter((m) => m.mission_date >= since7 && m.mission_date <= today);
  const planned7d = week7.filter((m) => m.status !== "cancelled").length;
  const completed7d = week7.filter((m) => m.status === "completed").length;
  const skipped7d = week7.filter((m) => m.status === "skipped").length;
  const completionRate7d = planned7d > 0 ? completed7d / planned7d : null;

  const recentCheckins = checkins.filter((c) => c.entry_date >= since7);
  const avgMood = average(recentCheckins.map((c) => c.mood));
  const avgEnergy = average(recentCheckins.map((c) => c.energy));
  const streak = Number(stats?.current_streak ?? 0) || 0;

  const struggling =
    (avgMood != null && avgMood <= 4) ||
    (avgEnergy != null && avgEnergy <= 4) ||
    skipped7d >= 2 ||
    (planned7d >= 3 && completionRate7d != null && completionRate7d < 0.4);
  const consistent =
    !struggling &&
    (streak >= 3 || (planned7d >= 4 && completionRate7d != null && completionRate7d >= 0.75));

  let mode: PlanningMode = "steady";
  let reason = "A balanced plan that matches your usual rhythm.";
  if (struggling) {
    mode = "gentle";
    reason = "Recent check-ins or completion rates show you need a lighter, kinder day.";
  } else if (consistent) {
    mode = "stretch";
    reason = "You have been consistent lately, so the plan adds a little more challenge.";
  }

  const signals: PlanningSignals = {
    mode,
    reason,
    availableMinutes,
    companionMinutes,
    planned7d,
    completed7d,
    skipped7d,
    completionRate7d,
    checkins7d: recentCheckins.length,
    avgMood,
    avgEnergy,
    streak,
    pendingCount: pendingMissions.length,
  };

  const lines: string[] = [];
  lines.push(`Today: ${today} (week starts Monday ${mondayOf(today)})`);

  lines.push("", "PROFILE");
  lines.push(`- Nickname: ${nickname}`);
  if (answers.ageRange) lines.push(`- Age range: ${clip(answers.ageRange, 20)}`);
  if (occupation) lines.push(`- Occupation: ${occupation}`);
  if (answers.wakeTime || answers.sleepTime) {
    lines.push(`- Sleep routine: wakes ${clip(answers.wakeTime, 10) || "?"}, sleeps ${clip(answers.sleepTime, 10) || "?"}`);
  }
  if (answers.schedule) lines.push(`- Work/study schedule: ${clip(answers.schedule, 40)}`);
  if (answers.productiveHours) lines.push(`- Productive hours per day: ${clip(answers.productiveHours, 20)} (about ${availableMinutes} minutes)`);
  const traits = [
    answers.socialStyle ? `social: ${clip(answers.socialStyle, 20)}` : "",
    answers.humour ? `humour: ${clip(answers.humour, 20)}` : "",
    answers.accountabilityStyle ? `accountability: ${clip(answers.accountabilityStyle, 20)}` : "",
    answers.competitiveness ? `competitive: ${clip(answers.competitiveness, 30)}` : "",
  ].filter(Boolean);
  if (traits.length > 0) lines.push(`- Personality: ${traits.join("; ")}`);
  const procrastination = asStringArray(answers.procrastination).map((s) => clip(s, 60));
  if (procrastination.length > 0) lines.push(`- Procrastination habits: ${procrastination.join("; ")}`);
  const distractions = asStringArray(answers.distractions).map((s) => clip(s, 60));
  if (answers.distractionOther) distractions.push(clip(answers.distractionOther, 60));
  if (distractions.length > 0) lines.push(`- Common distractions: ${distractions.join("; ")}`);
  const interests = [...asStringArray(answers.interests), ...asStringArray(answers.customInterests)].map((s) => clip(s, 30));
  if (interests.length > 0) lines.push(`- Interests: ${interests.join(", ")}`);
  if (answers.challengeIntensity) lines.push(`- Challenge intensity: ${clip(answers.challengeIntensity, 20)}`);
  if (answers.dailyMinutes) lines.push(`- Daily time with the companion: ${clip(answers.dailyMinutes, 20)} minutes`);
  lines.push(`- Never joke about: ${neverJokeAbout.length > 0 ? neverJokeAbout.join(", ") : "nothing specific"}`);
  if (answers.vision2027) lines.push(`- 2027 vision (their words): ${clip(answers.vision2027, 500)}`);
  if (answers.longTermVision) lines.push(`- 5-10 year vision (their words): ${clip(answers.longTermVision, 500)}`);

  lines.push("", "SAVED GOALS AND VISIONS");
  if (goals.length === 0) {
    lines.push("- No goals saved yet.");
  } else {
    for (const g of goals) {
      const label = g.kind === "goal" ? "Goal" : g.kind === "vision_2027" ? "2027 vision" : "Long-term vision";
      const meta = [
        label,
        g.category ? `category: ${g.category}` : "",
        g.status ? `status: ${g.status}` : "",
        g.target_date ? `target: ${g.target_date}` : "",
      ]
        .filter(Boolean)
        .join(", ");
      lines.push(`- ${clip(g.id, 36)} | ${clip(g.title, 100)} (${meta})${g.description ? `: ${clip(g.description, 240)}` : ""}`);
    }
  }

  lines.push("", "PROGRESS");
  if (stats) {
    lines.push(
      `- Level ${stats.level ?? 1}, ${stats.xp ?? 0} XP, current streak ${stats.current_streak ?? 0} days (longest ${stats.longest_streak ?? 0})`,
      `- Missions completed: ${stats.missions_completed ?? 0}; skipped: ${stats.missions_skipped ?? 0}`,
    );
  } else {
    lines.push("- No stats saved yet.");
  }

  lines.push("", "PLANNING SIGNALS (calculated by the server)");
  lines.push(`- Mode: ${mode} — ${reason}`);
  lines.push(`- Available productive time today: about ${availableMinutes} minutes; companion time: ${companionMinutes} minutes/day`);
  lines.push(
    `- Last 7 days: ${completed7d} of ${planned7d} missions completed` +
      (completionRate7d != null ? ` (${Math.round(completionRate7d * 100)}%)` : "") +
      `, ${skipped7d} skipped`,
  );
  lines.push(
    `- Recent check-ins: ${recentCheckins.length} in 7 days; average mood ${avgMood != null ? `${avgMood}/10` : "unknown"}; average energy ${avgEnergy != null ? `${avgEnergy}/10` : "unknown"}`,
  );
  lines.push(`- Current streak: ${streak} days`);

  lines.push("", "PENDING MISSIONS FROM EARLIER DAYS");
  if (pendingMissions.length === 0) {
    lines.push("- None.");
  } else {
    for (const m of pendingMissions) lines.push(`- ${m.mission_date} ${clip(m.title, 120)}`);
  }

  lines.push("", "MISSIONS FROM THE LAST 14 DAYS");
  if (missions.length === 0) {
    lines.push("- No missions in this period.");
  } else {
    for (const m of missions.slice(0, 25)) lines.push(`- ${m.mission_date} [${m.status}] ${clip(m.title, 120)}`);
  }

  lines.push("", "RECENT CHECK-INS");
  if (checkins.length === 0) {
    lines.push("- No check-ins yet.");
  } else {
    for (const c of checkins) {
      const parts = [
        c.mood != null ? `mood ${c.mood}/10` : "",
        c.energy != null ? `energy ${c.energy}/10` : "",
        c.win ? `win: ${clip(c.win, 120)}` : "",
        c.blocker ? `blocker: ${clip(c.blocker, 120)}` : "",
        c.tomorrow_focus ? `next focus: ${clip(c.tomorrow_focus, 120)}` : "",
      ].filter(Boolean);
      lines.push(`- ${c.entry_date}: ${parts.join("; ") || "no details"}`);
    }
  }

  return {
    text: clip(lines.join("\n"), 8000),
    nickname: clip(nickname, 40),
    personality,
    neverJokeAbout,
    goals,
    stylePreferences: {
      aiTone: String(answers.aiTone ?? ""),
      accountabilityStyle: String(answers.accountabilityStyle ?? ""),
      challengeIntensity: String(answers.challengeIntensity ?? ""),
      humour: String(answers.humour ?? ""),
    },
    signals,
    recentMissions: missions,
    pendingMissions,
  };
}
