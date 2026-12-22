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
