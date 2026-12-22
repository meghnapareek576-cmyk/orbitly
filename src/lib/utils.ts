export function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function formatFullDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function formatMonthYear(date: Date): string {
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function formatShortMonth(date: Date): string {
  return date.toLocaleDateString("en-GB", { month: "short" });
}

/** ISO week number (1–53). */
export function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** Monday-first index of the current weekday (0 = Monday, 6 = Sunday). */
export function getMondayFirstIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** Local calendar date as YYYY-MM-DD (not UTC, so "today" matches the user's clock). */
export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayLocalIso(): string {
  return toLocalIsoDate(new Date());
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDaysToIso(iso: string, days: number): string {
  const dt = parseIso(iso);
  dt.setDate(dt.getDate() + days);
  return toLocalIsoDate(dt);
}

/** Monday of the week that contains the given ISO date. */
export function mondayOfIso(iso: string): string {
  const dt = parseIso(iso);
  return addDaysToIso(iso, -((dt.getDay() + 6) % 7));
}

export function formatShortIsoDate(iso: string): string {
  return parseIso(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
