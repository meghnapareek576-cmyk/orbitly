import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServerConfig } from "./config";
import { HttpError } from "./http";

export type AuthContext = {
  userId: string;
  email: string;
  /** Supabase client that acts as this user, so Row Level Security still applies. */
  db: SupabaseClient;
};

/**
 * Verifies the Supabase access token sent as "Authorization: Bearer <token>".
 * The browser never sends a user id; it always comes from the verified token.
 */
export async function authenticate(request: Request): Promise<AuthContext> {
  const config = getSupabaseServerConfig();
  if (!config.configured) {
    throw new HttpError(
      503,
      "SUPABASE_NOT_CONFIGURED",
      "The server is missing Supabase keys. Add SUPABASE_URL and SUPABASE_ANON_KEY (or the VITE_ versions) to .env.local and restart the server.",
    );
  }

  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    throw new HttpError(401, "NOT_AUTHENTICATED", "Please sign in to use the AI service.");
  }

  let response: Response;
  try {
    response = await fetch(`${config.url}/auth/v1/user`, {
      headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new HttpError(502, "AUTH_UNAVAILABLE", "The server could not reach Supabase to check your session. Please try again.");
  }

  if (response.status === 401 || response.status === 403) {
    throw new HttpError(401, "NOT_AUTHENTICATED", "Your session has expired. Please sign in again.");
  }
  if (!response.ok) {
    throw new HttpError(502, "AUTH_UNAVAILABLE", "The server could not verify your session right now. Please try again.");
  }

  const user = (await response.json()) as { id?: string; email?: string };
  if (!user.id) {
    throw new HttpError(401, "NOT_AUTHENTICATED", "Your session has expired. Please sign in again.");
  }

  const db = createClient(config.url, config.anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  return { userId: user.id, email: user.email ?? "", db };
}
