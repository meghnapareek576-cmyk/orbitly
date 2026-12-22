-- ============================================================
-- Accountability Companion — full database schema
-- Run this once in Supabase Dashboard -> SQL Editor.
-- It runs every file in supabase/migrations in order.
-- Safe to run more than once. Never deletes user data.
-- ============================================================

-- ============================================================
-- 0001 — Profiles (Stage 2, shipped)
-- One row per authenticated user. Holds onboarding answers.
-- Safe to run more than once. Never drops tables or user data.
-- ============================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  nickname text,
  onboarding_completed boolean not null default false,
  onboarding_completed_at timestamptz,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per authenticated user. Holds onboarding answers for Accountability Companion.';

-- ---------- Keep updated_at fresh ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------- Create a profile row automatically on sign-up ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Backfill profiles for users created before this script ----------
insert into public.profiles (id, email)
select id, coalesce(email, '')
from auth.users
on conflict (id) do nothing;

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No delete policy: profiles are removed only when the auth user is deleted (cascade).

-- ---------- Table privileges ----------
revoke all on public.profiles from anon;
revoke all on public.profiles from public;
grant select, insert, update on public.profiles to authenticated;


-- ============================================================
-- 0002 — Foundation (Stage 3)
-- Preferences, goals, missions, mission events, check-ins,
-- conversations, messages, XP / levels / streaks / achievements,
-- weekly reports and vision board.
--
-- Requires: 20261217000001_profiles.sql
-- Requires PostgreSQL 15+ (for "on delete set null (column)").
-- Safe to run more than once. Never drops tables or user data.
-- ============================================================

-- ============================================================
-- 1. User preferences (one row per user)
-- ============================================================
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'UTC',
  week_starts_on smallint not null default 1 check (week_starts_on between 1 and 7),
  reminder_checkin boolean not null default true,
  reminder_checkin_time time not null default '20:00',
  reminder_weekly boolean not null default true,
  reminder_weekly_day smallint not null default 7 check (reminder_weekly_day between 1 and 7),
  gentle_nudges boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_preferences is
  'App settings per user: timezone, week start and reminder toggles.';

-- ============================================================
-- 2. Personal goals and ambitions
-- ============================================================
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'goal' check (kind in ('goal', 'vision_2027', 'vision_long_term')),
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '',
  category text not null default 'custom' check (category in (
    'academics', 'career', 'financial', 'fitness', 'personal',
    'relationships', 'creativity', 'travel', 'custom'
  )),
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  target_date date,
  sort_order integer not null default 0,
  source text not null default 'user' check (source in ('user', 'onboarding', 'companion')),
  source_key text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goals_id_user_key unique (id, user_id)
);

-- One goal per onboarding answer: re-running the sync never creates duplicates.
create unique index if not exists goals_user_source_key_uidx
  on public.goals (user_id, source_key)
  where source_key is not null;

create index if not exists goals_user_status_idx on public.goals (user_id, status);
create index if not exists goals_user_created_idx on public.goals (user_id, created_at desc);

-- ============================================================
-- 3. Daily AI-generated missions
-- ============================================================
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  mission_date date not null,
  estimated_minutes integer check (estimated_minutes between 1 and 1440),
  difficulty smallint check (difficulty between 1 and 5),
  status text not null default 'planned' check (status in (
    'planned', 'in_progress', 'completed', 'skipped', 'rescheduled', 'cancelled'
  )),
  source text not null default 'ai' check (source in ('ai', 'user')),
  ai_meta jsonb not null default '{}'::jsonb,
  dedupe_key text,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint missions_id_user_key unique (id, user_id),
  -- A mission can only point at a goal owned by the same user.
  constraint missions_goal_fkey foreign key (goal_id, user_id)
    references public.goals (id, user_id) on delete set null (goal_id)
);

-- Idempotent AI generation: the same dedupe_key can only exist once per user.
-- (Full unique index: NULL dedupe_key values stay distinct, so manual missions never collide.)
create unique index if not exists missions_user_dedupe_key_uidx
  on public.missions (user_id, dedupe_key);

create index if not exists missions_user_date_idx on public.missions (user_id, mission_date);
create index if not exists missions_user_status_idx on public.missions (user_id, status);
create index if not exists missions_goal_idx on public.missions (goal_id);

