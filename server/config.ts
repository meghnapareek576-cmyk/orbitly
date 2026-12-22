/* Server-only configuration. Values come from .env.local or the environment. */

export const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
export const DEEPSEEK_ENDPOINT = "https://api.deepseek.com/chat/completions";
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-chat";

export type AiProvider = "gemini" | "deepseek";

export type AiConfig = {
  apiKey: string;
  model: string;
  configured: boolean;
  provider: AiProvider;
  endpoint: string;
  /** Human-readable provider name for logs and error messages. */
  label: string;
  /** Environment variable that holds the key. */
  keyName: string;
};

function looksReal(key: string): boolean {
  return key.length > 0 && !key.toLowerCase().includes("your-");
}

/**
 * Free Gemini is the default AI provider. DeepSeek stays supported when only
 * DEEPSEEK_API_KEY is set. If both keys exist, Gemini wins.
 */
export function getAiConfig(): AiConfig {
  const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  const deepseekKey = (process.env.DEEPSEEK_API_KEY ?? "").trim();

  if (looksReal(geminiKey)) {
    const model = (process.env.GEMINI_MODEL ?? process.env.AI_MODEL ?? "").trim() || DEFAULT_GEMINI_MODEL;
    return {
      apiKey: geminiKey,
      model,
      configured: true,
      provider: "gemini",
      endpoint: GEMINI_ENDPOINT,
      label: "Gemini",
      keyName: "GEMINI_API_KEY",
    };
  }

  if (looksReal(deepseekKey)) {
    const model = (process.env.DEEPSEEK_MODEL ?? process.env.AI_MODEL ?? "").trim() || DEFAULT_DEEPSEEK_MODEL;
    return {
      apiKey: deepseekKey,
      model,
      configured: true,
      provider: "deepseek",
      endpoint: DEEPSEEK_ENDPOINT,
      label: "DeepSeek",
      keyName: "DEEPSEEK_API_KEY",
    };
  }

  const model = (process.env.GEMINI_MODEL ?? process.env.AI_MODEL ?? "").trim() || DEFAULT_GEMINI_MODEL;
  return {
    apiKey: "",
    model,
    configured: false,
    provider: "gemini",
    endpoint: GEMINI_ENDPOINT,
    label: "Gemini",
    keyName: "GEMINI_API_KEY",
  };
}

/** Kept as an alias so older imports keep working. */
export function getDeepSeekConfig(): AiConfig {
  return getAiConfig();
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

/** Local dev binds to loopback only. Known cloud hosts bind to all interfaces. */
export function getServerHost(): string {
  const host = (process.env.HOST ?? "").trim();
  if (host) return host;
  const onCloud = Boolean(
    process.env.RENDER ??
      process.env.FLY_APP_NAME ??
      process.env.KOYEB_APP_NAME ??
      process.env.ZEABUR ??
      (process.env.NODE_ENV === "production" && process.env.PORT),
  );
  return onCloud ? "0.0.0.0" : "127.0.0.1";
}

export function getAllowedOrigin(): string | null {
  const origin = (process.env.ALLOWED_ORIGIN ?? "").trim();
  return origin ? origin.replace(/\/+$/, "") : null;
}
