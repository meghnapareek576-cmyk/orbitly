/* =========================================================
   Zaza's instant mission reactions.
   Runs locally in the browser so every mission action gets
   an immediate, varied reply with a matching face.
   ========================================================= */

import { addDaysToIso, formatShortIsoDate, todayLocalIso } from "./utils";

export type ZazaPose =
  | "happy"
  | "celebrate"
  | "encourage"
  | "proud"
  | "curious"
  | "wink"
  | "sassy"
  | "strict"
  | "gentle";

export type MissionAction = "completed" | "skipped" | "rescheduled";

export type ZazaProgressContext = {
  /** Today's missions before this action. */
  todayTotal: number;
  todayCompleted: number;
  /** Open missions for today before this action. */
  openToday: number;
  /** Open missions from earlier days before this action. */
  pendingCount: number;
  streak: number;
  longestStreak: number;
  missionsCompleted: number;
  missionsSkipped: number;
};

export type ZazaMissionReactionInput = {
  action: MissionAction;
  missionId: string;
  title: string;
  /** XP earned on completion. */
  xp?: number;
  difficulty?: number | null;
  missionDate?: string;
  reason?: string;
  newDate?: string;
  context: ZazaProgressContext;
};

export type ZazaSpeech = {
  pose: ZazaPose;
  text: string;
  /** Short version for the sidebar bubble. */
  shortText: string;
  action: MissionAction;
};

/* ---------- Memory of past reactions (kept in this browser) ---------- */

type Memory = {
  recentIds: string[];
  actions: MissionAction[];
  missionHistory: { missionId: string; action: MissionAction }[];
};

const MEMORY_KEY = "accountability-companion:zaza-memory-v1";

function loadMemory(): Memory {
  try {
    const raw = window.localStorage.getItem(MEMORY_KEY);
    if (!raw) return { recentIds: [], actions: [], missionHistory: [] };
    const parsed = JSON.parse(raw) as Partial<Memory>;
    return {
      recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds.filter((x) => typeof x === "string") : [],
      actions: Array.isArray(parsed.actions)
        ? parsed.actions.filter((x): x is MissionAction => x === "completed" || x === "skipped" || x === "rescheduled")
        : [],
      missionHistory: Array.isArray(parsed.missionHistory)
        ? parsed.missionHistory.filter(
            (x): x is { missionId: string; action: MissionAction } =>
              Boolean(x) && typeof x.missionId === "string" && typeof x.action === "string",
          )
        : [],
    };
  } catch {
    return { recentIds: [], actions: [], missionHistory: [] };
  }
}

function saveMemory(memory: Memory): void {
  try {
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // Memory is a nice extra; reactions still work when storage is blocked.
  }
}

/* ---------- Small helpers ---------- */

type Line = { text: string; short?: string };
type PickedLine = Line & { id: string; ids: string[] };

function clipText(value: string, max: number): string {
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function clipTitle(title: string): string {
  return clipText(title || "Your mission", 46);
}

function pickLine(key: string, lines: Line[], recentIds: string[]): PickedLine {
  const mapped = lines.map((line, idx) => ({ ...line, id: `${key}-${idx}`, ids: [`${key}-${idx}`] }));
  const fresh = mapped.filter((line) => !recentIds.includes(line.id));
  const pool = fresh.length > 0 ? fresh : mapped;
  return pool[Math.floor(Math.random() * pool.length)];
}

function maybeCombine(base: PickedLine, tail: PickedLine | null, chance = 0.7): PickedLine {
  if (!tail) return base;
  if (Math.random() > chance) return { ...base, short: base.short ?? base.text, ids: base.ids };
  const combined = `${base.text} ${tail.text}`;
  if (combined.length > 290) return { ...base, short: base.short ?? base.text, ids: base.ids };
  return { ...base, text: combined, id: `${base.id}+${tail.id}`, ids: [...base.ids, ...tail.ids] };
}

function shortFrom(text: string): string {
  const clipped = clipText(text, 96);
  return clipped;
}

/** True when the reason points to illness, an emergency or real hardship. */
export function isSeriousReason(reason: string | null | undefined): boolean {
  const text = (reason ?? "").toLowerCase();
  if (!text.trim()) return false;
  const serious =
    /\b(sick|ill|illness|unwell|fever|flu|pneumonia|covid|hospital|hospitali[sz]ed|emergency|accident|injur(?:y|ed)|surgery|operation|doctor|clinic|migraine|food poisoning|vomit(?:ing)?|pregnan\w*|miscarr\w*|period pain|cramps|depress\w*|anxi\w*|panic|mental health|crisis|grief|griev\w*|death|died|passed away|funeral|bereav\w*|family emergency|burnout|exhaust\w*|overwhelm\w*|stressed|stress|bad day|can'?t breathe|chest pain|therapy|therapist|medication|allergic reaction|severe pain|pain|concussion)\b/;
  return serious.test(text);
}

function deadlineLabel(iso: string | undefined): string {
  if (!iso) return "soon";
  const today = todayLocalIso();
  if (iso === today) return "today";
  if (iso === addDaysToIso(today, 1)) return `tomorrow (${formatShortIsoDate(iso)})`;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return formatShortIsoDate(iso);
  const weekday = new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "long" });
  return `${weekday} (${formatShortIsoDate(iso)})`;
}