-- ============================================================
-- 4. Mission completion, skipping and rescheduling records
-- Append-only history. No updated_at on purpose.
-- ============================================================
create table if not exists public.mission_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mission_id uuid not null,
  event_type text not null check (event_type in (
    'started', 'completed', 'skipped', 'rescheduled', 'reopened', 'cancelled'
  )),
  from_date date,
  to_date date,
  reason text,
  note text,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  created_at timestamptz not null default now(),
  constraint mission_events_mission_fkey foreign key (mission_id, user_id)
    references public.missions (id, user_id) on delete cascade
);

create index if not exists mission_events_user_created_idx
  on public.mission_events (user_id, created_at desc);
create index if not exists mission_events_mission_idx
  on public.mission_events (mission_id, created_at desc);

-- ============================================================
-- 5. Daily check-ins and mood / energy records
-- ============================================================
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  mood smallint check (mood between 1 and 10),
  energy smallint check (energy between 1 and 10),
  win text not null default '',
  blocker text not null default '',
  tomorrow_focus text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One check-in per user per day.
  constraint checkins_user_date_key unique (user_id, entry_date)
);

-- ============================================================
-- 6. AI conversation history
-- ============================================================
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'New conversation',
  context text not null default 'general' check (context in (
    'general', 'checkin', 'missions', 'vision', 'progress', 'onboarding'
  )),
  is_archived boolean not null default false,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_id_user_key unique (id, user_id)
);

create index if not exists conversations_user_recent_idx
  on public.conversations (user_id, last_message_at desc nulls last, created_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  model text,
  token_count integer check (token_count >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  -- Messages can only live in a conversation owned by the same user.
  constraint messages_conversation_fkey foreign key (conversation_id, user_id)
    references public.conversations (id, user_id) on delete cascade
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);
create index if not exists messages_user_created_idx
  on public.messages (user_id, created_at desc);

-- ============================================================
-- 7. XP, levels, streaks and achievements
-- ============================================================
create table if not exists public.user_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  missions_completed integer not null default 0 check (missions_completed >= 0),
  missions_skipped integer not null default 0 check (missions_skipped >= 0),
  checkins_total integer not null default 0 check (checkins_total >= 0),
  last_active_date date,
  last_checkin_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_stats is
  'Running totals per user: XP, level, streaks and mission counters.';

-- Ledger of every XP change. user_stats.xp is kept in sync by a trigger.
create table if not exists public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null,
  reason text not null,
  source_type text not null default 'manual' check (source_type in (
    'mission', 'checkin', 'streak_bonus', 'achievement', 'report', 'adjustment', 'manual'
  )),
  source_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists xp_events_user_created_idx
  on public.xp_events (user_id, created_at desc);

-- Global catalogue of achievements (read-only for users).
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text not null default '',
  icon text not null default 'award',
  xp_reward integer not null default 0 check (xp_reward >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  constraint user_achievements_unique unique (user_id, achievement_id)
);

create index if not exists user_achievements_user_idx
  on public.user_achievements (user_id, unlocked_at desc);

-- Starter catalogue. Codes are stable keys the app can unlock against.
insert into public.achievements (code, title, description, icon, xp_reward) values
  ('first_step', 'First Step', 'Completed your very first mission.', 'footprints', 20),
  ('week_one', 'Seven Days In', 'Checked in seven days in a row.', 'flame', 50),
  ('month_one', 'A Month of Promises', 'Kept your streak for thirty days.', 'calendar-check', 150),
  ('ten_missions', 'Ten Kept Promises', 'Completed ten missions.', 'target', 75),
  ('fifty_missions', 'Half Century', 'Completed fifty missions.', 'trophy', 250),
  ('vision_set', 'Eyes on the Horizon', 'Wrote your vision for 2027 and beyond.', 'compass', 30),
  ('honest_day', 'Honest Check-in', 'Completed ten daily check-ins.', 'notebook-pen', 60),
  ('comeback', 'The Comeback', 'Returned after a skipped mission and finished it.', 'rotate-ccw', 40)
on conflict (code) do nothing;

-- ============================================================
-- 8. Weekly performance reports
-- ============================================================
create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,
  week_end date not null,
  missions_planned integer not null default 0 check (missions_planned >= 0),
  missions_completed integer not null default 0 check (missions_completed >= 0),
  missions_skipped integer not null default 0 check (missions_skipped >= 0),
  checkins_count integer not null default 0 check (checkins_count >= 0),
  completion_rate numeric(5, 2) check (completion_rate between 0 and 100),
  xp_earned integer not null default 0,
  avg_mood numeric(3, 1) check (avg_mood between 1 and 10),
  avg_energy numeric(3, 1) check (avg_energy between 1 and 10),
  summary text not null default '',
  highlights jsonb not null default '[]'::jsonb,
  challenges jsonb not null default '[]'::jsonb,
  suggestions jsonb not null default '[]'::jsonb,
  generated_by text not null default 'system' check (generated_by in ('system', 'ai', 'user')),
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One report per user per week (Monday-based week_start).
  constraint weekly_reports_user_week_key unique (user_id, week_start),
  constraint weekly_reports_week_check check (week_end >= week_start)
);

