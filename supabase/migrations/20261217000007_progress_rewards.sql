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