function daysUntil(iso: string | undefined): number | null {
  if (!iso) return null;
  const today = todayLocalIso();
  const start = Date.parse(`${today}T00:00:00Z`);
  const end = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.round((end - start) / 86_400_000);
}

/* ---------- Completion responses ---------- */

function completionLines(t: string, xp: number): Line[] {
  return [
    { text: `"${t}" is done! Look at you, keeping promises and looking good doing it. +${xp} XP, hotshot.` },
    { text: `Ohh, "${t}" finished? My antennae just did a happy spin. Careful, earthling, competence is very attractive on you.` },
    { text: `Done and done! "${t}" never stood a chance. +${xp} XP for my favorite overachiever.` },
    { text: `Beep boop! "${t}" is complete. Cute AND productive? Pick a struggle, earthling.` },
    { text: `You said you would do "${t}", and then you actually did it. I am swooning in zero gravity.` },
    { text: `"${t}" complete. Someone is showing off today, and honestly? I am here for it.` },
    { text: `That follow-through! Keep this up and I might start flirting with your calendar.` },
    { text: `"${t}" done. No excuses, just action. That is the standard now, my favorite earthling.` },
    { text: `My home planet just pinged me: "They actually did it!" "${t}" is complete. +${xp} XP.` },
    { text: `Finished "${t}"! I am clapping with all three fingers. That is a lot of clapping.` },
    { text: `"${t}" — conquered. You make hard work look unfairly cute.` },
    { text: `Another promise kept: "${t}". You are becoming dangerously reliable, and I kind of love it.` },
    { text: `Look at that. "${t}" done, +${xp} XP, and my whole antennae array is glowing.` },
    { text: `"${t}"? Handled. You keep surprising me, and I do not say that to just any earthling.` },
  ];
}

function completionTails(input: {
  t: string;
  completedAfter: number;
  totalAfter: number;
  openAfter: number;
  streak: number;
  difficulty: number;
  previousActions: MissionAction[];
  missionsCompleted: number;
}): Line[] {
  const tails: Line[] = [];
  const { completedAfter, totalAfter, openAfter, streak, difficulty, previousActions } = input;
  if (totalAfter > 0 && completedAfter >= totalAfter) {
    tails.push({
      text: `You cleared all ${totalAfter} missions today. I am doing a full orbit in your honor.`,
      short: `All ${totalAfter} missions today are done!`,
    });
  } else if (openAfter === 1) {
    tails.push({ text: "One more mission left today. Finish it and I will be insufferably proud." });
  } else if (openAfter > 1) {
    tails.push({ text: `${openAfter} still waiting today. Go on, I like watching you win.` });
  }

  const last = previousActions[previousActions.length - 1];
  if (last === "skipped") {
    tails.push({ text: "Back on track after that skip. That is the part that counts, and it looks good on you." });
  }

  const lastTwo = previousActions.slice(-2);
  if (lastTwo.length === 2 && lastTwo.every((a) => a === "skipped")) {
    tails.push({ text: "Two skips, then this. That is how you crush a comeback. Very attractive." });
  }

  if (streak >= 7) {
    tails.push({
      text: `${streak} days in a row? Okay, show-off, now you are just flexing.`,
      short: `${streak}-day streak and counting.`,
    });
  } else if (streak >= 3) {
    tails.push({ text: `${streak} days in a row. My antennae are glowing, and that is not just the starlight.` });
  }

  if (difficulty >= 4) {
    tails.push({ text: "And it was a tough one. Effort like that deserves a flirty little compliment: impressive." });
  }

  if (input.missionsCompleted >= 10 && input.missionsCompleted % 10 === 0) {
    tails.push({ text: `That is ${input.missionsCompleted} missions finished all time. Keep stacking them.` });
  }
  return tails;
}

