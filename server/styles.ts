import { PERSONALITY_LABELS, type Personality } from "./personalities";

export type StylePreferences = {
  aiTone: string;
  accountabilityStyle: string;
  challengeIntensity: string;
  humour: string;
};

export type StyleBlend = {
  /** Personality used for the base prompt label. */
  primary: Personality;
  /** Ordered active styles, strongest first, for display and prompt blending. */
  styles: Personality[];
  /** Extra system-prompt rules that combine the styles dynamically. */
  directive: string;
};

type Core = "STRICT" | "SAVAGE" | "FLIRTY" | "SUPPORTIVE";

/**
 * Combines the user's saved personality preferences into a blended style.
 * The strongest style leads; the others are blended in as context shifts.
 */
export function computeStyleBlend(base: Personality, prefs: StylePreferences): StyleBlend {
  const weights: Record<Core, number> = { STRICT: 0, SAVAGE: 0, FLIRTY: 0, SUPPORTIVE: 0 };
  const add = (p: Core, w: number) => {
    weights[p] += w;
  };

  const tone = prefs.aiTone.trim().toLowerCase();
  const style = prefs.accountabilityStyle.trim().toLowerCase();
  const intensity = prefs.challengeIntensity.trim().toLowerCase();
  const humour = prefs.humour.trim().toLowerCase();

  /* Tone from onboarding aiTone */
  if (tone === "strict") add("STRICT", 3);
  else if (tone === "savage") add("SAVAGE", 3);
  else if (tone === "flirty") add("FLIRTY", 3);
  else if (tone === "supportive") add("SUPPORTIVE", 3);
  else if (tone === "mixed") {
    add("SUPPORTIVE", 2);
    add("STRICT", 2);
    add("SAVAGE", 1);
    add("FLIRTY", 0.5);
  }

  /* Explicit base passed by the caller or derived from the profile */
  if (base !== "MIXED") add(base, 2.5);

  /* Accountability style */
  if (style === "gentle") add("SUPPORTIVE", 2);
  else if (style === "strict") add("STRICT", 2);
  else if (style === "both") {
    add("SUPPORTIVE", 1.5);
    add("STRICT", 1.5);
  }

  /* Challenge intensity */
  if (intensity === "gentle") add("SUPPORTIVE", 1.5);
  else if (intensity === "balanced") {
    add("STRICT", 0.75);
    add("SUPPORTIVE", 0.75);
  } else if (intensity === "firm") add("STRICT", 1.5);
  else if (intensity === "relentless") {
    add("STRICT", 1.5);
    add("SAVAGE", 1.25);
  }

  /* Humour feeds wit */
  if (humour === "playful") {
    add("SAVAGE", 1.25);
    add("FLIRTY", 0.5);
  } else if (humour === "witty" || humour === "sarcastic") add("SAVAGE", 1.25);
  else if (humour === "dry") add("SAVAGE", 0.75);
  else if (humour === "wholesome") add("SUPPORTIVE", 1);

  // Make sure something is always present.
  if (weights.STRICT + weights.SAVAGE + weights.FLIRTY + weights.SUPPORTIVE === 0) {
    add(base === "MIXED" ? "SUPPORTIVE" : base, 1);
  }

  const ranked = (Object.keys(weights) as Core[])
    .filter((p) => weights[p] > 0)
    .sort((a, b) => weights[b] - weights[a]);
  const max = weights[ranked[0]];
  const styles = ranked.filter((p) => weights[p] >= Math.max(0.5, max * 0.2)).slice(0, 3) as Personality[];
  const primary: Personality = base === "MIXED" ? "MIXED" : styles[0];

  const names = styles.map((s) => PERSONALITY_LABELS[s]);
  const lead = names[0];
  const support = names.slice(1);

  const directive = [
    "STYLE BLEND (dynamic, from the user's saved preferences):",
    `- Active styles: ${names.join(" + ")}. Lead with ${lead}${support.length > 0 ? `, and blend in ${support.join(" and ")} as the moment calls for it` : ""}.`,
    "- Shift with the moment: if the user is exhausted, unwell, grieving, overwhelmed or facing an emergency, lead with SUPPORTIVE, protect their rest and do not push more work. If they are making an excuse or avoiding a task they chose, lead with STRICT and add SAVAGE honesty. When the mood is light or they are doing well, allow FLIRTY warmth and SAVAGE wit.",
    "- Be witty, emotionally aware and honest. Challenge excuses without humiliating the user. Recognise genuine difficulties. Give practical advice grounded in their real missions, goals and check-ins.",
    "- The saved profile, goals, missions and earlier messages in this conversation are already known. Never ask again for something the context or this conversation already answers. Ask at most one short question when something important is missing.",
    "- Keep the user's never-joke list above every style.",
  ].join("\n");

  return { primary, styles, directive };
}
