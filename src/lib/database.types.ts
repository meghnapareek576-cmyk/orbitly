/* =========================================================
   Database row types — keep in sync with supabase/migrations
   ========================================================= */

export type GoalKind = "goal" | "vision_2027" | "vision_long_term";
export type GoalCategory =
  | "academics"
  | "career"
  | "financial"
  | "fitness"
  | "personal"
  | "relationships"
  | "creativity"
  | "travel"
  | "custom";
export type GoalStatus = "active" | "paused" | "completed" | "archived";

export type MissionStatus =
  | "planned"
  | "in_progress"
  | "completed"
  | "skipped"
  | "rescheduled"
  | "cancelled";
export type MissionSource = "ai" | "user";
export type MissionPriority = "low" | "medium" | "high";
export type MissionEventType =
  | "started"
  | "completed"
  | "skipped"
  | "rescheduled"
  | "reopened"
  | "cancelled";

export type ConversationContext =
  | "general"
  | "checkin"
  | "missions"
  | "vision"
  | "progress"
  | "onboarding";
export type MessageRole = "user" | "assistant" | "system";

export type XpSourceType =
  | "mission"
  | "checkin"
  | "streak_bonus"
  | "achievement"
  | "report"
  | "adjustment"
  | "manual";
export type ReportSource = "system" | "ai" | "user";
export type VisionCategory =
  | "travel"
  | "career"
  | "home"
  | "health"
  | "relationships"
  | "creativity"
  | "finance"
  | "personal"
  | "other";

type Timestamps = {
  created_at: string;
  updated_at: string;
};

/* ---------- 1. Preferences ---------- */

export interface UserPreferencesRow {
  user_id: string;
  timezone: string;
  week_starts_on: number;
  reminder_checkin: boolean;
  reminder_checkin_time: string;
  reminder_weekly: boolean;
  reminder_weekly_day: number;
  gentle_nudges: boolean;
  created_at: string;
  updated_at: string;
}

export type UserPreferencesPatch = Partial<
  Pick<
    UserPreferencesRow,
    | "timezone"
    | "week_starts_on"
    | "reminder_checkin"
    | "reminder_checkin_time"
    | "reminder_weekly"
    | "reminder_weekly_day"
    | "gentle_nudges"
  >
>;

/* ---------- 2. Goals ---------- */

export interface GoalRow extends Timestamps {
  id: string;
  user_id: string;
  kind: GoalKind;
  title: string;
  description: string;
  category: GoalCategory;
  status: GoalStatus;
  target_date: string | null;
  sort_order: number;
  source: "user" | "onboarding" | "companion";
  source_key: string | null;
  completed_at: string | null;
}

export type NewGoal = {
  title: string;
  description?: string;
  category?: GoalCategory;
  kind?: GoalKind;
  status?: GoalStatus;
  target_date?: string | null;
  sort_order?: number;
};

export type GoalPatch = Partial<Omit<GoalRow, "id" | "user_id" | "created_at" | "updated_at" | "source" | "source_key">>;

/* ---------- 3. Missions ---------- */

export interface MissionRow extends Timestamps {
  id: string;
  user_id: string;
  goal_id: string | null;
  title: string;
  description: string;
  category: GoalCategory;
  priority: MissionPriority;
  completion_criteria: string;
  mission_date: string;
  estimated_minutes: number | null;
  difficulty: number | null;
  status: MissionStatus;
  source: MissionSource;
  ai_meta: Record<string, unknown>;
  dedupe_key: string | null;
  completed_at: string | null;
  sort_order: number;
}

export type NewMission = {
  title: string;
  mission_date: string;
  description?: string;
  goal_id?: string | null;
  category?: GoalCategory;
  priority?: MissionPriority;
  completion_criteria?: string;
  estimated_minutes?: number | null;
  difficulty?: number | null;
  source?: MissionSource;
  ai_meta?: Record<string, unknown>;
  dedupe_key?: string | null;
  sort_order?: number;
  status?: MissionStatus;
};

export type MissionPatch = Partial<
  Omit<MissionRow, "id" | "user_id" | "created_at" | "updated_at">
>;

/* ---------- 4. Mission events ---------- */

export interface MissionEventRow {
  id: string;
  user_id: string;
  mission_id: string;
  event_type: MissionEventType;
  from_date: string | null;
  to_date: string | null;
  reason: string | null;
  note: string | null;
  xp_awarded: number;
  created_at: string;
}

/* ---------- 5. Check-ins ---------- */

export type CheckinMissType = "procrastination" | "genuine_difficulty" | "mixed" | "nothing_missed" | "unclear";
export type MissionAdjustmentAction = "reschedule" | "reduce" | "replace" | "cancel";