/* ---------- Skip responses ---------- */

function seriousSkipLines(t: string): Line[] {
  return [
    {
      text: `Hey. That sounds heavy, and I am not going to tease you for it. "${t}" can wait. Take care of yourself first, okay?`,
      short: "That sounds heavy. Take care of you first. The mission can wait.",
    },
    {
      text: `That is a real reason, not an excuse. I am glad you told me. Drop "${t}" from your worry list for now and be kind to yourself.`,
      short: "That is a real reason. Be kind to yourself today.",
    },
    {
      text: `Sending you a soft antenna hug. Skipping "${t}" is the right call today. Rest, recover, and we will try again when you are ready.`,
      short: "Soft antenna hug. Rest first — we will try again later.",
    },
    {
      text: `No jokes from me right now. Health and life come first. "${t}" will still be here later, and so will I.`,
      short: "No jokes today. Health comes first. I am here for you.",
    },
    {
      text: `I hear you. That is a lot to carry, and you do not have to prove anything to me today. Take care of you, and we will pick "${t}" up when things are lighter.`,
      short: "That is a lot to carry. No guilt today — take care of you.",
    },
  ];
}

function sassySkipLines(t: string, reason: string): Line[] {
  const r = reason || "that reason";
  return [
    {
      text: `Oh, "${r}"? Uh-huh. "${t}" will be right here waiting while you negotiate with your alarm clock. No judgment. Okay, a little judgment.`,
      short: "Excuse noted. The mission is waiting, earthling.",
    },
    {
      text: `Skip "${t}"? I see. Procrastination called. It says you two are getting alarmingly close.`,
      short: "Procrastination called. It misses you.",
    },
    {
      text: `"${t}" is officially postponed? Bold. My antennae are judging you, and they are rarely wrong.`,
      short: "My antennae are judging you. Gently.",
    },
    {
      text: `Beep boop, sassy mode activated: "${r}" is not a reason, earthling, it is a plot twist. Now get back on track.`,
      short: "Sassy mode on. Plot twist detected. Get back on track.",
    },
    {
      text: `Ah, "${t}" slipped away because of "${r}". I am not saying you are procrastinating, but my spaceship's excuse detector is beeping.`,
      short: "Excuse detector beeping. One small step next, okay?",
    },
    {
      text: `No mission today? Fine. I will sit here on my sunflower and roast you gently until you come back.`,
      short: "I will wait on my sunflower. Bring a win next time.",
    },
    {
      text: `"${r}"? Cute. "${t}" is still on the menu, and I am a very patient alien with a very judgmental eyebrow.`,
      short: "Very judgmental eyebrow activated. Back on track soon?",
    },
  ];
}

function strictSkipLines(t: string): Line[] {
  return [
    {
      text: `Stop. Look at the mission. Read its title: "${t}". Now decide: skip it for real, or do the first two minutes. I am watching.`,
      short: "Two minutes on it. That is the deal. I am watching.",
    },
    {
      text: `Skipping "${t}" is a choice. Choose it honestly, then own the next step. My stardust patience is limited.`,
      short: "Own the choice and make the next step count.",
    },
    {
      text: `You do not need motivation. You need to start. Two minutes on "${t}". That is the deal, earthling.`,
      short: "You need to start, not motivation. Two minutes.",
    },
    {
      text: `Excuse logged, eyebrow raised. "${t}" stays on your conscience. Let's make tomorrow count.`,
      short: "Excuse logged. Tomorrow, we go again.",
    },
  ];
}

