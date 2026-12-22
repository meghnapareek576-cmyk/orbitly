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
