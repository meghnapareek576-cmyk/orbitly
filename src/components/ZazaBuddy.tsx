import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Flame, PencilLine, Sparkles, X } from "lucide-react";
import {
  DoodleNote,
  FootprintsDoodle,
  PlanetDoodle,
  SparkleDoodle,
  StarDoodle,
  SunflowerDoodle,
} from "./Doodles";
import { Zaza, type ZazaPose } from "./Zaza";
import {
  setZazaName,
  subscribeZazaReaction,
  useZazaName,
  type ZazaReaction,
} from "../lib/zaza";

type Speech = { pose: ZazaPose; text: string };

/** Slightly goofy lines Zaza says now and then when there is nothing urgent to react to. */
const FUNNY_LINES: Speech[] = [
  { pose: "happy", text: "My antennae pick up good ideas. Also snacks. Mostly snacks." },
  { pose: "curious", text: "Sunflower fact: they turn toward the light. So can you. I checked." },
  { pose: "happy", text: "I checked the stars for you. They said: one task at a time." },
  { pose: "curious", text: "Beep boop. That was me clearing my throat. Hi!" },
  { pose: "happy", text: "On my planet, 'later' is a four-letter word. Oh wait." },
  { pose: "curious", text: "Gravity is optional here. Starting is not. Tiny step?" },
];

/** Short lines for the sidebar buddy. */
const SIDE_LINES: string[] = [
  "One tiny step is still a launch.",
  "My antennae say: you've got this.",
  "Water yourself like a sunflower. Snack first.",
  "Beep boop. That means 'proud of you'.",
  "Tomorrow is a fresh orbit.",
  "Small steps, kept daily. I like that motto.",
];

function buddyReaction(reaction: ZazaReaction): Speech {
  if (reaction.type === "mission") {
    return {
      pose: "celebrate",
      text: `"${reaction.title}" is done! +${reaction.xp} XP. I am doing a happy spin around the sunflower!`,
    };
  }
  if (reaction.type === "achievement") {
    return {
      pose: "proud",
      text: `New milestone unlocked: "${reaction.title}"! Look at us growing.`,
    };
  }
  return {
    pose: "encourage",
    text: "Check-in saved. Honesty is rocket fuel — thank you for telling the truth.",
  };
}

function sideReaction(reaction: ZazaReaction, name: string): Speech {
  if (reaction.type === "mission") {
    return { pose: "celebrate", text: `${name} is cheering: "${reaction.title}" done! +${reaction.xp} XP` };
  }
  if (reaction.type === "achievement") {
    return { pose: "proud", text: `Milestone unlocked: ${reaction.title}!` };
  }
  return { pose: "encourage", text: "Check-in saved. Honesty is rocket fuel." };
}

function sideLine(reaction: ZazaReaction): string {
  if (reaction.type === "mission") return `"${reaction.title}" done! +${reaction.xp} XP`;
  if (reaction.type === "achievement") return `Milestone unlocked: ${reaction.title}!`;
  return "Check-in saved. Honesty is rocket fuel.";
}

type ZazaBuddyProps = {
  loading: boolean;
  streak: number;
  todayTotal: number;
  todayCompleted: number;
  pendingCount: number;
};

/**
 * Dashboard companion card: Zaza reacts to real progress (today's missions, streaks,
 * pending work), celebrates completions, and can be renamed. The name is kept in this browser.
 */
