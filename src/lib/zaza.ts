import { useSyncExternalStore } from "react";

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
  | { type: "mission"; title: string; xp: number }
  | { type: "achievement"; title: string }
  | { type: "checkin" };

/** Tell Zaza about something real that just happened (mission completed, milestone unlocked, check-in saved). */
export function announceZaza(reaction: ZazaReaction): void {
  try {
    window.dispatchEvent(new CustomEvent<ZazaReaction>(REACT_EVENT, { detail: reaction }));
  } catch {
    // Reactions are a nice extra; never block the action that triggered them.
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
