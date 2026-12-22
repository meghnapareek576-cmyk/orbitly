# Supabase setup for Accountability Companion

This folder holds the complete database foundation. Nothing here deletes
tables or user data, and every file can be run more than once.

## Files

| File | What it creates |
| --- | --- |
| `schema.sql` | Everything below in one file. Run this for a fresh project. |
| `migrations/20261217000001_profiles.sql` | `profiles` (Stage 2, already shipped) |
| `migrations/20261217000002_foundation.sql` | All other tables, triggers, functions, indexes and security rules |
| `migrations/20261217000003_vision_board_storage.sql` | Private `vision-board` Storage bucket and its access rules |
| `migrations/20261217000004_ai_fields.sql` | Check-in insight columns and the mission dedupe index used by AI generation |
| `migrations/20261217000005_mission_planning.sql` | Mission category, priority and completion criteria columns; XP by difficulty in `complete_mission` |
| `migrations/20261217000006_checkin_report.sql` | Daily check-in report columns (`missed`, `miss_reason`) and structured Sage feedback (`ai_feedback`, `ai_feedback_at`) |
| `migrations/20261217000007_progress_rewards.sql` | Check-in stats and streak trigger (`refresh_checkin_stats`); weekly report fields (`missions_missed`, `missions_rescheduled`, `consistency`, `patterns`, `missed_goals`, `areas_to_improve`) |

## How to apply

1. Open your project at supabase.com.
2. Go to **SQL Editor**, create a new query, paste the whole content of
   `supabase/schema.sql`, and press **Run**.
3. Restart the app after adding `.env.local` (see `.env.example`).

If you already ran the Stage 2 `schema.sql`, running the new `schema.sql` again
is safe. It keeps your existing profiles and onboarding answers. You can also
run the files in `migrations/` in order, one at a time.

Using the Supabase CLI instead:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

## Tables

All tables have Row Level Security turned on. Users can only see and change
rows where `user_id` (or `id` for `profiles`) equals their own login ID.

| Table | Purpose | Key rules |
| --- | --- | --- |
| `profiles` | Name, email, onboarding answers, completion flag | 1 row per user |
| `user_preferences` | Timezone, week start, reminder toggles and times | 1 row per user |
| `goals` | Personal goals plus the 2027 and long-term visions (`kind`) | Unique `(user_id, source_key)` stops onboarding duplicates |
| `missions` | Daily missions with date, status, AI details and `dedupe_key` | Unique `(user_id, dedupe_key)` makes AI generation idempotent |
| `mission_events` | Completed, skipped and rescheduled history | Append-only; needs create, read, delete only |
| `checkins` | Daily check-in with mood, energy, win, blocker, focus | One per user per day: unique `(user_id, entry_date)` |
| `conversations` / `messages` | AI chat history | Messages must belong to the same user as their conversation |
| `user_stats` | XP, level, current and longest streak, mission counters | 1 row per user, kept in sync by triggers |
| `xp_events` | Ledger of every XP change | Append-only |
| `achievements` | Global catalogue of achievements (read-only for users) | Seeded with 8 starter achievements |
| `user_achievements` | Which achievements a user unlocked and when | Unique `(user_id, achievement_id)` |
| `weekly_reports` | Weekly performance summary, highlights, suggestions | One per user per week: unique `(user_id, week_start)` |
| `vision_board_entries` | Text and image references (`image_path`, `image_url`) | Images live in the private `vision-board` bucket |

## Relationships and safety

- Every user-owned table links `user_id` to `auth.users(id)` with
  `on delete cascade`. Deleting the login removes all of its data.
- Composite foreign keys stop cross-user links: a mission can only point at a
  goal of the same user, a mission event at a mission of the same user, and a
  message at a conversation of the same user.
- All tables have `created_at`; editable tables also have `updated_at`, kept
  fresh by a trigger.
- Indexes cover the common lookups: by user and date, by status, by recent
  activity.

## Automatic behaviour

- **New user:** a trigger creates rows in `profiles`, `user_preferences` and
  `user_stats`.
- **Onboarding finished:** the answers are already saved in `profiles.answers`.
  A trigger copies chosen goals, custom goals, the 2027 vision and the
  long-term vision into `goals` (`source = 'onboarding'`, stable `source_key`).
  Running it again never creates duplicates and never overwrites existing rows.
- **Mission actions:** `complete_mission`, `skip_mission` and
  `reschedule_mission` update the mission, write a `mission_events` row and
  (for completion) add XP and counters, all in one transaction. Completed
  missions cannot be completed twice.
- **XP:** inserting into `xp_events` updates `user_stats.xp` and recalculates
  `level` (level = floor(square root of xp / 100) + 1, so 100 XP is level 2,
  400 XP is level 3).
- **Messages:** adding a message updates `conversations.last_message_at`.

## Quick verification

After running `schema.sql`, check in the SQL Editor:

```sql
select table_name, row_security_active
from information_schema.tables t
join pg_class c on c.relname = t.table_name
where table_schema = 'public'
order by table_name;
```

`row_security_active` should be `true` for every listed table.

## Notes

- The SQL needs PostgreSQL 15 or newer (all current Supabase projects).
- Run `supabase/migrations/20261217000003_vision_board_storage.sql` only on
  Supabase, because it uses the `storage` schema.
- The browser uses only the anon / publishable key. Row Level Security is what
  protects each user's data. Never put the service role key in the app.
- Typed helpers for every table are in `src/lib/db.ts`.
