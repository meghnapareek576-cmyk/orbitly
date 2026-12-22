import { useSyncExternalStore } from "react";
import {
  generateMissionSpeech,
  type MissionAction,
  type ZazaMissionReactionInput,
  type ZazaSpeech,
} from "./zazaReactions";

export type { MissionAction, ZazaMissionReactionInput, ZazaPose, ZazaProgressContext, ZazaSpeech } from "./zazaReactions";

/** Default name of the alien buddy. Users can rename it; the name is kept in this browser. */
export const DEFAULT_ZAZA_NAME = "Zaza";

const NAME_KEY = "accountability-companion:zaza-name";
const REACT_EVENT = "ac:zaza-react";
const MAX_NAME_LENGTH = 20;

const nameListeners = new Set<() => void>();
let cachedName: string | null = null;

function normalizeName(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim().slice(0, MAX_NAME_LENGTH);
  return trimmed || DEFAULT_ZAZA_NAME;
}

function readName(): string {
  if (cachedName !== null) return cachedName;
  try {
    cachedName = normalizeName(window.localStorage.getItem(NAME_KEY));
  } catch {
    cachedName = DEFAULT_ZAZA_NAME;
  }
  return cachedName;
}

function emitNameChange(): void {
  nameListeners.forEach((listener) => listener());
}

export function setZazaName(value: string): void {
  const next = normalizeName(value);
  cachedName = next;
  try {
    window.localStorage.setItem(NAME_KEY, next);
  } catch {
    // The name still updates in memory when storage is blocked.
  }
  emitNameChange();
}

function subscribeName(listener: () => void): () => void {
  nameListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== NAME_KEY) return;
    cachedName = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    nameListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Current alien buddy name. Defaults to Zaza and stays in sync across components and tabs. */
export function useZazaName(): string {
  return useSyncExternalStore(subscribeName, readName, () => DEFAULT_ZAZA_NAME);
}

/* ---------- Zaza reactions to real user events ---------- */

export type ZazaReaction =
  | { type: "mission-action"; speech: ZazaSpeech; title: string; action: MissionAction }
  | { type: "achievement"; title: string }
  | { type: "checkin" };

/* ---------- Latest mission reaction shown in the floating speech bubble ---------- */

export type ZazaNotice = { id: number; speech: ZazaSpeech; title: string };

let activeNotice: ZazaNotice | null = null;
let noticeSeq = 0;
const noticeListeners = new Set<() => void>();

function emitNotice(): void {
  noticeListeners.forEach((listener) => listener());
}

function subscribeNotice(listener: () => void): () => void {
  noticeListeners.add(listener);
  return () => noticeListeners.delete(listener);
}

function readNotice(): ZazaNotice | null {
  return activeNotice;
}

/** Latest un-dismissed Zaza reaction, or null. */
export function useZazaNotice(): ZazaNotice | null {
  return useSyncExternalStore(subscribeNotice, readNotice, () => null);
}

export function dismissZazaNotice(id?: number): void {
  if (!activeNotice) return;
  if (id != null && activeNotice.id !== id) return;
  activeNotice = null;
  emitNotice();
}

/** Tell Zaza about something real that just happened (mission action, milestone, check-in). */
export function announceZaza(reaction: ZazaReaction | { type: "mission"; title: string; xp: number }): void {
  try {
    let outgoing: ZazaReaction;
    if (reaction.type === "mission") {
      // Legacy shape kept for older callers: treat it as a mission completion.
      const speech = generateMissionSpeech({
        action: "completed",
        missionId: "legacy",
        title: reaction.title,
        xp: reaction.xp,
        context: {
          todayTotal: 1,
          todayCompleted: 0,
          openToday: 1,
          pendingCount: 0,
          streak: 0,
          longestStreak: 0,
          missionsCompleted: 0,
          missionsSkipped: 0,
        },
      });
      outgoing = { type: "mission-action", speech, title: reaction.title, action: "completed" };
    } else if (reaction.type === "mission-action") {
      outgoing = reaction;
    } else {
      outgoing = reaction;
    }

    if (outgoing.type === "mission-action") {
      noticeSeq += 1;
      activeNotice = { id: noticeSeq, speech: outgoing.speech, title: outgoing.title };
      emitNotice();
    }
    window.dispatchEvent(new CustomEvent<ZazaReaction>(REACT_EVENT, { detail: outgoing }));
  } catch {
    // Reactions are a nice extra; never block the action that triggered them.
  }
}

/** Creates and announces the immediate Zaza reaction to a real mission action. */
export function announceMissionAction(input: ZazaMissionReactionInput): ZazaSpeech | null {
  try {
    const speech = generateMissionSpeech(input);
    announceZaza({ type: "mission-action", speech, title: input.title, action: input.action });
    return speech;
  } catch {
    return null;
  }
}

export function subscribeZazaReaction(handler: (reaction: ZazaReaction) => void): () => void {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<ZazaReaction>).detail;
    if (detail && typeof detail.type === "string") handler(detail);
  };
  window.addEventListener(REACT_EVENT, listener);
  return () => window.removeEventListener(REACT_EVENT, listener);
}
