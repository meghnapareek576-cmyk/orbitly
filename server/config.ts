/* Server-only configuration. Values come from .env.local or the environment. */

export const DEEPSEEK_ENDPOINT = "https://api.deepseek.com/chat/completions";
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-chat";

export type DeepSeekConfig = {
  apiKey: string;
  model: string;
  configured: boolean;
};

export function getDeepSeekConfig(): DeepSeekConfig {
  const apiKey = (process.env.DEEPSEEK_API_KEY ?? "").trim();
  const model = (process.env.DEEPSEEK_MODEL ?? "").trim() || DEFAULT_DEEPSEEK_MODEL;
  return { apiKey, model, configured: apiKey.length > 0 && !apiKey.toLowerCase().includes("your-") };
}

export type SupabaseServerConfig = {
  url: string;
  anonKey: string;
  configured: boolean;
};

export function getSupabaseServerConfig(): SupabaseServerConfig {
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "").trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  const configured =
    /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url) &&
    anonKey.length > 20 &&
    !anonKey.toLowerCase().includes("your-");
  return { url, anonKey, configured };
}

export function getServerPort(): number {
  const port = Number(process.env.API_PORT ?? process.env.PORT ?? 8787);
  return Number.isFinite(port) && port > 0 ? port : 8787;
}

/** Local dev binds to loopback. Cloud hosts (with PORT set) bind to all interfaces. */
export function getServerHost(): string {
  const host = (process.env.HOST ?? "").trim();
  if (host) return host;
  return process.env.PORT ? "0.0.0.0" : "127.0.0.1";
}

export function getAllowedOrigin(): string | null {
  const origin = (process.env.ALLOWED_ORIGIN ?? "").trim();
  return origin ? origin.replace(/\/+$/, "") : null;
}
