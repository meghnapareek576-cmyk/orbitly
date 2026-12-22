import type { SupabaseClient } from "@supabase/supabase-js";
import { loadUserContext, type PlanningMode } from "../context";
import { createChatCompletion } from "../deepseek";
import { HttpError, parseJsonFromModel } from "../http";
import { PERSONALITIES, normalizePersonality, type Personality } from "../personalities";
import { addDaysIso, buildSystemPrompt, clip, isIsoDate, todayIso } from "../prompts";

export const MISSION_CATEGORIES = [
  "academics",
  "career",
  "financial",
  "fitness",
  "personal",
  "relationships",
  "creativity",
  "travel",
  "custom",
] as const;
export type MissionCategory = (typeof MISSION_CATEGORIES)[number];

export const MISSION_PRIORITIES = ["low", "medium", "high"] as const;
export type MissionPriority = (typeof MISSION_PRIORITIES)[number];

export type MissionDraft = {
  title: string;
  description: string;
  category: MissionCategory;
  estimated_minutes: number;
  difficulty: number;
  priority: MissionPriority;
  completion_criteria: string;
  goal_title: string | null;
};

export type GenerateMissionsInput = {
  db: SupabaseClient;
  userId: string;
  date?: string | null;
  count?: number | null;
  personalityOverride?: string | null;
  replace?: boolean | null;
};

/** Workload rules per planning mode. The AI is told these rules and the server enforces them. */
const MODE_RULES: Record<
  PlanningMode,
  {
    defaultCount: number;
    minDifficulty: number;
    maxDifficulty: number;
    maxMinutesPerMission: number;
    maxTotalCap: number;
    label: string;
  }
> = {
  gentle: {
    defaultCount: 2,
    minDifficulty: 1,
    maxDifficulty: 2,
    maxMinutesPerMission: 25,
    maxTotalCap: 45,
    label: "lighter day",
  },
  steady: {
    defaultCount: 3,
    minDifficulty: 1,
    maxDifficulty: 3,
    maxMinutesPerMission: 45,
    maxTotalCap: 120,
    label: "steady day",
  },
  stretch: {
    defaultCount: 4,
    minDifficulty: 2,
    maxDifficulty: 4,
    maxMinutesPerMission: 60,
    maxTotalCap: 210,
    label: "stretch day",
  },
};

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "mission"
  );
}

