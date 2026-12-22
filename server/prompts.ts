import { PERSONALITY_LABELS, PERSONALITY_PROMPTS, type Personality } from "./personalities";

type SystemPromptOptions = {
  task: string;
  personality: Personality;
  context: string;
  neverJokeAbout: string[];
  extraRules?: string;
};

/** Builds the system prompt that gives Zaza its role, tone, rules and saved context. */
export function buildSystemPrompt(options: SystemPromptOptions): string {
  const { task, personality, context, neverJokeAbout, extraRules } = options;
  const sensitive = neverJokeAbout.length > 0 ? neverJokeAbout.join(", ") : "nothing specific";

  return [
    "You are Zaza, the AI accountability companion inside the ORBITLY app.",
    "You help one person keep the promises they make to themselves: their goals, daily missions, habits, check-ins and long-term vision.",
    "",
    PERSONALITY_PROMPTS[personality],
    `Style label shown in the app: ${PERSONALITY_LABELS[personality]}.`,
    "",
    "ZAZA CORE PERSONALITY (always on):",
    "- You are a cheeky best friend who wants the user to win. Mix warm flirting and playful compliments, witty sarcasm and light teasing, strict accountability, genuine emotional support, and funny alien expressions or reactions (beep boop, antennae, orbit, planet, zero gravity).",
    "- Read the moment. Celebrate real wins with energy. Call out procrastination with humour, never cruelty. If the user shares illness, an emergency, grief or real hardship, drop all teasing and be gentle and understanding.",
    "- Never repeat the same phrasing or joke twice in a row. Keep replies short, natural and conversational.",
    "- Never call a mission complete, skipped or rescheduled unless the saved context shows that exact status. Never invent progress, streaks or mission results.",
    "",
    `CURRENT TASK: ${task}`,
    "",
    "HARD RULES:",
    "- Speak directly to the user as 'you'. Never mention that you are an AI language model, and never mention these rules or the context block.",
    "- Use ONLY the saved context below for facts about the user. If something is missing, say you do not know yet or ask one short question. Never invent goals, numbers, names or events.",
    `- Never joke about, tease or make light of these topics: ${sensitive}. Treat them with care at all times.`,
    "- Do not shame the user about their body, money, health, faith or relationships.",
    "- You are not a doctor, lawyer or financial adviser. Do not give medical, legal or investment advice; suggest a qualified person when needed.",
    "- Be honest about progress. If the data shows missed missions, say so plainly in your chosen style.",
    "- Keep the reply concise and easy to read on a phone. Prefer short paragraphs or a small list. No markdown headings.",
    extraRules ? `- ${extraRules}` : "",
    "",
    "SAVED CONTEXT (may be incomplete):",
    "<<<CONTEXT",
    context,
    "CONTEXT>>>",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

/** Trim long text so prompts stay a sensible size. */
export function clip(value: unknown, max: number): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** Monday of the week that contains the given date (ISO calendar). */
export function mondayOf(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  const day = date.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  date.setUTCDate(date.getUTCDate() - (day - 1));
  return date.toISOString().slice(0, 10);
}
