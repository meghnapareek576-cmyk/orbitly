import { getAiConfig } from "./config";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type CompletionResult = {
  content: string;
  model: string;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
};

export class DeepSeekError extends Error {
  status: number;
  code: string;
  headers: Record<string, string>;

  constructor(status: number, code: string, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.name = "DeepSeekError";
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

const REQUEST_TIMEOUT_MS = 60_000;

type CompletionOptions = {
  messages: ChatMessage[];
  /** Ask DeepSeek for a JSON object reply. */
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
};

/**
 * Calls the official DeepSeek chat completions endpoint.
 * Throws DeepSeekError with a clear message for every failure mode.
 */
export async function createChatCompletion(options: CompletionOptions): Promise<CompletionResult> {
  const config = getAiConfig();
  if (!config.configured) {
    throw new DeepSeekError(
      503,
      "AI_NOT_CONFIGURED",
      "The AI engine is not configured yet. Add GEMINI_API_KEY (free from aistudio.google.com/apikey) to .env.local on the server and restart it.",
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await fetch(config.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          messages: options.messages,
          temperature: options.temperature ?? 0.7,
          max_tokens: options.maxTokens ?? 800,
          stream: false,
          // Gemini's OpenAI-compatible endpoint does not need JSON mode:
          // every prompt already asks for a JSON object, and the parser
          // tolerates code fences.
          ...(options.json && config.provider !== "gemini" ? { response_format: { type: "json_object" } } : {}),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new DeepSeekError(504, "AI_TIMEOUT", "The AI service took too long to answer. Please try again.");
      }
      throw new DeepSeekError(
        502,
        "AI_UNAVAILABLE",
        "We could not reach the AI service. Check the server's internet connection and try again.",
      );
    }

    if (!response.ok) throw await mapDeepSeekHttpError(response, config.label, config.keyName);

    let data: {
      choices?: { message?: { content?: string } }[];
      model?: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    try {
      data = (await response.json()) as typeof data;
    } catch {
      throw new DeepSeekError(502, "AI_INVALID_RESPONSE", "The AI service returned an unreadable reply. Please try again.");
    }

    const content = data.choices?.[0]?.message?.content?.trim() ?? "";
    if (!content) {
      throw new DeepSeekError(502, "AI_EMPTY_RESPONSE", "The AI service returned an empty reply. Please try again.");
    }

    return {
      content,
      model: data.model ?? config.model,
      usage: data.usage
        ? {
            promptTokens: data.usage.prompt_tokens ?? 0,
            completionTokens: data.usage.completion_tokens ?? 0,
            totalTokens: data.usage.total_tokens ?? 0,
          }
        : null,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function mapDeepSeekHttpError(response: Response, label: string, keyName: string): Promise<DeepSeekError> {
  let detail = "";
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    detail = body?.error?.message ?? "";
  } catch {
    // Body is not JSON; status code is enough.
  }

  const status = response.status;

  if (status === 401 || status === 403) {
    return new DeepSeekError(
      502,
      "AI_AUTH_FAILED",
      `The AI service rejected the server's API key. Check ${keyName} on the server.`,
    );
  }
  if (status === 402) {
    return new DeepSeekError(
      502,
      "AI_INSUFFICIENT_BALANCE",
      `The ${label} account has no remaining balance. Top up your ${label} account and try again.`,
    );
  }
  if (status === 429) {
    const retryAfter = Number(response.headers.get("retry-after"));
    return new DeepSeekError(
      429,
      "AI_RATE_LIMITED",
      "The AI service limit is reached for now. Please wait a few seconds and try again.",
      Number.isFinite(retryAfter) && retryAfter > 0 ? { "retry-after": String(Math.ceil(retryAfter)) } : {},
    );
  }
  if (status === 400 || status === 422) {
    return new DeepSeekError(
      502,
      "AI_BAD_REQUEST",
      "The AI service could not process this request. Try a shorter or simpler message.",
    );
  }
  if (status >= 500) {
    return new DeepSeekError(502, "AI_UNAVAILABLE", "The AI service is having trouble right now. Please try again in a moment.");
  }
  return new DeepSeekError(
    502,
    "AI_ERROR",
    detail ? `The AI service returned an error: ${detail.slice(0, 160)}` : "The AI service returned an error.",
  );
}
