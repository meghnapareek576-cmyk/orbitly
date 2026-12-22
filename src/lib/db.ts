/* =========================================================
   Typed data access for the Supabase tables.
   Every query runs as the signed-in user, so Row Level
   Security limits reads and writes to that user's own rows.
   ========================================================= */

import { supabase } from "./supabase";
import type { ProfileRow } from "../data/onboarding";
import type {
  AchievementWithStatus,
  AchievementRow,
  CheckinInput,
  CheckinRow,
  ConversationContext,
  ConversationRow,
  GoalCategory,
  GoalKind,
  GoalPatch,
  GoalRow,
  GoalStatus,
  MessageRow,
  MissionEventRow,
  MissionPatch,
  MissionRow,
  NewGoal,
  NewMessage,
  NewMission,
  NewVisionEntry,
  UserAchievementRow,
  UserPreferencesPatch,
  UserPreferencesRow,
  UserStatsRow,
  VisionEntryPatch,
  VisionEntryRow,
  WeeklyReportInput,
  WeeklyReportRow,
  XpEventRow,
} from "./database.types";

export class DataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DataError";
  }
}

function client() {
  if (!supabase) {
    throw new DataError("Supabase is not connected. Add your keys to .env.local and restart.");
  }
  return supabase;
}

function fail(label: string, error: { message?: string } | null): never {
  throw new DataError(`${label}: ${error?.message ?? "unknown error"}`);
}

async function currentUserId(): Promise<string> {
  const { data, error } = await client().auth.getSession();
  if (error || !data.session?.user) throw new DataError("You need to sign in first.");
  return data.session.user.id;
}

/* =========================================================
   Profiles
   ========================================================= */

export async function getMyProfile(): Promise<ProfileRow | null> {
  const userId = await currentUserId();
  const { data, error } = await client().from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) fail("Could not load your profile", error);
  return (data as ProfileRow | null) ?? null;
}

export async function updateMyProfile(patch: {
  nickname?: string;
  answers?: Record<string, unknown>;
  onboarding_completed?: boolean;
}): Promise<ProfileRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("profiles")
    .update(patch)
    .eq("id", userId)
    .select("*")
    .single();
  if (error) fail("Could not save your profile", error);
  return data as ProfileRow;
}

/* =========================================================
   Preferences
   ========================================================= */

export async function getMyPreferences(): Promise<UserPreferencesRow | null> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("user_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("Could not load your preferences", error);
  return (data as UserPreferencesRow | null) ?? null;
}

export async function updateMyPreferences(patch: UserPreferencesPatch): Promise<UserPreferencesRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("user_preferences")
    .upsert({ user_id: userId, ...patch }, { onConflict: "user_id" })
    .select("*")
    .single();
  if (error) fail("Could not save your preferences", error);
  return data as UserPreferencesRow;
}

/* =========================================================
   Goals and visions
   ========================================================= */

export async function listGoals(filter?: {
  status?: GoalStatus;
  kind?: GoalKind;
  category?: GoalCategory;
}): Promise<GoalRow[]> {
  const userId = await currentUserId();
  let query = client().from("goals").select("*").eq("user_id", userId);
  if (filter?.status) query = query.eq("status", filter.status);
  if (filter?.kind) query = query.eq("kind", filter.kind);
  if (filter?.category) query = query.eq("category", filter.category);
  const { data, error } = await query.order("sort_order").order("created_at", { ascending: true });
  if (error) fail("Could not load goals", error);
  return (data as GoalRow[]) ?? [];
}

export async function createGoal(input: NewGoal): Promise<GoalRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("goals")
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();
  if (error) fail("Could not create the goal", error);
  return data as GoalRow;
}

export async function updateGoal(id: string, patch: GoalPatch): Promise<GoalRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("goals")
    .update(patch)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) fail("Could not update the goal", error);
  return data as GoalRow;
}

export async function deleteGoal(id: string): Promise<void> {
  const userId = await currentUserId();
  const { error } = await client().from("goals").delete().eq("id", id).eq("user_id", userId);
  if (error) fail("Could not delete the goal", error);
}

/* =========================================================
   Missions
   ========================================================= */