export function ZazaBuddy({ loading, streak, todayTotal, todayCompleted, pendingCount }: ZazaBuddyProps) {
  const name = useZazaName();
  const [reaction, setReaction] = useState<Speech | null>(null);
  const [funnyIndex, setFunnyIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () =>
      subscribeZazaReaction((incoming) => {
        setReaction(buddyReaction(incoming));
        if (reactionTimer.current) clearTimeout(reactionTimer.current);
        reactionTimer.current = setTimeout(() => setReaction(null), 9000);
      }),
    [],
  );

  useEffect(() => {
    const id = setInterval(() => setFunnyIndex((i) => (i + 1) % (FUNNY_LINES.length + 1)), 14000);
    return () => clearInterval(id);
  }, []);

  useEffect(
    () => () => {
      if (reactionTimer.current) clearTimeout(reactionTimer.current);
    },
    [],
  );

  let base: Speech;
  if (loading) {
    base = { pose: "happy", text: "Waking up my antennae… one moment." };
  } else if (todayTotal > 0 && todayCompleted >= todayTotal) {
    base = {
      pose: "celebrate",
      text: `You finished all ${todayTotal} of today's ${todayTotal === 1 ? "mission" : "missions"}! I am doing a zero-gravity happy dance for you.`,
    };
  } else if (todayTotal > 0 && todayCompleted > 0) {
    base = {
      pose: "proud",
      text: `${todayCompleted} of ${todayTotal} missions done today — nice momentum! One small step at a time.`,
    };
  } else if (streak >= 7) {
    base = {
      pose: "proud",
      text: `${streak} days in a row! My antennae are glowing. You are building something real.`,
    };
  } else if (pendingCount > 0) {
    base = {
      pose: "encourage",
      text:
        pendingCount === 1
          ? "One mission is waiting from an earlier day. Pick the tiniest first step. I will cheer from here."
          : `${pendingCount} missions are waiting from earlier days. Pick the tiniest first step. I will cheer from here.`,
    };
  } else if (todayTotal > 0 && todayCompleted === 0) {
    base = {
      pose: "encourage",
      text: "Today's plan is still open. Start with the smallest mission, or just the first two minutes of it. I believe in you.",
    };
  } else if (todayTotal === 0) {
    base = {
      pose: "curious",
      text: "No plan yet for today. Ask Zaza for a small one, and I will bring the snacks.",
    };
  } else {
    base = { pose: "happy", text: "You're here, and that counts." };
  }

  const funnyActive =
    !reaction && !loading && (base.pose === "happy" || base.pose === "curious") && funnyIndex > 0;
  const speech: Speech = reaction ?? (funnyActive ? FUNNY_LINES[funnyIndex - 1] : base);

  const startEdit = () => {
    setDraft(name);
    setEditing(true);
  };

  const saveName = (event: FormEvent) => {
    event.preventDefault();
    setZazaName(draft);
    setEditing(false);
  };

  return (
    <section className="zaza-buddy col-12" aria-label={`${name}, your alien buddy`}>
      <StarDoodle size={22} className="zaza-buddy__doodle zaza-buddy__doodle--star" />
      <PlanetDoodle size={44} className="zaza-buddy__doodle zaza-buddy__doodle--planet" />
      <FootprintsDoodle size={40} className="zaza-buddy__doodle zaza-buddy__doodle--prints" />
      <SunflowerDoodle size={58} className="zaza-buddy__doodle zaza-buddy__doodle--flower" />
      <SparkleDoodle size={20} className="zaza-buddy__doodle zaza-buddy__doodle--sparkle" />

      <div className="zaza-buddy__stage">
        <Zaza pose={speech.pose} size={168} className="zaza-buddy__alien" />
      </div>

      <div className="zaza-buddy__copy">
        {editing ? (
          <form className="zaza-rename" onSubmit={saveName}>
            <label className="sr-only" htmlFor="zaza-name-input">
              Alien buddy name
            </label>
            <input
              id="zaza-name-input"
              className="zaza-rename__input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={20}
              placeholder="Zaza"
              autoFocus
            />
            <button type="submit" className="btn btn--primary btn--sm">
              <Check size={14} aria-hidden="true" />
              Save
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(false)}>
              <X size={14} aria-hidden="true" />
              Cancel
            </button>
          </form>
        ) : (
          <>
            <p className="eyebrow zaza-buddy__eyebrow">
              <Sparkles size={13} aria-hidden="true" />
              Your alien buddy
            </p>
            <h2 className="zaza-buddy__name">
              {name}
              <button
                type="button"
                className="zaza-rename__btn"
                onClick={startEdit}
                aria-label={`Rename ${name}`}
                title="Rename your buddy"
              >
                <PencilLine size={15} aria-hidden="true" />
              </button>
            </h2>
          </>
        )}

        <div className="zaza-bubble" role="status" aria-live="polite">
          <p className="zaza-bubble__text">{speech.text}</p>
        </div>

        <div className="zaza-buddy__chips">
          {streak > 0 && (
            <span className="zaza-chip">
              <Flame size={13} aria-hidden="true" />
              {streak}-day streak
            </span>
          )}
          {todayTotal > 0 && (
            <span className="zaza-chip">
              <StarDoodle size={12} />
              {todayCompleted} of {todayTotal} today
            </span>
          )}
          {pendingCount > 0 && (
            <span className="zaza-chip">
              <Sparkles size={12} aria-hidden="true" />
              {pendingCount} waiting
            </span>
          )}
        </div>

        <DoodleNote icon="sunflower" className="zaza-buddy__note">
          one small step still counts as orbit
        </DoodleNote>
      </div>
    </section>
  );
}

/**
 * Compact Zaza for the sidebar. Shows short messages, and cheers when real events happen
 * on any page (mission complete, milestone unlocked, check-in saved).
 */
export function ZazaSide() {
  const name = useZazaName();
  const [reaction, setReaction] = useState<Speech | null>(null);
  const [lineIndex, setLineIndex] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () =>
      subscribeZazaReaction((incoming) => {
        setReaction(sideReaction(incoming, name));
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setReaction(null), 7000);
      }),
    [name],
  );

  useEffect(() => {
    const id = setInterval(() => setLineIndex((i) => (i + 1) % SIDE_LINES.length), 16000);
    return () => clearInterval(id);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const pose: ZazaPose = reaction?.pose ?? "happy";
  const text = reaction?.text ?? SIDE_LINES[lineIndex];

  return (
    <div className="zaza-side">
      <Zaza pose={pose} size={54} className="zaza-side__alien" />
      <div className="zaza-side__copy">
        <p className="zaza-side__name">{name}</p>
        <p className="zaza-side__bubble">{text}</p>
      </div>
    </div>
  );
}

/** Short helper so callers can build reaction text without importing the union type. */
export function zazaReactionText(reaction: ZazaReaction): string {
  return sideLine(reaction);
}
