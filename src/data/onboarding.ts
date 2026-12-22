/* =========================================================
   Onboarding — types, options, steps and validation
   ========================================================= */

export type OnboardingAnswers = {
  // 1. Personal details
  nickname: string;
  ageRange: string;
  occupation: string;
  occupationOther: string;
  // 2. Daily routine
  wakeTime: string;
  sleepTime: string;
  schedule: string;
  productiveHours: string;
  // 3. Personality
  socialStyle: string;
  humour: string;
  accountabilityStyle: string;
  competitiveness: string;
  procrastination: string[];
  distractions: string[];
  distractionOther: string;
  // 4. Interests
  interests: string[];
  customInterests: string[];
  // 5. Goals
  goals: string[];
  goalDescriptions: Record<string, string>;
  customGoals: { title: string; description: string }[];
  // 6. 2027 vision
  vision2027: string;
  // 7. Long-term vision
  longTermVision: string;
  // 8. Accountability preferences
  challengeIntensity: string;
  aiTone: string;
  dailyMinutes: string;
  neverJokeAbout: string[];
};

export type ProfileRow = {
  id: string;
  email: string;
  nickname: string | null;
  onboarding_completed: boolean;
  onboarding_completed_at: string | null;
  answers: Partial<OnboardingAnswers> | null;
  created_at: string;
  updated_at: string;
};

export type Option = { value: string; label: string; hint?: string };

export const EMPTY_ANSWERS: OnboardingAnswers = {
  nickname: "",
  ageRange: "",
  occupation: "",
  occupationOther: "",
  wakeTime: "",
  sleepTime: "",
  schedule: "",
  productiveHours: "",
  socialStyle: "",
  humour: "",
  accountabilityStyle: "",
  competitiveness: "",
  procrastination: [],
  distractions: [],
  distractionOther: "",
  interests: [],
  customInterests: [],
  goals: [],
  goalDescriptions: {},
  customGoals: [],
  vision2027: "",
  longTermVision: "",
  challengeIntensity: "",
  aiTone: "",
  dailyMinutes: "",
  neverJokeAbout: [],
};

/* ---------- Options ---------- */

export const AGE_RANGES: Option[] = [
  { value: "under-18", label: "Under 18" },
  { value: "18-24", label: "18–24" },
  { value: "25-34", label: "25–34" },
  { value: "35-44", label: "35–44" },
  { value: "45-54", label: "45–54" },
  { value: "55-plus", label: "55+" },
];

export const OCCUPATIONS: Option[] = [
  { value: "student", label: "Student" },
  { value: "professional", label: "Professional" },
  { value: "entrepreneur", label: "Entrepreneur" },
  { value: "freelancer", label: "Freelancer" },
  { value: "other", label: "Other" },
];

export const SCHEDULES: Option[] = [
  { value: "fixed-day", label: "Fixed, 9 to 5" },
  { value: "shifts", label: "Shifts that change" },
  { value: "study", label: "Study timetable" },
  { value: "flexible", label: "Flexible, my own hours" },
];

export const PRODUCTIVE_HOURS: Option[] = [
  { value: "1", label: "About 1 hour" },
  { value: "2-3", label: "2–3 hours" },
  { value: "4-5", label: "4–5 hours" },
  { value: "6-plus", label: "6+ hours" },
];

export const SOCIAL_STYLES: Option[] = [
  { value: "introvert", label: "Introvert", hint: "I recharge in quiet" },
  { value: "extrovert", label: "Extrovert", hint: "I recharge with people" },
  { value: "ambivert", label: "Ambivert", hint: "A bit of both" },
];

export const HUMOUR: Option[] = [
  { value: "dry", label: "Dry & deadpan" },
  { value: "witty", label: "Witty & quick" },
  { value: "playful", label: "Playful & absurd" },
  { value: "wholesome", label: "Wholesome" },
  { value: "sarcastic", label: "Sarcastic" },
  { value: "straight", label: "Keep it straight" },
];