function skipBackOnTrackTails(input: {
  openAfter: number;
  streak: number;
  skipStreak: number;
}): Line[] {
  const tails: Line[] = [
    { text: "Shake it off. One skip is a blip, not a pattern. Finish one small thing next." },
    { text: "Now come on, earthling. Prove the excuse detector wrong next time." },
  ];
  if (input.skipStreak >= 2) {
    tails.push({
      text: `That is ${input.skipStreak} skips in a row, and I am putting my little moon boot down. Pick the easiest mission next and get moving.`,
      short: `${input.skipStreak} skips in a row. Easiest mission next, let's go.`,
    });
  }
  if (input.openAfter > 0) {
    tails.push({
      text: `You still have ${input.openAfter} open today. Set a timer, pick the easiest one, and make me proud.`,
      short: `${input.openAfter} open today. Pick the easiest one and go.`,
    });
  }
  if (input.streak >= 3) {
    tails.push({
      text: `Your ${input.streak}-day rhythm is too pretty to drop. Do not let one skip break it.`,
      short: `Protect that ${input.streak}-day streak. One small win today.`,
    });
  }
  return tails;
}

/* ---------- Reschedule responses ---------- */

function rescheduleLines(t: string, deadline: string): Line[] {
  return [
    {
      text: `Moved to ${deadline}, huh? I will mark my star calendar. Twice. I am keeping an eye on you, earthling.`,
      short: `Moved to ${deadline}. I am watching that calendar.`,
    },
    {
      text: `"${t}" is taking a little detour to ${deadline}. Cute. Now make sure it actually lands this time.`,
      short: `New date: ${deadline}. Make it land this time.`,
    },
    {
      text: `Postponing "${t}" until ${deadline}. Bold move. I will be here, tapping my little moon boots impatiently.`,
      short: `Postponed to ${deadline}. No more delaying, deal?`,
    },
    {
      text: `Oh, so "${t}" gets a second date on ${deadline}? Lucky mission. Now show up for it, charmer.`,
      short: `A second date with "${t}" on ${deadline}. Show up!`,
    },
    {
      text: `New deadline: ${deadline}. I wrote it in neon on my spaceship. No pressure. Okay, a little pressure.`,
      short: `New deadline: ${deadline}. No pressure. A little pressure.`,
    },
    {
      text: `"${t}" moves to ${deadline}. One reschedule is a plan; two is a habit. Let's break that habit, shall we?`,
      short: `Moved to ${deadline}. Let's break the postpone habit.`,
    },
    {
      text: `Moved to ${deadline}. Fine. But "${t}" still has your name on it. Next time, it gets done. No debate.`,
      short: `Moved to ${deadline}. Next time it gets done.`,
    },
  ];
}

function rescheduleTails(input: {
  openAfter: number;
  streak: number;
  moveCount: number;
  daysAway: number | null;
  serious: boolean;
}): Line[] {
  const tails: Line[] = [];
  if (input.serious) return tails;
  if (input.moveCount >= 2) {
    tails.push({
      text: `That is ${input.moveCount} moves for this mission. My eyebrow just climbed into my antennae. Actually do it next time, deal?`,
    });
  }
  if (input.daysAway != null && input.daysAway >= 3) {
    tails.push({
      text: `${input.daysAway} days is plenty of time to actually do it, so no last-minute panic this time.`,
    });
  }
  if (input.openAfter > 0) {
    tails.push({ text: "Until then, pick one small thing today so the day still counts." });
  }
  if (input.streak >= 3) {
    tails.push({ text: `Keep your ${input.streak}-day rhythm alive with one small win today.` });
  }
  return tails;
}

/* ---------- Main generator ---------- */

