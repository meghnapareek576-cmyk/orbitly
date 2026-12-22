import { HttpError } from "./http";

/**
 * Simple in-memory limit per user to protect the DeepSeek key.
 * Resets when the server restarts. For multiple servers, move this to a shared store.
 */
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;

const hits = new Map<string, number[]>();

export function enforceUserRateLimit(userId: string): void {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    const retryAfter = Math.max(1, Math.ceil((WINDOW_MS - (now - recent[0])) / 1000));
    throw new HttpError(429, "RATE_LIMITED", "You are sending requests very quickly. Please wait a moment and try again.", {
      "retry-after": String(retryAfter),
    });
  }
  recent.push(now);
  hits.set(userId, recent);

  // Keep the map from growing forever.
  if (hits.size > 5000) {
    for (const [key, times] of hits) {
      if (times.every((t) => now - t >= WINDOW_MS)) hits.delete(key);
    }
  }
}
