import path from "node:path";
import { existsSync } from "node:fs";
import { authenticate, type AuthContext } from "./auth";
import { getAllowedOrigin, getDeepSeekConfig, getServerHost, getServerPort, getSupabaseServerConfig } from "./config";
import { HttpError, errorResponse, jsonResponse, readJsonBody, withCors } from "./http";
import { enforceUserRateLimit } from "./rateLimit";
import { runChat } from "./services/chat";
import { runApplyChatChanges } from "./services/chatChanges";
import { runCheckinAnalysis } from "./services/checkins";
import { runMissionGeneration } from "./services/missions";
import { runWeeklyReport } from "./services/reports";

const ALLOWED_ORIGIN = getAllowedOrigin();
const DIST_DIR = path.resolve(import.meta.dir, "..", "dist");

function requireAiConfigured(): void {
  const config = getDeepSeekConfig();
  if (!config.configured) {
    throw new HttpError(
      503,
      "AI_NOT_CONFIGURED",
      "The AI engine is not configured yet. Add DEEPSEEK_API_KEY to .env.local on the server and restart it.",
    );
  }
}

/** Authenticated route that does not call DeepSeek (for example applying confirmed mission changes). */
async function authRoute(
  request: Request,
  handler: (auth: AuthContext, body: Record<string, unknown>) => Promise<unknown>,
): Promise<Response> {
  const auth = await authenticate(request);
  const body = await readJsonBody(request);
  const data = await handler(auth, body);
  return jsonResponse(data);
}

/** Wraps an authenticated AI handler with auth, rate limit and error handling. */
async function aiRoute(
  request: Request,
  handler: (auth: AuthContext, body: Record<string, unknown>) => Promise<unknown>,
): Promise<Response> {
  const auth = await authenticate(request);
  requireAiConfigured();
  enforceUserRateLimit(auth.userId);
  const body = await readJsonBody(request);
  const data = await handler(auth, body);
  return jsonResponse(data);
}

async function handleApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const route = url.pathname;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  try {
    if (route === "/api/health" && request.method === "GET") {
      const deepseek = getDeepSeekConfig();
      const supabase = getSupabaseServerConfig();
      return jsonResponse({
        ok: true,
        service: "orbitly-api",
        deepseek: { configured: deepseek.configured, model: deepseek.model },
        supabase: { configured: supabase.configured },
      });
    }

    if (request.method !== "POST") {
      throw new HttpError(404, "ROUTE_NOT_FOUND", "That API route does not exist.");
    }

    switch (route) {
      case "/api/chat":
        return await aiRoute(request, (auth, body) =>
          runChat({
            db: auth.db,
            userId: auth.userId,
            conversationId: typeof body.conversationId === "string" ? body.conversationId : null,
            message: typeof body.message === "string" ? body.message : "",
            personalityOverride: typeof body.personality === "string" ? body.personality : null,
          }),
        );

      case "/api/missions/generate":
        return await aiRoute(request, (auth, body) =>
          runMissionGeneration({
            db: auth.db,
            userId: auth.userId,
            date: typeof body.date === "string" ? body.date : null,
            count: typeof body.count === "number" ? body.count : null,
            personalityOverride: typeof body.personality === "string" ? body.personality : null,
            replace: body.replace === true,
          }),
        );

      case "/api/chat/mission-changes":
        return await authRoute(request, (auth, body) =>
          runApplyChatChanges({
            db: auth.db,
            userId: auth.userId,
            messageId: typeof body.messageId === "string" ? body.messageId : "",
          }),
        );

      case "/api/checkins/analyze":
        return await aiRoute(request, (auth, body) =>
          runCheckinAnalysis({
            db: auth.db,
            userId: auth.userId,
            checkinId: typeof body.checkinId === "string" ? body.checkinId : null,
            entryDate: typeof body.entryDate === "string" ? body.entryDate : null,
            personalityOverride: typeof body.personality === "string" ? body.personality : null,
          }),
        );

      case "/api/reports/weekly":
        return await aiRoute(request, (auth, body) =>
          runWeeklyReport({
            db: auth.db,
            userId: auth.userId,
            weekStart: typeof body.weekStart === "string" ? body.weekStart : null,
            personalityOverride: typeof body.personality === "string" ? body.personality : null,
          }),
        );

      default:
        throw new HttpError(404, "ROUTE_NOT_FOUND", "That API route does not exist.");
    }
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(error);
    // DeepSeekError and any other error with status/code fields.
    const maybe = error as { status?: number; code?: string; message?: string; headers?: Record<string, string> };
    if (maybe && typeof maybe.status === "number" && typeof maybe.code === "string") {
      return errorResponse(new HttpError(maybe.status, maybe.code, maybe.message ?? "AI request failed.", maybe.headers ?? {}));
    }
    console.error("[api] unexpected error:", error instanceof Error ? error.message : error);
    return errorResponse(new HttpError(500, "INTERNAL_ERROR", "Something went wrong on the server. Please try again."));
  }
}

/** Serves the built frontend from dist/ (run "bun run build" first). */
async function handleStatic(request: Request, pathname: string): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const indexFile = path.join(DIST_DIR, "index.html");
  if (!existsSync(indexFile)) return null;

  const safePath = path.resolve(DIST_DIR, `.${decodeURIComponent(pathname)}`);
  if (!safePath.startsWith(DIST_DIR)) return null;

  if (safePath !== DIST_DIR && existsSync(safePath)) {
    return new Response(Bun.file(safePath));
  }
  // Unknown paths without a file extension go to the single-page app.
  if (!path.extname(pathname)) return new Response(Bun.file(indexFile));
  return new Response("Not found", { status: 404 });
}

async function handleRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let response: Response;
  if (url.pathname.startsWith("/api/") || url.pathname === "/api") {
    response = await handleApi(request);
  } else {
    response = (await handleStatic(request, url.pathname)) ?? new Response(
      "ORBITLY API is running.\nUse the Vite dev server (bun run dev) for the app, or run `bun run build` and reload.",
      { status: 200, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  return withCors(response, request, ALLOWED_ORIGIN);
}

const port = getServerPort();
const host = getServerHost();

Bun.serve({
  port,
  hostname: host,
  idleTimeout: 120,
  fetch: handleRequest,
});

const deepseek = getDeepSeekConfig();
const supabase = getSupabaseServerConfig();
console.log(`[api] ORBITLY API on http://${host}:${port}`);
console.log(`[api] DeepSeek: ${deepseek.configured ? `configured (model: ${deepseek.model})` : "NOT configured — set DEEPSEEK_API_KEY in .env.local"}`);
console.log(`[api] Supabase: ${supabase.configured ? "configured" : "NOT configured — set SUPABASE_URL / SUPABASE_ANON_KEY (or the VITE_ versions)"}`);