export async function listMissionsByDate(date: string): Promise<MissionRow[]> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("missions")
    .select("*")
    .eq("user_id", userId)
    .eq("mission_date", date)
    .order("sort_order")
    .order("created_at");
  if (error) fail("Could not load missions", error);
  return (data as MissionRow[]) ?? [];
}

/** Recent missions (newest date first), excluding cancelled ones. Used by the mission planner screens. */
export async function listMyMissions(limit = 100): Promise<MissionRow[]> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("missions")
    .select("*")
    .eq("user_id", userId)
    .neq("status", "cancelled")
    .order("mission_date", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) fail("Could not load missions", error);
  return (data as MissionRow[]) ?? [];
}

export async function listMissionsBetween(from: string, to: string): Promise<MissionRow[]> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("missions")
    .select("*")
    .eq("user_id", userId)
    .gte("mission_date", from)
    .lte("mission_date", to)
    .order("mission_date")
    .order("sort_order");
  if (error) fail("Could not load missions", error);
  return (data as MissionRow[]) ?? [];
}

export async function createMission(input: NewMission): Promise<MissionRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("missions")
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();
  if (error) fail("Could not create the mission", error);
  return data as MissionRow;
}

export async function updateMission(id: string, patch: MissionPatch): Promise<MissionRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("missions")
    .update(patch)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) fail("Could not update the mission", error);
  return data as MissionRow;
}

export async function deleteMission(id: string): Promise<void> {
  const userId = await currentUserId();
  const { error } = await client().from("missions").delete().eq("id", id).eq("user_id", userId);
  if (error) fail("Could not delete the mission", error);
}

/** Completes a mission, writes an event, adds XP and updates counters in one call. */
export async function completeMission(missionId: string, note?: string): Promise<string> {
  const { data, error } = await client().rpc("complete_mission", {
    p_mission_id: missionId,
    p_note: note ?? null,
  });
  if (error) fail("Could not complete the mission", error);
  return data as string;
}

export async function skipMission(missionId: string, reason?: string): Promise<string> {
  const { data, error } = await client().rpc("skip_mission", {
    p_mission_id: missionId,
    p_reason: reason ?? null,
  });
  if (error) fail("Could not skip the mission", error);
  return data as string;
}

export async function rescheduleMission(
  missionId: string,
  newDate: string,
  reason?: string,
): Promise<string> {
  const { data, error } = await client().rpc("reschedule_mission", {
    p_mission_id: missionId,
    p_new_date: newDate,
    p_reason: reason ?? null,
  });
  if (error) fail("Could not reschedule the mission", error);
  return data as string;
}

export async function listMissionEvents(options?: {
  missionId?: string;
  limit?: number;
}): Promise<MissionEventRow[]> {
  const userId = await currentUserId();
  let query = client().from("mission_events").select("*").eq("user_id", userId);
  if (options?.missionId) query = query.eq("mission_id", options.missionId);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(options?.limit ?? 50);
  if (error) fail("Could not load mission history", error);
  return (data as MissionEventRow[]) ?? [];
}

/* =========================================================
   Check-ins
   ========================================================= */

export async function getCheckinByDate(date: string): Promise<CheckinRow | null> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("checkins")
    .select("*")
    .eq("user_id", userId)
    .eq("entry_date", date)
    .maybeSingle();
  if (error) fail("Could not load the check-in", error);
  return (data as CheckinRow | null) ?? null;
}

export async function listCheckins(from: string, to: string): Promise<CheckinRow[]> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("checkins")
    .select("*")
    .eq("user_id", userId)
    .gte("entry_date", from)
    .lte("entry_date", to)
    .order("entry_date", { ascending: false });
  if (error) fail("Could not load check-ins", error);
  return (data as CheckinRow[]) ?? [];
}

/** Creates or replaces the single check-in for that day. */
export async function saveCheckin(input: CheckinInput): Promise<CheckinRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("checkins")
    .upsert({ ...input, user_id: userId }, { onConflict: "user_id,entry_date" })
    .select("*")
    .single();
  if (error) fail("Could not save the check-in", error);
  return data as CheckinRow;
}