export function generateMissionSpeech(input: ZazaMissionReactionInput): ZazaSpeech {
  const memory = loadMemory();
  const previousActions = memory.actions;
  const t = clipTitle(input.title);
  const xp = input.xp ?? 10;
  const reason = clipText(input.reason ?? "", 44);
  const today = todayLocalIso();
  const isToday = input.missionDate === today;
  const difficulty = Math.min(5, Math.max(1, input.difficulty ?? 1));
  const context = input.context;
  const serious = isSeriousReason(input.reason);

  let picked: PickedLine;
  let pose: ZazaPose;

  if (input.action === "completed") {
    const completedAfter = context.todayCompleted + (isToday ? 1 : 0);
    const totalAfter = context.todayTotal;
    const openAfter = Math.max(0, context.openToday - (isToday ? 1 : 0));
    const base = pickLine("done", completionLines(t, xp), memory.recentIds);
    const tails = completionTails({
      t,
      completedAfter,
      totalAfter,
      openAfter,
      streak: context.streak,
      difficulty,
      previousActions,
      missionsCompleted: context.missionsCompleted + 1,
    });
    const tail = tails.length > 0 && Math.random() < 0.75 ? pickLine("done-tail", tails, memory.recentIds) : null;
    pose = completedAfter > 0 && completedAfter >= totalAfter && totalAfter > 0 ? "celebrate" : "proud";
    if (Math.random() < 0.3) pose = "wink";
    if (difficulty >= 4 && Math.random() < 0.35) pose = "wink";
    picked = maybeCombine(base, tail, 0.75);
  } else if (input.action === "skipped") {
    const openAfter = Math.max(0, context.openToday - (isToday ? 1 : 0));
    let skipStreak = 0;
    for (let i = previousActions.length - 1; i >= 0; i -= 1) {
      if (previousActions[i] === "skipped") skipStreak += 1;
      else break;
    }
    if (serious) {
      pose = "gentle";
      picked = pickLine("skip-serious", seriousSkipLines(t), memory.recentIds);
    } else {
      const strict = skipStreak >= 2;
      pose = strict ? "strict" : Math.random() < 0.45 ? "strict" : "sassy";
      const base = strict
        ? pickLine("skip-strict", strictSkipLines(t), memory.recentIds)
        : pickLine("skip-sassy", sassySkipLines(t, reason), memory.recentIds);
      const tails = skipBackOnTrackTails({ openAfter, streak: context.streak, skipStreak: skipStreak + 1 });
      const tail = tails.length > 0 && Math.random() < 0.7 ? pickLine("skip-tail", tails, memory.recentIds) : null;
      picked = maybeCombine(base, tail, 0.7);
    }
  } else {
    const deadline = deadlineLabel(input.newDate);
    const openAfter = Math.max(0, context.openToday - (isToday ? 1 : 0));
    const moveCount = memory.missionHistory.filter(
      (entry) => entry.missionId === input.missionId && entry.action === "rescheduled",
    ).length + 1;
    const daysAway = daysUntil(input.newDate);

    if (serious) {
      pose = "gentle";
      picked = pickLine(
        "resched-serious",
        [
          {
            text: `Moved to ${deadline}. I will skip the teasing today, because that sounds like a lot. Come back to "${t}" when you can.`,
            short: `Moved to ${deadline}. No teasing today — take care of you.`,
          },
          {
            text: `"${t}" is moved to ${deadline}. No jokes from me right now. Take care of what matters, and we will try again when things are calmer.`,
            short: `Moved to ${deadline}. Take care of what matters first.`,
          },
        ],
        memory.recentIds,
      );
    } else {
      pose = Math.random() < 0.5 ? "wink" : "sassy";
      const base = pickLine("resched", rescheduleLines(t, deadline), memory.recentIds);
      const tails = rescheduleTails({
        openAfter,
        streak: context.streak,
        moveCount,
        daysAway,
        serious,
      });
      const tail = tails.length > 0 && Math.random() < 0.65 ? pickLine("resched-tail", tails, memory.recentIds) : null;
      picked = maybeCombine(base, tail, 0.65);
    }
  }

  const text = picked.text;
  const shortText = picked.short ? clipText(picked.short, 100) : shortFrom(text);

  memory.recentIds = [...memory.recentIds, ...picked.ids].slice(-40);
  memory.actions = [...previousActions, input.action].slice(-8);
  memory.missionHistory = [
    ...memory.missionHistory,
    { missionId: input.missionId, action: input.action },
  ].slice(-24);
  saveMemory(memory);

  return { pose, text, shortText, action: input.action };
}