export const ACCOUNTABILITY_STYLES: Option[] = [
  { value: "gentle", label: "Gentle", hint: "Kind words and soft pushes" },
  { value: "strict", label: "Strict", hint: "Clear deadlines, no excuses" },
  { value: "both", label: "Both", hint: "Gentle on hard days, strict when it counts" },
];

export const COMPETITIVENESS: Option[] = [
  { value: "self", label: "Mostly with myself" },
  { value: "friendly", label: "I love a friendly challenge" },
  { value: "win", label: "I play to win" },
  { value: "none", label: "Not competitive at all" },
];

export const PROCRASTINATION: Option[] = [
  { value: "drift", label: "I start strong, then drift" },
  { value: "mood", label: "I wait for the right mood" },
  { value: "overplan", label: "I over-plan and under-do" },
  { value: "last-minute", label: "I leave it to the last minute" },
  { value: "rarely", label: "I rarely put things off" },
];

export const DISTRACTIONS: Option[] = [
  { value: "phone", label: "Phone & social media" },
  { value: "streaming", label: "Streaming & YouTube" },
  { value: "gaming", label: "Gaming" },
  { value: "overthinking", label: "Overthinking" },
  { value: "friends", label: "Friends & social plans" },
  { value: "snacking", label: "Snacking" },
  { value: "perfectionism", label: "Perfectionism" },
  { value: "news", label: "News & scrolling" },
];

export const INTERESTS: Option[] = [
  { value: "music", label: "Music" },
  { value: "movies", label: "Movies" },
  { value: "books", label: "Books" },
  { value: "art", label: "Art" },
  { value: "travel", label: "Travel" },
  { value: "fitness", label: "Fitness" },
  { value: "gaming", label: "Gaming" },
  { value: "finance", label: "Finance" },
  { value: "psychology", label: "Psychology" },
  { value: "technology", label: "Technology" },
];

export const GOALS: Option[] = [
  { value: "academics", label: "Academics", hint: "Degrees, exams, skills" },
  { value: "career", label: "Career", hint: "Work, craft and ambition" },
  { value: "financial", label: "Financial independence", hint: "Money on your own terms" },
  { value: "fitness", label: "Fitness", hint: "Movement, food, rest" },
  { value: "personal", label: "Personal development", hint: "Habits, confidence, mindset" },
  { value: "relationships", label: "Relationships", hint: "Friends, family, love" },
  { value: "creativity", label: "Creativity", hint: "Making things that matter" },
  { value: "travel", label: "Travel", hint: "Places and experiences" },
];

export const CHALLENGE_INTENSITY: Option[] = [
  { value: "gentle", label: "Gentle", hint: "A soft nudge, never a shove" },
  { value: "balanced", label: "Balanced", hint: "Encouraging, with honest feedback" },
  { value: "firm", label: "Firm", hint: "Calls out excuses, kindly" },
  { value: "relentless", label: "Relentless", hint: "No hiding. High expectations." },
];

export const AI_TONES: Option[] = [
  { value: "strict", label: "Strict", hint: "Clear rules, held to the plan" },
  { value: "savage", label: "Savage", hint: "Sharp truth, with a wink" },
  { value: "supportive", label: "Supportive", hint: "Warm, patient, always in your corner" },
  { value: "flirty", label: "Lightly flirty", hint: "A little charm, kept classy" },
  { value: "mixed", label: "Mixed", hint: "Reads the room and adapts" },
];

export const DAILY_MINUTES: Option[] = [
  { value: "5", label: "5 minutes" },
  { value: "10", label: "10 minutes" },
  { value: "15", label: "15 minutes" },
  { value: "20-plus", label: "20+ minutes" },
];