export async function deleteCheckin(id: string): Promise<void> {
  const userId = await currentUserId();
  const { error } = await client().from("checkins").delete().eq("id", id).eq("user_id", userId);
  if (error) fail("Could not delete the check-in", error);
}

/* =========================================================
   Conversations and messages
   ========================================================= */

export async function listConversations(includeArchived = false): Promise<ConversationRow[]> {
  const userId = await currentUserId();
  let query = client().from("conversations").select("*").eq("user_id", userId);
  if (!includeArchived) query = query.eq("is_archived", false);
  const { data, error } = await query
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) fail("Could not load conversations", error);
  return (data as ConversationRow[]) ?? [];
}

export async function createConversation(input?: {
  title?: string;
  context?: ConversationContext;
}): Promise<ConversationRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("conversations")
    .insert({ title: input?.title, context: input?.context, user_id: userId })
    .select("*")
    .single();
  if (error) fail("Could not start the conversation", error);
  return data as ConversationRow;
}

export async function updateConversation(
  id: string,
  patch: { title?: string; is_archived?: boolean },
): Promise<ConversationRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("conversations")
    .update(patch)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) fail("Could not update the conversation", error);
  return data as ConversationRow;
}

export async function deleteConversation(id: string): Promise<void> {
  const userId = await currentUserId();
  const { error } = await client().from("conversations").delete().eq("id", id).eq("user_id", userId);
  if (error) fail("Could not delete the conversation", error);
}

export async function listMessages(conversationId: string): Promise<MessageRow[]> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("messages")
    .select("*")
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
  if (error) fail("Could not load messages", error);
  return (data as MessageRow[]) ?? [];
}

export async function addMessage(input: NewMessage): Promise<MessageRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("messages")
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();
  if (error) fail("Could not save the message", error);
  return data as MessageRow;
}

export async function deleteMessage(id: string): Promise<void> {
  const userId = await currentUserId();
  const { error } = await client().from("messages").delete().eq("id", id).eq("user_id", userId);
  if (error) fail("Could not delete the message", error);
}

/* =========================================================
   Progress: XP, levels, streaks, achievements
   ========================================================= */

export async function getMyStats(): Promise<UserStatsRow | null> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("user_stats")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("Could not load your progress", error);
  return (data as UserStatsRow | null) ?? null;
}

export async function listXpEvents(limit = 25): Promise<XpEventRow[]> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("xp_events")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("Could not load XP history", error);
  return (data as XpEventRow[]) ?? [];
}

export async function listAchievements(): Promise<AchievementWithStatus[]> {
  const userId = await currentUserId();
  const [catalogue, mine] = await Promise.all([
    client().from("achievements").select("*").order("xp_reward", { ascending: true }),
    client().from("user_achievements").select("*").eq("user_id", userId),
  ]);
  if (catalogue.error) fail("Could not load achievements", catalogue.error);
  if (mine.error) fail("Could not load your achievements", mine.error);
  const unlocked = new Map(
    ((mine.data as UserAchievementRow[]) ?? []).map((u) => [u.achievement_id, u.unlocked_at]),
  );
  return ((catalogue.data as AchievementRow[]) ?? []).map((a) => ({
    ...a,
    unlocked: unlocked.has(a.id),
    unlocked_at: unlocked.get(a.id) ?? null,
  }));
}

/** Unlocks an achievement once and adds its XP reward. Safe to call twice. */
export async function unlockAchievement(code: string): Promise<boolean> {
  const row = client();
  const userId = await currentUserId();
  const { data: achievement, error: findError } = await row
    .from("achievements")
    .select("id, xp_reward")
    .eq("code", code)
    .maybeSingle();
  if (findError) fail("Could not find the achievement", findError);
  if (!achievement) throw new DataError(`Unknown achievement: ${code}`);
  const { id: achievementId, xp_reward: xpReward } = achievement as { id: string; xp_reward: number };

  const { data: inserted, error: insertError } = await row
    .from("user_achievements")
    .upsert({ user_id: userId, achievement_id: achievementId }, { onConflict: "user_id,achievement_id", ignoreDuplicates: true })
    .select("id");
  if (insertError) fail("Could not unlock the achievement", insertError);

  const isNew = Array.isArray(inserted) && inserted.length > 0;
  if (isNew && xpReward > 0) {
    const { error: xpError } = await row.from("xp_events").insert({
      user_id: userId,
      amount: xpReward,
      reason: `achievement:${code}`,
      source_type: "achievement",
      source_id: achievementId,
    });
    if (xpError) fail("Could not add the achievement XP", xpError);
  }
  return isNew;
}