function toInt(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleTokens(title: string): Set<string> {
  return new Set(
    normalizeTitle(title)
      .split(" ")
      .filter((w) => w.length > 2),
  );
}

/** True when two mission titles are the same or share most of their meaningful words. */
export function titlesAreSimilar(a: string, b: string): boolean {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const ta = titleTokens(a);
  const tb = titleTokens(b);
  if (ta.size === 0 || tb.size === 0) return false;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  const union = ta.size + tb.size - shared;
  return shared / union >= 0.6;
}

function schemaNotReady(): HttpError {
  return new HttpError(
    503,
    "SCHEMA_NOT_READY",
    "Run the latest supabase/schema.sql (migration 0005) so missions can store category, priority and completion criteria.",
  );
}

function isMissingColumn(error: { code?: string | null; message?: string | null } | null): boolean {
  if (!error) return false;
  const code = String(error.code ?? "");
  const message = String(error.message ?? "");
  return code === "42703" || code === "PGRST204" || /category|priority|completion_criteria/.test(message);
}

/**
 * Asks DeepSeek for a fresh daily mission plan based on the user's saved
 * profile, personality, goals, schedule, recent missions, completion rates
 * and check-ins. Missions are validated, de-duplicated, saved to Supabase,
 * and returned.
 */
export async function runMissionGeneration(input: GenerateMissionsInput) {
  const { db, userId } = input;

  const date = isIsoDate(input.date) ? input.date : todayIso();
  const replace = input.replace === true;

  // Check that the new mission columns exist before spending an AI call or deleting anything.
  const probe = await db.from("missions").select("id, category, priority, completion_criteria").limit(1);
  if (probe.error) {
    if (isMissingColumn(probe.error)) throw schemaNotReady();
    throw new HttpError(500, "DATABASE_ERROR", "Could not read your missions. Please try again.");
  }

  const context = await loadUserContext(db, userId);
  const signals = context.signals;
  const rules = MODE_RULES[signals.mode];

  const requested = String(input.personalityOverride ?? "").trim().toUpperCase();
  const personality: Personality = (PERSONALITIES as string[]).includes(requested)
    ? normalizePersonality(requested)
    : context.personality;

  const targetCount =
    input.count != null ? clamp(toInt(input.count, rules.defaultCount), 1, 5) : rules.defaultCount;
  const maxTotalMinutes = Math.min(signals.availableMinutes, rules.maxTotalCap);
  const maxPerMission = Math.min(rules.maxMinutesPerMission, maxTotalMinutes);

  // Titles the new plan must not repeat.
  const avoidTitles = context.recentMissions
    .filter((m) => !(replace && m.mission_date === date && m.status === "planned"))
    .map((m) => m.title);

  const system = buildSystemPrompt({
    task: `Create a fresh daily mission plan of ${targetCount} mission(s) for ${date}. Planning mode: ${signals.mode} (${rules.label}).`,
    personality,
    context: context.text,
    neverJokeAbout: context.neverJokeAbout,
    extraRules:
      "Reply with valid JSON only, no extra text. Shape: " +
      '{"missions":[{"title":"short action, max 120 characters","description":"one or two sentences, max 300 characters","category":"one of academics|career|financial|fitness|personal|relationships|creativity|travel|custom","estimated_minutes":number,"difficulty":number,"priority":"low|medium|high","completion_criteria":"one clear, checkable sentence that proves the mission is done","goal_title":"exact title of one saved goal or null"}]}. ' +
      "Rules for every mission: " +
      "1) Make it original and specific to this user's saved goals, 2027 vision, long-term vision, routine and recent check-ins. Never output generic placeholders. " +
      "2) It must be doable today within the user's schedule and available time. " +
      "3) goal_title must match a saved goal title from the context exactly, or be null. Match category to that goal's category when related. " +
      "4) completion_criteria must say exactly what counts as finished (for example what is written, practised, sent or logged). " +
      "5) Do not repeat, rephrase or slightly edit any title listed under MISSIONS FROM THE LAST 14 DAYS or PENDING MISSIONS. " +
      `6) estimated_minutes between 5 and ${maxPerMission}; difficulty between ${rules.minDifficulty} and ${rules.maxDifficulty}; priority low, medium or high. ` +
      (signals.mode === "gentle"
        ? "7) The user is struggling or needs rest. Keep the plan small, low-pressure and kind. Include rest or recovery where it helps. Do not add guilt or extra missions. "
        : signals.mode === "stretch"
          ? "7) The user is consistent. Include at least one meaningful stretch mission that moves a 2027 or long-term goal forward, and keep the rest varied. "
          : "7) Keep the plan balanced across different goals and energy levels. ") +
      `8) Return exactly ${targetCount} mission(s), no more. ` +
      `9) The total of estimated_minutes must stay at or below ${maxTotalMinutes} minutes. ` +
      "10) Never suggest anything harmful, unsafe or against the user's never-joke-about topics.",
  });

  const userPrompt = [
    `Build ${targetCount} mission(s) for ${date} in ${signals.mode} mode.`,
    context.goals.length > 0
      ? `Saved goals to draw from: ${context.goals.map((g) => `${clip(g.title, 80)}${g.category ? ` [${g.category}]` : ""}`).join("; ")}.`
      : "The user has no saved goals yet, so choose gentle missions that fit their answers.",
    signals.pendingCount > 0
      ? `The user already has ${signals.pendingCount} unfinished mission(s) from earlier days; include one small step that helps clear them if it fits.`
      : "",
    signals.avgEnergy != null ? `Average recent energy: ${signals.avgEnergy}/10. Average recent mood: ${signals.avgMood ?? "unknown"}/10.` : "",
    "Return only the JSON object.",
  ]
    .filter(Boolean)
    .join(" ");

  const result = await createChatCompletion({
    messages: [
      { role: "system", content: system },
      { role: "user", content: userPrompt },
    ],
    json: true,
    temperature: signals.mode === "stretch" ? 0.85 : 0.75,
    maxTokens: 1400,
  });

  const parsed = parseJsonFromModel(result.content) as { missions?: unknown };
  const rawList = Array.isArray(parsed?.missions) ? parsed.missions : [];
  const goalByTitle = new Map(context.goals.map((g) => [g.title.trim().toLowerCase(), g]));
  const validCategories = new Set<string>(MISSION_CATEGORIES);
  const validPriorities = new Set<string>(MISSION_PRIORITIES);

  /* ---------- Validate, de-duplicate and fit the workload budget ---------- */
  const drafts: MissionDraft[] = [];
  const seenTitles = [...avoidTitles];
  let budget = maxTotalMinutes;
  let skippedDuplicates = 0;

  for (const item of rawList) {
    if (drafts.length >= targetCount) break;
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;

    const title = clip(raw.title, 120);
    const description = clip(raw.description, 300);
    const criteria = clip(raw.completion_criteria, 200);
    if (title.length < 4 || description.length < 8 || criteria.length < 4) continue;

    if (seenTitles.some((t) => titlesAreSimilar(t, title))) {
      skippedDuplicates += 1;
      continue;
    }

    const goalTitleRaw = typeof raw.goal_title === "string" ? raw.goal_title.trim() : "";
    const goal = goalTitleRaw ? goalByTitle.get(goalTitleRaw.toLowerCase()) ?? null : null;

    const rawCategory = String(raw.category ?? "").trim().toLowerCase();
    const category: MissionCategory = validCategories.has(rawCategory)
      ? (rawCategory as MissionCategory)
      : goal && validCategories.has(goal.category)
        ? (goal.category as MissionCategory)
        : "personal";

    const rawPriority = String(raw.priority ?? "").trim().toLowerCase();
    const priority: MissionPriority = validPriorities.has(rawPriority)
      ? (rawPriority as MissionPriority)
      : "medium";

    const difficulty = clamp(
      toInt(raw.difficulty, signals.mode === "gentle" ? 1 : 2),
      rules.minDifficulty,
      rules.maxDifficulty,
    );

    let minutes = clamp(toInt(raw.estimated_minutes, 20), 5, maxPerMission);
    if (budget < 5) {
      continue;
    }
    if (minutes > budget) minutes = Math.max(5, Math.floor(budget));
    if (minutes > budget) continue;

    budget -= minutes;
    seenTitles.push(title);
    drafts.push({
      title,
      description,
      category,
      estimated_minutes: minutes,
      difficulty,
      priority,
      completion_criteria: criteria,
      goal_title: goal ? goal.title : null,
    });
  }

  if (drafts.length === 0) {
    throw new HttpError(
      502,
      "AI_INVALID_RESPONSE",
      "The AI service did not return usable missions for today. Please try again.",
    );
  }

  /* ---------- Remove open AI missions for the day when refreshing ---------- */
  let replaced = 0;
  if (replace) {
    const { data: removed, error: deleteError } = await db
      .from("missions")
      .delete()
      .eq("user_id", userId)
      .eq("mission_date", date)
      .eq("source", "ai")
      .eq("status", "planned")
      .select("id");
    if (deleteError) {
      if (isMissingColumn(deleteError)) throw schemaNotReady();
      throw new HttpError(500, "DATABASE_ERROR", "Could not refresh today's plan. Please try again.");
    }
    replaced = removed?.length ?? 0;
  }

  /* ---------- Save ---------- */
  const rows = drafts.map((d, index) => ({
    user_id: userId,
    goal_id: d.goal_title ? goalByTitle.get(d.goal_title.toLowerCase())?.id ?? null : null,
    title: d.title,
    description: d.description,
    category: d.category,
    priority: d.priority,
    completion_criteria: d.completion_criteria,
    mission_date: date,
    estimated_minutes: d.estimated_minutes,
    difficulty: d.difficulty,
    status: "planned",
    source: "ai",
    ai_meta: {
      model: result.model,
      personality,
      requested_date: date,
      goal_title: d.goal_title,
      planning_mode: signals.mode,
      generated_at: new Date().toISOString(),
    },
    dedupe_key: `ai:${date}:${index + 1}:${slugify(d.title)}`,
    sort_order: index,
  }));

  // on conflict (user_id, dedupe_key) do nothing → saving twice never duplicates missions.
  const { data: inserted, error } = await db
    .from("missions")
    .upsert(rows, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true })
    .select("*");
  if (error) {
    if (isMissingColumn(error)) throw schemaNotReady();
    if (error.code === "42P10") {
      throw new HttpError(503, "SCHEMA_NOT_READY", "Run the latest supabase/schema.sql so missions can be saved safely.");
    }
    throw new HttpError(500, "DATABASE_ERROR", "The missions were generated but could not be saved. Please try again.");
  }

  return {
    date,
    model: result.model,
    personality,
    adaptation: {
      mode: signals.mode,
      reason: signals.reason,
      target_count: targetCount,
      total_minutes: drafts.reduce((sum, d) => sum + d.estimated_minutes, 0),
      available_minutes: signals.availableMinutes,
    },
    missions: inserted ?? [],
    skipped_duplicates: skippedDuplicates + (drafts.length - (inserted?.length ?? 0)),
    replaced,
    next_day: addDaysIso(date, 1),
  };
}
