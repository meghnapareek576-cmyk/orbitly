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