/* =========================================================
   Weekly reports
   ========================================================= */

export async function listWeeklyReports(limit = 12): Promise<WeeklyReportRow[]> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("weekly_reports")
    .select("*")
    .eq("user_id", userId)
    .order("week_start", { ascending: false })
    .limit(limit);
  if (error) fail("Could not load weekly reports", error);
  return (data as WeeklyReportRow[]) ?? [];
}

export async function getWeeklyReport(weekStart: string): Promise<WeeklyReportRow | null> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("weekly_reports")
    .select("*")
    .eq("user_id", userId)
    .eq("week_start", weekStart)
    .maybeSingle();
  if (error) fail("Could not load the weekly report", error);
  return (data as WeeklyReportRow | null) ?? null;
}

export async function saveWeeklyReport(input: WeeklyReportInput): Promise<WeeklyReportRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("weekly_reports")
    .upsert({ ...input, user_id: userId }, { onConflict: "user_id,week_start" })
    .select("*")
    .single();
  if (error) fail("Could not save the weekly report", error);
  return data as WeeklyReportRow;
}

export async function deleteWeeklyReport(id: string): Promise<void> {
  const userId = await currentUserId();
  const { error } = await client().from("weekly_reports").delete().eq("id", id).eq("user_id", userId);
  if (error) fail("Could not delete the weekly report", error);
}

/* =========================================================
   Vision board
   ========================================================= */

export const VISION_BUCKET = "vision-board";

export async function listVisionEntries(): Promise<VisionEntryRow[]> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("vision_board_entries")
    .select("*")
    .eq("user_id", userId)
    .order("is_pinned", { ascending: false })
    .order("sort_order")
    .order("created_at", { ascending: false });
  if (error) fail("Could not load the vision board", error);
  return (data as VisionEntryRow[]) ?? [];
}

export async function createVisionEntry(input: NewVisionEntry): Promise<VisionEntryRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("vision_board_entries")
    .insert({ ...input, user_id: userId })
    .select("*")
    .single();
  if (error) fail("Could not add the vision entry", error);
  return data as VisionEntryRow;
}

export async function updateVisionEntry(id: string, patch: VisionEntryPatch): Promise<VisionEntryRow> {
  const userId = await currentUserId();
  const { data, error } = await client()
    .from("vision_board_entries")
    .update(patch)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) fail("Could not update the vision entry", error);
  return data as VisionEntryRow;
}

export async function deleteVisionEntry(id: string): Promise<void> {
  const userId = await currentUserId();
  const { data: entry, error: findError } = await client()
    .from("vision_board_entries")
    .select("image_path")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (findError) fail("Could not find the vision entry", findError);

  // Remove the stored image too, when there is one.
  const imagePath = (entry as { image_path: string | null } | null)?.image_path;
  if (imagePath) {
    await client().storage.from(VISION_BUCKET).remove([imagePath]);
  }

  const { error } = await client()
    .from("vision_board_entries")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  if (error) fail("Could not delete the vision entry", error);
}

/** Uploads an image to the user's folder and returns its storage path. */
export async function uploadVisionImage(file: File): Promise<string> {
  const userId = await currentUserId();
  const ext = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() : "jpg";
  const path = `${userId}/${crypto.randomUUID()}.${ext || "jpg"}`;
  const { error } = await client()
    .storage.from(VISION_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) fail("Could not upload the image", error);
  return path;
}

/** Temporary signed URL for a private vision board image (1 hour). */
export async function getVisionImageUrl(path: string, expiresInSeconds = 3600): Promise<string> {
  const { data, error } = await client()
    .storage.from(VISION_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error) fail("Could not open the image", error);
  return data.signedUrl;
}
