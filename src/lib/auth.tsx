import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "./supabase";
import {
  sanitizeAnswers,
  type OnboardingAnswers,
  type ProfileRow,
} from "../data/onboarding";

export const NOT_CONFIGURED_MESSAGE =
  "Supabase is not connected yet. Add your project keys to .env.local and restart the app.";

type AuthContextValue = {
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  profileLoading: boolean;
  profileError: string | null;
  signUp: (email: string, password: string) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  reloadProfile: () => Promise<void>;
  saveOnboarding: (answers: OnboardingAnswers, options: { complete: boolean }) => Promise<{ error: string | null }>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Turn Supabase auth errors into clear, friendly sentences. */
function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password do not match. Please try again.";
  if (m.includes("email not confirmed")) return "Please confirm your email first. We sent you a link.";
  if (m.includes("user already registered") || m.includes("already been registered"))
    return "An account with this email already exists. Sign in instead.";
  if (m.includes("password should be") || m.includes("password is too short"))
    return "That password is too weak for Supabase. Use at least 8 characters.";
  if (m.includes("unable to validate email") || m.includes("invalid email"))
    return "That email address does not look valid.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Too many attempts. Please wait a moment and try again.";
  if (m.includes("failed to fetch") || m.includes("network"))
    return "We could not reach the server. Check your connection and try again.";
  return message || "Something went wrong. Please try again.";
}

function mapProfileError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error);
  const m = raw.toLowerCase();
  if (m.includes("row-level security") || m.includes("permission denied"))
    return "Your account is not allowed to change this profile. Check the database security rules.";
  if (m.includes("does not exist") || m.includes("schema cache") || m.includes("could not find the table"))
    return "The profiles table is missing. Run supabase/schema.sql in your Supabase project.";
  if (m.includes("failed to fetch") || m.includes("network"))
    return "We could not reach the server. Check your connection and try again.";
  if (m.includes("0 rows") || m.includes("pgrst116") || m.includes("coerce the result"))
    return "We could not find your profile. Refresh the page and try again.";
  return "We could not load your profile. Please try again.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const profileRequest = useRef(0);

  const loadProfile = useCallback(async (nextUser: User) => {
    if (!supabase) return;
    const requestId = ++profileRequest.current;
    setProfileLoading(true);
    setProfileError(null);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", nextUser.id)
        .maybeSingle();
      if (error) throw error;

      let row = data as ProfileRow | null;

      // The database trigger normally creates the row at sign-up.
      // If it is missing, create it here (allowed by RLS: id = auth.uid()).
      if (!row) {
        const { data: created, error: insertError } = await supabase
          .from("profiles")
          .upsert({ id: nextUser.id, email: nextUser.email ?? "" }, { onConflict: "id" })
          .select("*")
          .single();
        if (insertError) throw insertError;
        row = created as ProfileRow;
      }

      if (profileRequest.current !== requestId) return;
      setProfile(row);
    } catch (error) {
      if (profileRequest.current !== requestId) return;
      setProfile(null);
      setProfileError(mapProfileError(error));
    } finally {
      if (profileRequest.current === requestId) setProfileLoading(false);
    }
  }, []);

  const reloadProfile = useCallback(async () => {
    if (user) await loadProfile(user);
  }, [user, loadProfile]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const nextSession = data.session ?? null;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
      if (nextSession?.user) void loadProfile(nextSession.user);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(false);
      if (nextSession?.user) {
        // Defer the query so it never runs inside the auth callback lock.
        const nextUser = nextSession.user;
        window.setTimeout(() => {
          if (active) void loadProfile(nextUser);
        }, 0);
      } else {
        profileRequest.current++;
        setProfile(null);
        setProfileError(null);
        setProfileLoading(false);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: NOT_CONFIGURED_MESSAGE, needsEmailConfirmation: false };
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) return { error: mapAuthError(error.message), needsEmailConfirmation: false };
    return { error: null, needsEmailConfirmation: !data.session };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: NOT_CONFIGURED_MESSAGE };
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) return { error: mapAuthError(error.message) };
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    profileRequest.current++;
    setProfile(null);
    setProfileError(null);
  }, []);

  const saveOnboarding = useCallback(
    async (answers: OnboardingAnswers, options: { complete: boolean }) => {
      if (!supabase || !user) return { error: NOT_CONFIGURED_MESSAGE };
      const clean = sanitizeAnswers(answers);
      const { data, error } = await supabase
        .from("profiles")
        .update({
          nickname: clean.nickname,
          answers: clean,
          onboarding_completed: options.complete,
          onboarding_completed_at: options.complete ? new Date().toISOString() : null,
        })
        .eq("id", user.id)
        .select("*")
        .single();
      if (error) return { error: mapProfileError(error) };
      setProfile(data as ProfileRow);
      return { error: null };
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      session,
      user,
      profile,
      profileLoading,
      profileError,
      signUp,
      signIn,
      signOut,
      reloadProfile,
      saveOnboarding,
    }),
    [loading, session, user, profile, profileLoading, profileError, signUp, signIn, signOut, reloadProfile, saveOnboarding],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export { isSupabaseConfigured };