create index if not exists weekly_reports_user_week_idx
  on public.weekly_reports (user_id, week_start desc);

-- ============================================================
-- 9. Vision board entries and image references
-- Images live in the private Storage bucket "vision-board"
-- (see 20261217000003_vision_board_storage.sql). image_path is
-- "<user_id>/<file>"; image_url is kept for external images.
-- ============================================================
create table if not exists public.vision_board_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '',
  caption text not null default '',
  image_path text,
  image_url text,
  image_alt text not null default '',
  category text not null default 'other' check (category in (
    'travel', 'career', 'home', 'health', 'relationships',
    'creativity', 'finance', 'personal', 'other'
  )),
  is_pinned boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vision_entries_not_empty check (
    image_path is not null or image_url is not null
    or char_length(title) > 0 or char_length(caption) > 0
  )
);

create index if not exists vision_board_user_order_idx
  on public.vision_board_entries (user_id, is_pinned desc, sort_order, created_at desc);

-- ============================================================
-- Triggers: updated_at
-- ============================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'user_preferences', 'goals', 'missions', 'checkins', 'conversations',
    'weekly_reports', 'vision_board_entries', 'user_stats'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_at', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t
    );
  end loop;
end
$$;

-- ============================================================
-- Triggers: new user bootstrap (profile + preferences + stats)
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.user_stats (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Triggers: keep conversation.last_message_at fresh
-- ============================================================
create or replace function public.touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set last_message_at = new.created_at
  where id = new.conversation_id and user_id = new.user_id;
  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation_on_message();

-- ============================================================
-- XP and levels
-- Level thresholds: 0, 100, 400, 900, 1600, 2500 XP ...
-- ============================================================
create or replace function public.level_for_xp(p_xp integer)
returns integer
language sql
immutable
as $$
  select greatest(1, floor(sqrt(greatest(p_xp, 0)::numeric / 100)) + 1)::integer;
$$;

create or replace function public.apply_xp_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_stats (user_id, xp, level)
  values (new.user_id, greatest(new.amount, 0), public.level_for_xp(greatest(new.amount, 0)))
  on conflict (user_id) do update
    set xp = greatest(public.user_stats.xp + new.amount, 0),
        level = public.level_for_xp(greatest(public.user_stats.xp + new.amount, 0));

  return new;
end;
$$;

drop trigger if exists xp_events_apply on public.xp_events;
create trigger xp_events_apply
  after insert on public.xp_events
  for each row execute function public.apply_xp_event();

-- ============================================================
-- Onboarding answers -> structured goals and visions
-- Idempotent: existing rows (source_key) are never overwritten.
-- ============================================================
create or replace function public.sync_onboarding_to_goals(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  ans jsonb;
  g_label text;
  g_title text;
  g_desc text;
  idx integer;
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if not found or not v_profile.onboarding_completed then
    return;
  end if;

  ans := coalesce(v_profile.answers, '{}'::jsonb);

  -- Built-in goals chosen during onboarding.
  for g_label in
    select value #>> '{}'
    from jsonb_array_elements(coalesce(ans -> 'goals', '[]'::jsonb))
    where jsonb_typeof(value) = 'string'
  loop
    if g_label is null or g_label = '' then
      continue;
    end if;

    g_title := case g_label
      when 'academics' then 'Academics'
      when 'career' then 'Career'
      when 'financial' then 'Financial independence'
      when 'fitness' then 'Fitness'
      when 'personal' then 'Personal development'
      when 'relationships' then 'Relationships'
      when 'creativity' then 'Creativity'
      when 'travel' then 'Travel'
      else initcap(replace(g_label, '_', ' '))
    end;

    g_desc := coalesce(ans -> 'goalDescriptions' ->> g_label, '');

    insert into public.goals (user_id, kind, title, description, category, source, source_key)
    values (
      p_user_id,
      'goal',
      left(g_title, 160),
      left(g_desc, 600),
      case when g_label in (
        'academics', 'career', 'financial', 'fitness', 'personal',
        'relationships', 'creativity', 'travel'
      ) then g_label else 'custom' end,
      'onboarding',
      'onboarding:goal:' || g_label
    )
    on conflict (user_id, source_key) where source_key is not null do nothing;
  end loop;

  -- Custom goals added during onboarding.
  for idx in 0 .. coalesce(jsonb_array_length(ans -> 'customGoals'), 0) - 1 loop
    g_title := coalesce(trim(ans -> 'customGoals' -> idx ->> 'title'), '');
    if g_title <> '' then
      insert into public.goals (user_id, kind, title, description, category, source, source_key)
      values (
        p_user_id,
        'goal',
        left(g_title, 160),
        left(coalesce(ans -> 'customGoals' -> idx ->> 'description', ''), 600),
        'custom',
        'onboarding',
        'onboarding:custom:' || (idx + 1)
      )
      on conflict (user_id, source_key) where source_key is not null do nothing;
    end if;
  end loop;

  -- 2027 vision.
  if char_length(coalesce(trim(ans ->> 'vision2027'), '')) > 0 then
    insert into public.goals (user_id, kind, title, description, category, source, source_key)
    values (
      p_user_id,
      'vision_2027',
      'My 2027 vision',
      left(trim(ans ->> 'vision2027'), 1200),
      'custom',
      'onboarding',
      'onboarding:vision:2027'
    )
    on conflict (user_id, source_key) where source_key is not null do nothing;
  end if;

  -- Long-term vision.
  if char_length(coalesce(trim(ans ->> 'longTermVision'), '') ) > 0 then
    insert into public.goals (user_id, kind, title, description, category, source, source_key)
    values (
      p_user_id,
      'vision_long_term',
      'My long-term vision',
      left(trim(ans ->> 'longTermVision'), 1200),
      'custom',
      'onboarding',
      'onboarding:vision:long_term'
    )
    on conflict (user_id, source_key) where source_key is not null do nothing;
  end if;
end;
$$;

create or replace function public.trigger_sync_onboarding_to_goals()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.onboarding_completed then
    perform public.sync_onboarding_to_goals(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_sync_onboarding on public.profiles;
create trigger profiles_sync_onboarding
  after insert or update of answers, onboarding_completed on public.profiles
  for each row execute function public.trigger_sync_onboarding_to_goals();

-- ============================================================
-- Mission actions (single transaction: status + event + XP)
-- These run as the signed-in user, so RLS still applies.
-- ============================================================
create or replace function public.complete_mission(p_mission_id uuid, p_note text default null)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_event uuid;
  v_xp constant integer := 10;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  update public.missions
  set status = 'completed', completed_at = now()
  where id = p_mission_id
    and user_id = v_user
    and status not in ('completed', 'cancelled');

  if not found then
    raise exception 'Mission not found or already completed' using errcode = 'P0002';
  end if;

  insert into public.mission_events (user_id, mission_id, event_type, note, xp_awarded)
  values (v_user, p_mission_id, 'completed', nullif(trim(p_note), ''), v_xp)
  returning id into v_event;

  insert into public.xp_events (user_id, amount, reason, source_type, source_id)
  values (v_user, v_xp, 'mission_completed', 'mission', p_mission_id);

  insert into public.user_stats (user_id) values (v_user) on conflict (user_id) do nothing;
  update public.user_stats
  set missions_completed = missions_completed + 1,
      last_active_date = greatest(coalesce(last_active_date, current_date), current_date)
  where user_id = v_user;

  return v_event;
end;
$$;

create or replace function public.skip_mission(p_mission_id uuid, p_reason text default null)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_event uuid;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  update public.missions
  set status = 'skipped'
  where id = p_mission_id
    and user_id = v_user
    and status in ('planned', 'in_progress', 'rescheduled');

  if not found then
    raise exception 'Mission not found or cannot be skipped' using errcode = 'P0002';
  end if;

  insert into public.mission_events (user_id, mission_id, event_type, reason)
  values (v_user, p_mission_id, 'skipped', nullif(trim(p_reason), ''))
  returning id into v_event;

  insert into public.user_stats (user_id) values (v_user) on conflict (user_id) do nothing;
  update public.user_stats
  set missions_skipped = missions_skipped + 1
  where user_id = v_user;

  return v_event;
end;
$$;

create or replace function public.reschedule_mission(
  p_mission_id uuid,
  p_new_date date,
  p_reason text default null
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_old date;
  v_event uuid;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_new_date is null then
    raise exception 'A new date is required' using errcode = '22004';
  end if;

  select mission_date into v_old
  from public.missions
  where id = p_mission_id
    and user_id = v_user
    and status not in ('completed', 'cancelled')
  for update;

  if not found then
    raise exception 'Mission not found or cannot be rescheduled' using errcode = 'P0002';
  end if;

  update public.missions
  set mission_date = p_new_date, status = 'planned', completed_at = null
  where id = p_mission_id and user_id = v_user;

  insert into public.mission_events (user_id, mission_id, event_type, from_date, to_date, reason)
  values (v_user, p_mission_id, 'rescheduled', v_old, p_new_date, nullif(trim(p_reason), ''))
  returning id into v_event;

  return v_event;
end;
$$;

revoke all on function public.complete_mission(uuid, text) from public, anon;
revoke all on function public.skip_mission(uuid, text) from public, anon;
revoke all on function public.reschedule_mission(uuid, date, text) from public, anon;
grant execute on function public.complete_mission(uuid, text) to authenticated;
grant execute on function public.skip_mission(uuid, text) to authenticated;
grant execute on function public.reschedule_mission(uuid, date, text) to authenticated;

-- Internal helper functions are not called from the browser.
revoke all on function public.sync_onboarding_to_goals(uuid) from public, anon, authenticated;
revoke all on function public.level_for_xp(integer) from public, anon;
grant execute on function public.level_for_xp(integer) to authenticated;

-- ============================================================
-- Row Level Security and privileges
-- ============================================================
do $$
declare
  t text;
  full_crud text[] := array[
    'user_preferences', 'goals', 'missions', 'checkins', 'conversations',
    'messages', 'weekly_reports', 'vision_board_entries', 'user_achievements'
  ];
  append_only text[] := array['mission_events', 'xp_events'];
begin
  -- Tables with full CRUD for their owner.
  foreach t in array array_cat(full_crud, append_only) loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke all on public.%I from public', t);

    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t || '_select_own', t
    );

    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      t || '_insert_own', t
    );

    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      t || '_delete_own', t
    );
  end loop;

  foreach t in array full_crud loop
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || '_update_own', t
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;

  foreach t in array append_only loop
    execute format('grant select, insert, delete on public.%I to authenticated', t);
  end loop;
end
$$;

-- user_stats: the owner can read and update counters; inserts come from triggers.
alter table public.user_stats enable row level security;
revoke all on public.user_stats from anon;
revoke all on public.user_stats from public;

drop policy if exists user_stats_select_own on public.user_stats;
create policy user_stats_select_own on public.user_stats
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists user_stats_insert_own on public.user_stats;
create policy user_stats_insert_own on public.user_stats
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists user_stats_update_own on public.user_stats;
create policy user_stats_update_own on public.user_stats
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.user_stats to authenticated;

-- achievements: global catalogue, read-only for users.
alter table public.achievements enable row level security;
revoke all on public.achievements from anon;
revoke all on public.achievements from public;

drop policy if exists achievements_select_all on public.achievements;
create policy achievements_select_all on public.achievements
  for select to authenticated using (true);

grant select on public.achievements to authenticated;

-- ============================================================
-- Backfill for existing users (never overwrites existing rows)
-- ============================================================
insert into public.user_preferences (user_id)
select id from auth.users
on conflict (user_id) do nothing;

insert into public.user_stats (user_id)
select id from auth.users
on conflict (user_id) do nothing;

do $$
declare
  r record;
begin
  for r in select id from public.profiles where onboarding_completed loop
    perform public.sync_onboarding_to_goals(r.id);
  end loop;
end
$$;


-- ============================================================
-- 0003 — Vision board image storage
-- Private bucket "vision-board". Files are stored as
-- "<user_id>/<file>" and users can only touch their own folder.
-- Supabase only (uses the storage schema). Safe to run twice.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vision-board',
  'vision-board',
  false,
  10485760, -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
on conflict (id) do nothing;

drop policy if exists "Users can view their own vision images" on storage.objects;
create policy "Users can view their own vision images"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can upload their own vision images" on storage.objects;
create policy "Users can upload their own vision images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can update their own vision images" on storage.objects;
create policy "Users can update their own vision images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete their own vision images" on storage.objects;
create policy "Users can delete their own vision images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );


-- ============================================================
-- 0004 — AI fields and safe mission dedupe (Stage 4)
-- Adds a place to store check-in insights from the AI service,
-- and makes the mission dedupe index usable with upsert.
-- Safe to run more than once. Never deletes user data.
-- ============================================================

-- Check-in analysis written by /api/checkins/analyze.
alter table public.checkins add column if not exists ai_insight text;
alter table public.checkins add column if not exists ai_insight_at timestamptz;

-- The partial index from 0002 cannot be used by "on conflict (user_id, dedupe_key)".
-- A full unique index works the same way for de-duplication because NULLs stay
-- distinct: rows without a dedupe_key never collide.
drop index if exists public.missions_user_dedupe_key_uidx;
create unique index if not exists missions_user_dedupe_key_uidx
  on public.missions (user_id, dedupe_key);


-- ============================================================
-- 20261217000005_mission_planning.sql
-- Stage 4 — Daily Mission Generator fields and XP by difficulty.
-- Safe to run more than once.
-- ============================================================

-- 1. New mission details: goal category, priority and completion criteria.
alter table public.missions
  add column if not exists category text not null default 'custom'
  check (category in ('academics', 'career', 'financial', 'fitness', 'personal', 'relationships', 'creativity', 'travel', 'custom'));

alter table public.missions
  add column if not exists priority text not null default 'medium'
  check (priority in ('low', 'medium', 'high'));

alter table public.missions
  add column if not exists completion_criteria text not null default '';

create index if not exists missions_user_date_status_idx
  on public.missions (user_id, mission_date, status);

-- 2. Completing a mission now awards XP based on difficulty:
--    10 XP for difficulty 1, +2 XP per extra level (difficulty 5 = 18 XP).
create or replace function public.complete_mission(p_mission_id uuid, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_event uuid;
  v_difficulty smallint;
  v_xp integer;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  update public.missions
  set status = 'completed', completed_at = now()
  where id = p_mission_id
    and user_id = v_user
    and status not in ('completed', 'cancelled')
  returning difficulty into v_difficulty;

  if not found then
    raise exception 'Mission not found or already completed' using errcode = 'P0002';
  end if;

  v_xp := 10 + (greatest(coalesce(v_difficulty, 1), 1) - 1) * 2;

  insert into public.mission_events (user_id, mission_id, event_type, note, xp_awarded)
  values (v_user, p_mission_id, 'completed', nullif(trim(p_note), ''), v_xp)
  returning id into v_event;

  insert into public.xp_events (user_id, amount, reason, source_type, source_id)
  values (v_user, v_xp, 'mission_completed', 'mission', p_mission_id);

  insert into public.user_stats (user_id)
  values (v_user)
  on conflict (user_id) do nothing;

  update public.user_stats
  set missions_completed = missions_completed + 1,
      last_active_date = greatest(coalesce(last_active_date, current_date), current_date),
      updated_at = now()
  where user_id = v_user;

  return v_event;
end;
$$;

grant execute on function public.complete_mission(uuid, text) to authenticated;


-- ============================================================
-- 20261217000006_checkin_report.sql
-- Stage 5 — Daily AI check-in report fields and feedback.
-- Safe to run more than once.
-- ============================================================

-- 1. New daily report answers: what was missed and why.
alter table public.checkins
  add column if not exists missed text not null default '';

alter table public.checkins
  add column if not exists miss_reason text not null default '';

-- 2. Structured feedback from DeepSeek (assessment, patterns, next steps,
--    mission adjustment suggestions). ai_insight keeps the main assessment.
alter table public.checkins
  add column if not exists ai_feedback jsonb;

alter table public.checkins
  add column if not exists ai_feedback_at timestamptz;

create index if not exists checkins_user_entry_date_idx
  on public.checkins (user_id, entry_date desc);


-- ============================================================
-- 20261217000007_progress_rewards.sql
-- Stage 6 — Progress & Rewards: check-in streak stats and
-- richer weekly report fields. Safe to run more than once.
-- ============================================================

-- 1. Keep user_stats check-in counters and streaks in sync with check-ins.
--    A streak counts consecutive days with a saved daily check-in.
create or replace function public.refresh_checkin_stats(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dates date[];
  v_prev date;
  v_run integer := 0;
  v_longest integer := 0;
  v_current integer := 0;
  v_expected date;
  v_total integer := 0;
  v_last date;
  d date;
  i integer;
begin
  if p_user is null then
    return;
  end if;

  select array_agg(entry_date order by entry_date), max(entry_date)
    into v_dates, v_last
  from public.checkins
  where user_id = p_user;

  v_total := coalesce(array_length(v_dates, 1), 0);

  if v_total > 0 then
    -- Longest run of consecutive days.
    foreach d in array v_dates loop
      if v_prev is not null and d = v_prev + 1 then
        v_run := v_run + 1;
      else
        v_run := 1;
      end if;
      if v_run > v_longest then
        v_longest := v_run;
      end if;
      v_prev := d;
    end loop;

    -- Current run: starts today, or yesterday if today has no check-in yet.
    v_expected := current_date;
    if not (v_expected = any(v_dates)) then
      if (current_date - 1) = any(v_dates) then
        v_expected := current_date - 1;
      else
        v_expected := null;
      end if;
    end if;

    if v_expected is not null then
      for i in reverse 1..v_total loop
        if v_dates[i] = v_expected then
          v_current := v_current + 1;
          v_expected := v_expected - 1;
        elsif v_dates[i] < v_expected then
          exit;
        end if;
      end loop;
    end if;
  end if;

  insert into public.user_stats (user_id)
  values (p_user)
  on conflict (user_id) do nothing;

  update public.user_stats
  set checkins_total = v_total,
      current_streak = v_current,
      longest_streak = greatest(longest_streak, v_longest),
      last_checkin_date = v_last,
      last_active_date = case
        when v_last is not null then greatest(coalesce(last_active_date, v_last), v_last)
        else last_active_date
      end
  where user_id = p_user;
end;
$$;

create or replace function public.checkins_sync_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_checkin_stats(old.user_id);
    return old;
  end if;
  perform public.refresh_checkin_stats(new.user_id);
  return new;
end;
$$;

drop trigger if exists checkins_stats_sync on public.checkins;
create trigger checkins_stats_sync
  after insert or update or delete on public.checkins
  for each row execute function public.checkins_sync_stats();

revoke all on function public.refresh_checkin_stats(uuid) from public, anon, authenticated;

-- Backfill stats for existing check-ins.
do $$
declare
  r record;
begin
  for r in select distinct user_id from public.checkins loop
    perform public.refresh_checkin_stats(r.user_id);
  end loop;
end
$$;

-- 2. Richer weekly report fields (existing columns stay unchanged).
alter table public.weekly_reports
  add column if not exists missions_missed integer not null default 0 check (missions_missed >= 0);

alter table public.weekly_reports
  add column if not exists missions_rescheduled integer not null default 0 check (missions_rescheduled >= 0);

alter table public.weekly_reports
  add column if not exists consistency text not null default '';

alter table public.weekly_reports
  add column if not exists patterns jsonb not null default '[]'::jsonb;

alter table public.weekly_reports
  add column if not exists missed_goals jsonb not null default '[]'::jsonb;

alter table public.weekly_reports
  add column if not exists areas_to_improve jsonb not null default '[]'::jsonb;