export const NEVER_JOKE_PRESETS: Option[] = [
  { value: "Family", label: "Family" },
  { value: "Faith & beliefs", label: "Faith & beliefs" },
  { value: "Body & weight", label: "Body & weight" },
  { value: "Health", label: "Health" },
  { value: "Money worries", label: "Money worries" },
  { value: "Relationships", label: "Relationships" },
  { value: "Appearance", label: "Appearance" },
  { value: "Mental health", label: "Mental health" },
];

/* ---------- Steps ---------- */

export const ONBOARDING_STEPS: {
  short: string;
  eyebrow: string;
  title: string;
  description: string;
}[] = [
  {
    short: "You",
    eyebrow: "Personal details",
    title: "First, who are we cheering for?",
    description: "A few basics so Zaza knows who is on the other side of the screen.",
  },
  {
    short: "Routine",
    eyebrow: "Daily routine",
    title: "Tell us about your ordinary day.",
    description: "Zaza plans around your real life — not an ideal one.",
  },
  {
    short: "Personality",
    eyebrow: "Personality",
    title: "How are you wired?",
    description: "No wrong answers. This shapes how Zaza talks to you and when it pushes.",
  },
  {
    short: "Interests",
    eyebrow: "Interests",
    title: "What lights you up?",
    description: "The things you would happily lose an afternoon to.",
  },
  {
    short: "Goals",
    eyebrow: "Goals",
    title: "What are you chasing?",
    description: "Pick everything that matters. Add a line on what it looks like for you.",
  },
  {
    short: "2027",
    eyebrow: "2027 vision",
    title: "What would make you genuinely proud of yourself by December 2027?",
    description: "Write it like a promise, not a resolution. One honest paragraph is plenty.",
  },
  {
    short: "Horizon",
    eyebrow: "Long-term vision",
    title: "Where do you see yourself in 5–10 years?",
    description: "Paint the picture. Career, home, people, the way a normal Tuesday feels.",
  },
  {
    short: "Coaching",
    eyebrow: "Accountability preferences",
    title: "How should Zaza coach you?",
    description: "Set the tone now. You can change it any time from your profile.",
  },
];

/* ---------- Helpers ---------- */

const asString = (v: unknown): string => (typeof v === "string" ? v : "");
const asStringArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/** Merge stored JSON with defaults and keep every field the right shape. */
export function normalizeAnswers(raw: unknown): OnboardingAnswers {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawDescriptions = (src.goalDescriptions && typeof src.goalDescriptions === "object"
    ? src.goalDescriptions
    : {}) as Record<string, unknown>;
  const goalDescriptions: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawDescriptions)) {
    if (typeof v === "string") goalDescriptions[k] = v;
  }
  const customGoals = Array.isArray(src.customGoals)
    ? src.customGoals
        .filter((g): g is Record<string, unknown> => Boolean(g) && typeof g === "object")
        .map((g) => ({ title: asString(g.title), description: asString(g.description) }))
        .filter((g) => g.title.trim().length > 0)
    : [];

  return {
    nickname: asString(src.nickname),
    ageRange: asString(src.ageRange),
    occupation: asString(src.occupation),
    occupationOther: asString(src.occupationOther),
    wakeTime: asString(src.wakeTime),
    sleepTime: asString(src.sleepTime),
    schedule: asString(src.schedule),
    productiveHours: asString(src.productiveHours),
    socialStyle: asString(src.socialStyle),
    humour: asString(src.humour),
    accountabilityStyle: asString(src.accountabilityStyle),
    competitiveness: asString(src.competitiveness),
    procrastination: asStringArray(src.procrastination),
    distractions: asStringArray(src.distractions),
    distractionOther: asString(src.distractionOther),
    interests: asStringArray(src.interests),
    customInterests: asStringArray(src.customInterests),
    goals: asStringArray(src.goals),
    goalDescriptions,
    customGoals,
    vision2027: asString(src.vision2027),
    longTermVision: asString(src.longTermVision),
    challengeIntensity: asString(src.challengeIntensity),
    aiTone: asString(src.aiTone),
    dailyMinutes: asString(src.dailyMinutes),
    neverJokeAbout: asStringArray(src.neverJokeAbout),
  };
}