export type CheckinMissionAdjustment = {
  mission_id: string | null;
  title: string;
  action: MissionAdjustmentAction;
  suggested_date: string | null;
  suggested_minutes: number | null;
  reason: string;
};

export type CheckinFeedback = {
  headline: string;
  assessment: string;
  performance_score: number | null;
  achievements: string[];
  patterns: string[];
  miss_analysis: { type: CheckinMissType; explanation: string };
  energy_read: string;
  next_steps: string[];
  mission_adjustments: CheckinMissionAdjustment[];
};

export interface CheckinRow extends Timestamps {
  id: string;
  user_id: string;
  entry_date: string;
  mood: number | null;
  energy: number | null;
  win: string;
  missed: string;
  miss_reason: string;
  blocker: string;
  tomorrow_focus: string;
  note: string;
  ai_insight: string | null;
  ai_insight_at: string | null;
  ai_feedback: CheckinFeedback | null;
  ai_feedback_at: string | null;
}

export type CheckinInput = {
  entry_date: string;
  mood?: number | null;
  energy?: number | null;
  win?: string;
  missed?: string;
  miss_reason?: string;
  blocker?: string;
  tomorrow_focus?: string;
  note?: string;
};

/* ---------- 6. Conversations & messages ---------- */

export interface ConversationRow extends Timestamps {
  id: string;
  user_id: string;
  title: string;
  context: ConversationContext;
  is_archived: boolean;
  last_message_at: string | null;
}

export interface MessageRow {
  id: string;
  user_id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  model: string | null;
  token_count: number | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type NewMessage = {
  conversation_id: string;
  role: MessageRole;
  content: string;
  model?: string | null;
  token_count?: number | null;
  metadata?: Record<string, unknown>;
};

/* ---------- 7. Progress ---------- */

export interface UserStatsRow extends Timestamps {
  user_id: string;
  xp: number;
  level: number;
  current_streak: number;
  longest_streak: number;
  missions_completed: number;
  missions_skipped: number;
  checkins_total: number;
  last_active_date: string | null;
  last_checkin_date: string | null;
}

export interface XpEventRow {
  id: string;
  user_id: string;
  amount: number;
  reason: string;
  source_type: XpSourceType;
  source_id: string | null;
  created_at: string;
}

export interface AchievementRow {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  xp_reward: number;
  created_at: string;
}

export interface UserAchievementRow {
  id: string;
  user_id: string;
  achievement_id: string;
  unlocked_at: string;
}

export type AchievementWithStatus = AchievementRow & {
  unlocked: boolean;
  unlocked_at: string | null;
};

/* ---------- 8. Weekly reports ---------- */

export interface WeeklyReportRow extends Timestamps {
  id: string;
  user_id: string;
  week_start: string;
  week_end: string;
  missions_planned: number;
  missions_completed: number;
  missions_skipped: number;
  missions_missed: number;
  missions_rescheduled: number;
  checkins_count: number;
  completion_rate: number | null;
  xp_earned: number;
  avg_mood: number | null;
  avg_energy: number | null;
  summary: string;
  consistency: string;
  highlights: unknown[];
  missed_goals: unknown[];
  patterns: unknown[];
  challenges: unknown[];
  suggestions: unknown[];
  areas_to_improve: unknown[];
  generated_by: ReportSource;
  model: string | null;
}

export type WeeklyReportInput = {
  week_start: string;
  week_end: string;
  missions_planned?: number;
  missions_completed?: number;
  missions_skipped?: number;
  missions_missed?: number;
  missions_rescheduled?: number;
  checkins_count?: number;
  completion_rate?: number | null;
  xp_earned?: number;
  avg_mood?: number | null;
  avg_energy?: number | null;
  summary?: string;
  consistency?: string;
  highlights?: unknown[];
  missed_goals?: unknown[];
  patterns?: unknown[];
  challenges?: unknown[];
  suggestions?: unknown[];
  areas_to_improve?: unknown[];
  generated_by?: ReportSource;
  model?: string | null;
};

/* ---------- 9. Vision board ---------- */

export interface VisionEntryRow extends Timestamps {
  id: string;
  user_id: string;
  title: string;
  caption: string;
  image_path: string | null;
  image_url: string | null;
  image_alt: string;
  category: VisionCategory;
  is_pinned: boolean;
  sort_order: number;
}

export type NewVisionEntry = {
  title?: string;
  caption?: string;
  image_path?: string | null;
  image_url?: string | null;
  image_alt?: string;
  category?: VisionCategory;
  is_pinned?: boolean;
  sort_order?: number;
};

export type VisionEntryPatch = Partial<NewVisionEntry>;
