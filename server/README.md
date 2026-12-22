# AI backend (Bun + Gemini / DeepSeek)

The AI provider is Google Gemini by default (free tier, OpenAI-compatible
endpoint). DeepSeek stays supported when only `DEEPSEEK_API_KEY` is set. This
server is the only place where the AI API key lives. The browser calls
`/api/*` with the signed-in user's Supabase access token. The server checks
that token, reads the user's saved data with Row Level Security, calls the AI
provider, and saves the result to Supabase.

## Setup

1. Get a free key in Google AI Studio: https://aistudio.google.com/apikey
   (or use DeepSeek at https://platform.deepseek.com).
2. In `.env.local` (next to the app, never committed) add:

   ```bash
   GEMINI_API_KEY=...
   GEMINI_MODEL=gemini-2.5-flash-lite   # optional, this is the default
   # Optional paid fallback (used only when GEMINI_API_KEY is empty):
   # DEEPSEEK_API_KEY=sk-...
   # DEEPSEEK_MODEL=deepseek-chat
   # The server reuses VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
   # Optional overrides:
   # SUPABASE_URL=...
   # SUPABASE_ANON_KEY=...
   # API_PORT=8787
   ```

3. Run the database schema: `supabase/schema.sql` (includes migration 0004,
   which adds `checkins.ai_insight` and fixes the mission dedupe index).
4. Start both processes for local development:

   ```bash
   bun run dev:api   # http://127.0.0.1:8787
   bun run dev       # http://127.0.0.1:5173 (proxies /api to 8787)
   ```

Production: `bun run build`, then `bun run start`. The same server serves
`dist/` and the API on `API_PORT`.

## Environment variables

| Name | Used by | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | server only | Free key from Google AI Studio. Never exposed to the browser |
| `GEMINI_MODEL` | server only | Default `gemini-2.5-flash-lite` |
| `DEEPSEEK_API_KEY` | server only | Optional paid fallback, used only when `GEMINI_API_KEY` is empty |
| `DEEPSEEK_MODEL` | server only | Default `deepseek-chat` |
| `PORT` / `HOST` | server only | Set by cloud hosts. Local dev stays on `127.0.0.1:8787` |
| `SUPABASE_URL` / `SUPABASE_ANON_KEY` | server only | Falls back to the `VITE_` versions |
| `API_PORT` | server only | Default `8787` |
| `VITE_API_BASE_URL` | browser | Only when the API is on another origin |
| `ALLOWED_ORIGIN` | server only | Required only for cross-origin deploys |

## Endpoints

All AI routes need `Authorization: Bearer <supabase access token>` and a JSON body.

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Shows whether the AI provider and Supabase are configured (no secrets) |
| `POST /api/chat` | `{ conversationId?, message, personality? }` — saves the message, calls DeepSeek with a token-trimmed context (profile, goals, missions, check-ins, open missions) plus the last 12 messages in this conversation. DeepSeek replies as JSON with a plain-text `reply` and optional `mission_changes` suggestions. The server validates the suggestions against real open missions, saves them in the assistant message metadata and returns both messages |
| `POST /api/chat/mission-changes` | `{ messageId }` — applies the suggestions stored on one assistant message after the user confirms in chat. Each change is checked again (owned, still open, valid date or shorter length) before saving. Moves use `reschedule_mission`; shortening updates `estimated_minutes`; cancelling sets `cancelled`. Each change writes a `mission_events` row, marks the message as applied, and adds a `system` message to the chat with the result. This route does not call DeepSeek |
| `POST /api/missions/generate` | `{ date?, count?, replace?, personality? }` — DeepSeek builds a daily plan from the saved profile, personality, 2027 and long-term goals, schedule, recent completion rates and check-ins. Each mission has a title, description, goal category, estimated minutes, difficulty, priority and completion criteria. The server validates them, blocks duplicates of recent titles, fits them to the user's available time, adapts workload (`gentle`, `steady` or `stretch`), and saves them. `replace: true` removes open AI missions for that day first |
| `POST /api/checkins/analyze` | `{ checkinId? , entryDate? , personality? }` — sends the saved daily report (completed, missed, why, energy, feeling), the user's profile, today's missions, upcoming open missions, recent check-ins and completion history to DeepSeek. Returns and stores structured feedback: `headline`, `assessment`, `performance_score`, `achievements`, `patterns`, `miss_analysis` (procrastination vs genuine difficulty), `energy_read`, `next_steps` and validated `mission_adjustments` for still-open upcoming missions |
| `POST /api/reports/weekly` | `{ weekStart?, personality? }` — computes the week's numbers from the database (planned, completed, skipped, missed, rescheduled, completion rate, check-ins, average mood and energy, XP), then asks DeepSeek for a summary, consistency read, achievements, missed goals, patterns, obstacles, areas to improve and next steps. Saves one row per user per week in `weekly_reports` (replaces the earlier report for that week). Returns `422 NO_DATA` when the week has nothing to report |

Frontend helpers for all four are in `src/lib/ai.ts`.

## Daily plan adaptation

The server calculates a planning mode from saved data before calling DeepSeek:

- `gentle`: recent mood or energy is 4/10 or lower, 2+ skips in 7 days, or under 40% of 3+ missions done. The plan gives at most 2 small missions (difficulty 1–2, max 25 minutes each, max 45 minutes total).
- `stretch`: a streak of 3+ days, or 4+ missions in 7 days with 75%+ done. The plan gives up to 4 missions (difficulty 2–4, max 60 minutes each, max 210 minutes total) with one stretch mission.
- `steady`: anything else. Up to 3 missions (difficulty 1–3, max 45 minutes each, max 120 minutes total).

Total minutes never exceed the user's saved productive hours. Completing a mission awards 10 XP plus 2 XP for each difficulty level above 1 (difficulty 5 = 18 XP).

## Personalities

`STRICT`, `SAVAGE`, `FLIRTY`, `SUPPORTIVE` (and `MIXED` for adaptive). The
personality comes from the user's saved onboarding answer `aiTone`. A caller
may pass an explicit `personality` to override it for one request. The
`neverJokeAbout` list from onboarding is always added to the prompt as a hard
rule.

In chat, `server/styles.ts` combines the saved preferences (`aiTone`,
`accountabilityStyle`, `challengeIntensity`, `humour`) into a weighted blend
of up to three styles, strongest first. The system prompt tells Zaza to lead
with the strongest style and shift with the moment: more SUPPORTIVE for real
exhaustion or emergencies, more STRICT and SAVAGE honesty for excuses, more
FLIRTY warmth and wit when the mood is light. The API response includes
`personalityStyles` so the UI can show the active blend.

## Chat token budget

Each chat request sends the saved context (trimmed to 6,000 characters), up to
25 open missions, and at most the last 12 messages of the current conversation
(each trimmed to 1,500 characters, 7,000 characters total, oldest dropped
first). Earlier messages stay in Supabase and reload in the UI, but are not
re-sent to DeepSeek.

## Errors and limits

Errors always look like `{ "error": { "code": "...", "message": "..." } }`.

| Status | Code | Meaning |
| --- | --- | --- |
| 401 | `NOT_AUTHENTICATED` | Missing or expired Supabase token |
| 503 | `SUPABASE_NOT_CONFIGURED` | Server lacks Supabase keys |
| 503 | `AI_NOT_CONFIGURED` | Server lacks `GEMINI_API_KEY` (or `DEEPSEEK_API_KEY`) |
| 429 | `RATE_LIMITED` | User sent more than 20 AI requests in a minute (in-memory limit, `Retry-After` header) |
| 429 | `AI_RATE_LIMITED` | AI provider is rate limiting; includes `Retry-After` when sent |
| 502 | `AI_AUTH_FAILED` | AI provider rejected the key |
| 502 | `AI_INSUFFICIENT_BALANCE` | Paid AI account has no balance |
| 502 | `AI_UNAVAILABLE` / `AI_EMPTY_RESPONSE` / `AI_INVALID_RESPONSE` | AI provider error or unusable output |
| 504 | `AI_TIMEOUT` | AI provider took longer than 60 seconds |
| 422 | `NO_DATA` | Weekly report requested for a week with no missions and no check-ins |
| 503 | `SCHEMA_NOT_READY` | The database is missing tables/columns from the latest `schema.sql` |

There are no mock replies. If DeepSeek fails, the chat shows the error, removes
the unsaved user message from the screen and offers "Try again".

## Quick checks

```bash
curl http://127.0.0.1:8787/api/health
curl -X POST http://127.0.0.1:8787/api/chat -H "Content-Type: application/json" -d '{"message":"hi"}'
```

The second call should answer `401 NOT_AUTHENTICATED` (or
`503 SUPABASE_NOT_CONFIGURED` when Supabase keys are missing). Neither call
spends DeepSeek credit.
