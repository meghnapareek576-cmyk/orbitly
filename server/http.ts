/* Small HTTP helpers shared by every route. */

export class HttpError extends Error {
  status: number;
  code: string;
  headers: Record<string, string>;

  constructor(status: number, code: string, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export function errorResponse(error: HttpError): Response {
  return jsonResponse({ error: { code: error.code, message: error.message } }, error.status, error.headers);
}

export function withCors(response: Response, request: Request, allowedOrigin: string | null): Response {
  if (!allowedOrigin || request.headers.get("origin") !== allowedOrigin) return response;
  response.headers.set("Access-Control-Allow-Origin", allowedOrigin);
  response.headers.set("Access-Control-Allow-Headers", "authorization, content-type");
  response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.headers.set("Vary", "Origin");
  return response;
}

/** Reads and parses a JSON body. Returns {} for an empty body. */
export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (!text.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, "INVALID_JSON", "The request body must be valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new HttpError(400, "INVALID_BODY", "The request body must be a JSON object.");
  }
  return parsed as Record<string, unknown>;
}

/** Turns Supabase / Postgres errors into clear responses without leaking details. */
export function databaseError(
  error: { message?: string; code?: string } | null,
  fallback = "We could not read or save your data. Please try again.",
): HttpError {
  const message = error?.message ?? "";
  if (
    error?.code === "42P01" ||
    /relation .* does not exist|could not find the table|schema cache/i.test(message)
  ) {
    return new HttpError(
      503,
      "SCHEMA_NOT_READY",
      "The database is missing tables. Run the latest supabase/schema.sql in Supabase and try again.",
    );
  }
  if (/row-level security|permission denied/i.test(message)) {
    return new HttpError(403, "FORBIDDEN", "Your account is not allowed to do that.");
  }
  return new HttpError(500, "DATABASE_ERROR", fallback);
}

/** Extracts a JSON object from a model reply (tolerates code fences and extra text). */
export function parseJsonFromModel(content: string): unknown {
  const cleaned = content.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
  }
  throw new HttpError(502, "AI_INVALID_RESPONSE", "The AI service returned a reply we could not read. Please try again.");
}