/** Trim text fields and keep only descriptions for selected goals. */
export function sanitizeAnswers(a: OnboardingAnswers): OnboardingAnswers {
  const clean: OnboardingAnswers = {
    ...a,
    nickname: a.nickname.trim().slice(0, 40),
    occupationOther: a.occupationOther.trim().slice(0, 60),
    distractionOther: a.distractionOther.trim().slice(0, 120),
    customInterests: a.customInterests.map((s) => s.trim().slice(0, 40)).filter(Boolean),
    vision2027: a.vision2027.trim().slice(0, 1200),
    longTermVision: a.longTermVision.trim().slice(0, 1200),
    neverJokeAbout: a.neverJokeAbout.map((s) => s.trim().slice(0, 40)).filter(Boolean),
    goalDescriptions: {},
    customGoals: a.customGoals
      .map((g) => ({ title: g.title.trim().slice(0, 60), description: g.description.trim().slice(0, 300) }))
      .filter((g) => g.title.length > 0),
  };
  const selected = new Set(a.goals);
  for (const [key, value] of Object.entries(a.goalDescriptions)) {
    if (selected.has(key) && value.trim()) {
      clean.goalDescriptions[key] = value.trim().slice(0, 300);
    }
  }
  if (clean.occupation !== "other") clean.occupationOther = "";
  return clean;
}

export type StepErrors = Partial<Record<keyof OnboardingAnswers, string>>;

/** Validate one step. Keys match answer keys so inputs can clear their own error. */
export function validateStep(step: number, a: OnboardingAnswers): StepErrors {
  const e: StepErrors = {};
  switch (step) {
    case 0:
      if (a.nickname.trim().length < 2) e.nickname = "Add a nickname with at least 2 characters.";
      if (!a.occupation) e.occupation = "Choose the option that fits you best.";
      else if (a.occupation === "other" && !a.occupationOther.trim())
        e.occupationOther = "Tell us your occupation in a word or two.";
      break;
    case 1:
      if (!a.wakeTime) e.wakeTime = "Pick your usual wake-up time.";
      if (!a.sleepTime) e.sleepTime = "Pick your usual bedtime.";
      if (!a.schedule) e.schedule = "Choose the schedule closest to yours.";
      if (!a.productiveHours) e.productiveHours = "Choose how many productive hours you usually have.";
      break;
    case 2:
      if (!a.socialStyle) e.socialStyle = "Pick the one closest to you.";
      if (!a.humour) e.humour = "What makes you laugh?";
      if (!a.accountabilityStyle) e.accountabilityStyle = "Choose how you like to be held to account.";
      if (!a.competitiveness) e.competitiveness = "Pick the one closest to you.";
      if (a.procrastination.length === 0) e.procrastination = "Choose at least one.";
      if (a.distractions.length === 0) e.distractions = "Choose at least one distraction.";
      break;
    case 3:
      if (a.interests.length + a.customInterests.length === 0) e.interests = "Pick at least one interest.";
      break;
    case 4:
      if (a.goals.length + a.customGoals.filter((g) => g.title.trim()).length === 0)
        e.goals = "Choose at least one goal.";
      break;
    case 5:
      if (a.vision2027.trim().length < 8)
        e.vision2027 = "Tell us a little more — even one honest sentence helps.";
      break;
    case 6:
      if (a.longTermVision.trim().length < 8)
        e.longTermVision = "Tell us a little more — even one honest sentence helps.";
      break;
    case 7:
      if (!a.challengeIntensity) e.challengeIntensity = "Choose how hard Zaza should push.";
      if (!a.aiTone) e.aiTone = "Choose a communication style.";
      if (!a.dailyMinutes) e.dailyMinutes = "Choose how much time you can give each day.";
      break;
  }
  return e;
}

export const labelFor = (options: Option[], value: string): string =>
  options.find((o) => o.value === value)?.label ?? "";
