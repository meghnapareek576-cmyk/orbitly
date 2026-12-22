import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  CalendarDays,
  ClipboardCheck,
  Compass,
  Flame,
  RotateCw,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardHead } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { DoodleNote, PageDoodles } from "../components/Doodles";
import { MISS_TYPE_LABELS } from "../components/FeedbackView";
import { MoodTrendChart } from "../components/MoodTrendChart";
import { PageHeader } from "../components/PageHeader";
import { MissionSkeleton, PlanErrorBox } from "../components/PlanStates";
import { ProgressChart, type ProgressBarItem } from "../components/ProgressChart";
import { Spinner } from "../components/Spinner";
import { WeeklyBars } from "../components/WeeklyBars";
import { useAuth } from "../lib/auth";
import { AiApiError, generateWeeklyReport, personalityFromAnswers } from "../lib/ai";
import {
  getMyStats,
  listAchievements,
  listCheckins,
  listGoals,
  listMissionEvents,
  listMyMissions,
  listWeeklyReports,
  listXpEvents,
  unlockAchievement,
} from "../lib/db";
import type {
  AchievementWithStatus,
  CheckinRow,
  GoalRow,
  MissionEventRow,
  MissionRow,
  UserStatsRow,
  WeeklyReportRow,
  XpEventRow,
} from "../lib/database.types";
import { announceZaza } from "../lib/zaza";
import {
  addDaysToIso,
  formatMonthYear,
  formatShortIsoDate,
  getMondayFirstIndex,
  mondayOfIso,
  toLocalIsoDate,
  todayLocalIso,
} from "../lib/utils";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PERIODS: { key: Period; label: string; chartTitle: string }[] = [
  { key: "daily", label: "Daily", chartTitle: "Completion over the last 14 days" },
  { key: "weekly", label: "Weekly", chartTitle: "Completion over the last 8 weeks" },
  { key: "monthly", label: "Monthly", chartTitle: "Completion over the last 6 months" },
];
type Period = "daily" | "weekly" | "monthly";

const MILESTONE_ICONS: Record<string, typeof Target> = {
  first_step: Target,
  week_one: Flame,
  month_one: CalendarDays,
  ten_missions: Target,
  fifty_missions: Trophy,
  vision_set: Compass,
  honest_day: ClipboardCheck,
  comeback: RotateCw,
};

function isOpen(m: MissionRow): boolean {
  return m.status === "planned" || m.status === "in_progress" || m.status === "rescheduled";
}

function clipText(value: string, max: number): string {
  const text = value.trim();
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** Same formula as public.level_for_xp: level L starts at 100 × (L−1)² XP. */
function levelForXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1);
}

function xpForLevel(level: number): number {
  return 100 * (level - 1) * (level - 1);
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0) : [];
}

function localIsoOf(ts: string): string {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : toLocalIsoDate(d);
}

function formatStamp(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function errorText(err: unknown): string {
  if (err instanceof AiApiError || err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

export function ProgressPage() {
  const { profile } = useAuth();
  const now = useMemo(() => new Date(), []);
  const today = useMemo(() => todayLocalIso(), []);
  const todayIndex = getMondayFirstIndex(now);
  const monday = useMemo(() => mondayOfIso(today), [today]);
  const personality = useMemo(() => personalityFromAnswers(profile?.answers), [profile?.answers]);

  const [missions, setMissions] = useState<MissionRow[]>([]);
  const [checkins, setCheckins] = useState<CheckinRow[]>([]);
  const [stats, setStats] = useState<UserStatsRow | null>(null);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [achievements, setAchievements] = useState<AchievementWithStatus[]>([]);
  const [xpEvents, setXpEvents] = useState<XpEventRow[]>([]);
  const [events, setEvents] = useState<MissionEventRow[]>([]);
  const [savedReports, setSavedReports] = useState<WeeklyReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [period, setPeriod] = useState<Period>("weekly");
  const [selectedWeek, setSelectedWeek] = useState(() => mondayOfIso(todayLocalIso()));
  const [generatingWeek, setGeneratingWeek] = useState<string | null>(null);
  const [reportError, setReportError] = useState<{ week: string; text: string } | null>(null);

  const unlockTried = useRef(false);

  const load = useCallback(async () => {
    try {
      const [myMissions, myCheckins, myStats, myGoals, myAchievements, myXp, myReports, myEvents] =
        await Promise.all([
          listMyMissions(500),
          listCheckins(addDaysToIso(today, -29), today),
          getMyStats(),
          listGoals(),
          listAchievements(),
          listXpEvents(8),
          listWeeklyReports(12),
          listMissionEvents({ limit: 500 }),
        ]);
      setMissions(myMissions);
      setCheckins(myCheckins);
      setStats(myStats);
      setGoals(myGoals);
      setAchievements(myAchievements);
      setXpEvents(myXp);
      setSavedReports(myReports);
      setEvents(myEvents);
      setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  }, [today]);

  useEffect(() => {
    let active = true;
    (async () => {
      await load();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [load]);

  /* ---------- Unlock milestones that the saved data has earned ---------- */
  const completedTotal = stats?.missions_completed ?? 0;
  const longestStreak = stats?.longest_streak ?? 0;
  const checkinsTotal = stats?.checkins_total ?? 0;
  const visionCount = useMemo(() => goals.filter((g) => g.kind !== "goal").length, [goals]);
  const comeback = useMemo(() => {
    const skipped = new Set(events.filter((e) => e.event_type === "skipped").map((e) => e.mission_id));
    const completed = new Set(events.filter((e) => e.event_type === "completed").map((e) => e.mission_id));
    for (const id of skipped) if (completed.has(id)) return true;
    return false;
  }, [events]);

  useEffect(() => {
    if (loading || unlockTried.current || !stats) return;
    unlockTried.current = true;
    const byCode = new Map(achievements.map((a) => [a.code, a]));
    const eligible: string[] = [];
    if (completedTotal >= 1) eligible.push("first_step");
    if (completedTotal >= 10) eligible.push("ten_missions");
    if (completedTotal >= 50) eligible.push("fifty_missions");
    if (longestStreak >= 7) eligible.push("week_one");
    if (longestStreak >= 30) eligible.push("month_one");
    if (visionCount >= 1) eligible.push("vision_set");
    if (checkinsTotal >= 10) eligible.push("honest_day");
    if (comeback) eligible.push("comeback");

    const toUnlock = eligible.filter((code) => {
      const a = byCode.get(code);
      return a && !a.unlocked;
    });
    if (toUnlock.length === 0) return;

    (async () => {
      let unlockedAny = false;
      const unlockedTitles: string[] = [];
      for (const code of toUnlock) {
        try {
          const isNew = await unlockAchievement(code);
          if (isNew) {
            unlockedAny = true;
            unlockedTitles.push(byCode.get(code)?.title ?? code);
          }
        } catch {
          // If one milestone fails, try the others. The next visit retries.
        }
      }
      if (!unlockedAny) return;
      announceZaza({ type: "achievement", title: unlockedTitles.join(", ") || "new milestone" });
      try {
        const [newStats, newAchievements] = await Promise.all([getMyStats(), listAchievements()]);
        setStats(newStats);
        setAchievements(newAchievements);
      } catch {
        // The unlocks are saved; the page will show them on the next load.
      }
    })();
  }, [loading, stats, achievements, completedTotal, longestStreak, checkinsTotal, visionCount, comeback]);

  /* ---------- Mission counts for a date range ---------- */
  const rangeCounts = useCallback(
    (from: string, to: string) => {
      const inRange = missions.filter((m) => m.mission_date >= from && m.mission_date <= to && m.status !== "cancelled");
      const completed = inRange.filter((m) => m.status === "completed").length;
      const skipped = inRange.filter((m) => m.status === "skipped").length;
      const missed = inRange.filter((m) => isOpen(m) && m.mission_date < today).length;
      const rescheduled = events.filter((e) => {
        if (e.event_type !== "rescheduled") return false;
        const day = localIsoOf(e.created_at);
        return day >= from && day <= to;
      }).length;
      const planned = inRange.length;
      return {
        planned,
        completed,
        skipped,
        missed,
        rescheduled,
        percent: planned > 0 ? Math.round((completed / planned) * 100) : null,
      };
    },
    [missions, events, today],
  );

  const periodRange = useMemo(() => {
    if (period === "daily") return { from: today, to: today, label: "Today" };
    if (period === "weekly") return { from: monday, to: addDaysToIso(monday, 6), label: "This week" };
    const [y, m] = today.split("-").map(Number);
    const first = `${y}-${String(m).padStart(2, "0")}-01`;
    const last = toLocalIsoDate(new Date(y, m, 0));
    return { from: first, to: last, label: "This month" };
  }, [period, today, monday]);

  const periodCounts = useMemo(
    () => rangeCounts(periodRange.from, periodRange.to),
    [rangeCounts, periodRange],
  );

  const chartItems = useMemo<ProgressBarItem[]>(() => {
    if (period === "daily") {
      return Array.from({ length: 14 }, (_, i) => {
        const day = addDaysToIso(today, i - 13);
        const c = rangeCounts(day, day);
        return {
          key: day,
          label: String(Number(day.slice(8))),
          title: formatShortIsoDate(day),
          percent: c.percent ?? 0,
          detail: c.planned > 0 ? `${c.completed} of ${c.planned} done` : "No missions",
        };
      });
    }
    if (period === "weekly") {
      return Array.from({ length: 8 }, (_, i) => {
        const start = addDaysToIso(monday, -7 * (7 - i));
        const end = addDaysToIso(start, 6);
        const c = rangeCounts(start, end);
        return {
          key: start,
          label: formatShortIsoDate(start),
          title: `Week of ${formatShortIsoDate(start)}`,
          percent: c.percent ?? 0,
          detail: c.planned > 0 ? `${c.completed} of ${c.planned} done` : "No missions",
        };
      });
    }
    return Array.from({ length: 6 }, (_, i) => {
      const base = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const y = base.getFullYear();
      const m = base.getMonth() + 1;
      const first = `${y}-${String(m).padStart(2, "0")}-01`;
      const last = toLocalIsoDate(new Date(y, m, 0));
      const c = rangeCounts(first, last);
      return {
        key: first,
        label: base.toLocaleDateString("en-GB", { month: "short" }),
        title: base.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
        percent: c.percent ?? 0,
        detail: c.planned > 0 ? `${c.completed} of ${c.planned} done` : "No missions",
      };
    });
  }, [period, today, monday, now, rangeCounts]);

  /* ---------- Existing weekly rhythm and trend data ---------- */
  const week = useMemo(() => {
    const values: number[] = [];
    let completed = 0;
    let total = 0;
    for (let i = 0; i < 7; i += 1) {
      const day = addDaysToIso(monday, i);
      const dayMissions = missions.filter((m) => m.mission_date === day && m.status !== "cancelled");
      const done = dayMissions.filter((m) => m.status === "completed").length;
      completed += done;
      total += dayMissions.length;
      values.push(dayMissions.length > 0 ? Math.round((done / dayMissions.length) * 100) : 0);
    }
    return { values, completed, total };
  }, [missions, monday]);

  const openMissions = useMemo(() => missions.filter(isOpen), [missions]);
  const activeCount = openMissions.filter((m) => m.mission_date >= today).length;
  const pendingCount = openMissions.filter((m) => m.mission_date < today).length;
  const streak = stats?.current_streak ?? 0;
  const latestFeedback = useMemo(() => checkins.find((c) => c.ai_feedback) ?? null, [checkins]);

  const rate14 = useMemo(() => rangeCounts(addDaysToIso(today, -13), today), [rangeCounts, today]);

  /* ---------- XP, level, milestones, personal bests ---------- */
  const xp = stats?.xp ?? 0;
  const level = levelForXp(xp);
  const levelFloor = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const levelPercent = Math.min(100, Math.max(0, Math.round(((xp - levelFloor) / Math.max(1, nextLevelXp - levelFloor)) * 100)));

  const achievementTitles = useMemo(() => new Map(achievements.map((a) => [a.code, a.title])), [achievements]);

  const xpReason = (reason: string): string => {
    if (reason === "mission_completed") return "Mission completed";
    if (reason.startsWith("achievement:")) {
      const code = reason.slice("achievement:".length);
      return `Milestone: ${achievementTitles.get(code) ?? code}`;
    }
    if (reason === "checkin") return "Daily check-in";
    if (reason === "streak_bonus") return "Streak bonus";
    if (reason === "report") return "Weekly report";
    return reason.replace(/_/g, " ");
  };

  const milestoneProgress = useMemo(() => {
    const map: Record<string, { have: number; need: number; unit: string }> = {
      first_step: { have: Math.min(completedTotal, 1), need: 1, unit: "mission" },
      ten_missions: { have: Math.min(completedTotal, 10), need: 10, unit: "missions" },
      fifty_missions: { have: Math.min(completedTotal, 50), need: 50, unit: "missions" },
      week_one: { have: Math.min(longestStreak, 7), need: 7, unit: "day streak" },
      month_one: { have: Math.min(longestStreak, 30), need: 30, unit: "day streak" },
      honest_day: { have: Math.min(checkinsTotal, 10), need: 10, unit: "check-ins" },
      vision_set: { have: Math.min(visionCount, 1), need: 1, unit: "vision" },
      comeback: { have: comeback ? 1 : 0, need: 1, unit: "" },
    };
    return map;
  }, [completedTotal, longestStreak, checkinsTotal, visionCount, comeback]);

  const bests = useMemo(() => {
    const dayCounts = new Map<string, number>();
    const weekCounts = new Map<string, number>();
    for (const m of missions) {
      if (m.status !== "completed") continue;
      dayCounts.set(m.mission_date, (dayCounts.get(m.mission_date) ?? 0) + 1);
      const wk = mondayOfIso(m.mission_date);
      weekCounts.set(wk, (weekCounts.get(wk) ?? 0) + 1);
    }
    let bestDay: { date: string; count: number } | null = null;
    for (const [date, count] of dayCounts) {
      if (!bestDay || count > bestDay.count || (count === bestDay.count && date > bestDay.date)) bestDay = { date, count };
    }
    let bestWeek: { start: string; count: number } | null = null;
    for (const [start, count] of weekCounts) {
      if (!bestWeek || count > bestWeek.count || (count === bestWeek.count && start > bestWeek.start)) bestWeek = { start, count };
    }
    return { bestDay, bestWeek };
  }, [missions]);

  /* ---------- Weekly reports ---------- */
  const weekOptions = useMemo(() => Array.from({ length: 10 }, (_, i) => addDaysToIso(monday, -7 * i)), [monday]);
  const reportsByWeek = useMemo(() => new Map(savedReports.map((r) => [r.week_start, r])), [savedReports]);
  const report = reportsByWeek.get(selectedWeek) ?? null;
  const weekEnd = addDaysToIso(selectedWeek, 6);

  const generateReport = async (weekStart: string) => {
    if (generatingWeek) return;
    setGeneratingWeek(weekStart);
    setReportError(null);
    try {
      const res = await generateWeeklyReport({ weekStart, personality });
      setSavedReports((prev) =>
        [res.report, ...prev.filter((r) => r.week_start !== res.report.week_start)].sort((a, b) =>
          b.week_start.localeCompare(a.week_start),
        ),
      );
    } catch (err) {
      setReportError({ week: weekStart, text: errorText(err) });
    } finally {
      setGeneratingWeek(null);
    }
  };

  const statCards = [
    {
      eyebrow: "Completion rate",
      value: rate14.percent != null ? `${rate14.percent}%` : "—",
      unit: undefined as string | undefined,
      note:
        rate14.planned > 0
          ? `${rate14.completed} of ${rate14.planned} missions in the last 14 days.`
          : "No missions in the last 14 days.",
    },
    {
      eyebrow: "Active missions",
      value: String(activeCount),
      unit: undefined,
      note:
        pendingCount > 0
          ? `${pendingCount} pending from earlier days.`
          : activeCount > 0
            ? "Planned for today and ahead."
            : "Generate a plan to get moving.",
    },
    {
      eyebrow: "Current streak",
      value: String(streak),
      unit: "days",
      note: `Best streak: ${longestStreak} ${longestStreak === 1 ? "day" : "days"}. Check in daily to keep it.`,
    },
  ];

  return (
    <div className="page">
      <PageDoodles variant="progress" />
      <PageHeader
        eyebrow="Progress"
        title={
          <>
            Look how far you have <em>come.</em>
          </>
        }
        description="A gentle record of your follow-through. No pressure, no comparison — only your own steady line upward."
      />

      <div className="page-flourish">
        <DoodleNote icon="sunflower">look how far you have come</DoodleNote>
      </div>

      {loading ? (
        <div className="plan-panel-card">
          <MissionSkeleton rows={4} />
        </div>
      ) : error && missions.length === 0 && checkins.length === 0 && savedReports.length === 0 ? (
        <div className="plan-panel-card">
          <PlanErrorBox
            title="We could not load your progress."
            message={error}
            onRetry={() => {
              setLoading(true);
              void load().then(() => setLoading(false));
            }}
          />
        </div>
      ) : (
        <>
          {error && (
            <PlanErrorBox
              compact
              title="Some progress data could not be refreshed."
              message={error}
              onRetry={() => void load()}
            />
          )}

          <div className="stat-grid">
            {statCards.map((s) => (
              <Card key={s.eyebrow} className="stat-card">
                <p className="card__eyebrow">{s.eyebrow}</p>
                <p className="stat-card__value">
                  {s.value}
                  {s.unit && <span className="stat-card__unit">{s.unit}</span>}
                </p>
                <p className="stat-card__note">{s.note}</p>
              </Card>
            ))}
          </div>

          {/* ---------- Daily / weekly / monthly completion ---------- */}
          <Card className="period-card">
            <CardHead
              eyebrow={periodRange.label}
              icon={<TrendingUp size={13} aria-hidden="true" />}
              title="Mission completion"
            />
            <div className="filter-tabs period-tabs" role="tablist" aria-label="Choose a time period">
              {PERIODS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  role="tab"
                  aria-selected={period === p.key}
                  className={`tab ${period === p.key ? "is-active" : ""}`.trim()}
                  onClick={() => setPeriod(p.key)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <p className="period-summary">
              {periodCounts.planned > 0 ? (
                <>
                  <strong>
                    {periodCounts.completed} of {periodCounts.planned} missions completed
                    {periodCounts.percent != null ? ` (${periodCounts.percent}%)` : ""}
                  </strong>{" "}
                  in this {period === "daily" ? "day" : period === "weekly" ? "week" : "month"}.
                </>
              ) : (
                "No missions in this period yet. Generate a plan to start tracking."
              )}
            </p>

            <div className="period-stats">
              <div className="period-stat">
                <strong>{periodCounts.completed}</strong>
                <span>Completed</span>
              </div>
              <div className="period-stat">
                <strong>{periodCounts.missed}</strong>
                <span>Missed</span>
                <em>Open, past their day</em>
              </div>
              <div className="period-stat">
                <strong>{periodCounts.skipped}</strong>
                <span>Skipped</span>
              </div>
              <div className="period-stat">
                <strong>{periodCounts.rescheduled}</strong>
                <span>Rescheduled</span>
                <em>Moves and changes</em>
              </div>
            </div>

            <div className="period-chart">
              <h3 className="period-chart__title">
                {PERIODS.find((p) => p.key === period)?.chartTitle}
              </h3>
              <ProgressChart
                items={chartItems}
                ariaLabel={`${PERIODS.find((p) => p.key === period)?.chartTitle}: completion percentage per ${period === "daily" ? "day" : period === "weekly" ? "week" : "month"}`}
              />
            </div>
          </Card>

          {/* ---------- Weekly report + XP ---------- */}
          <div className="dash-grid stats-row">
            <Card className="col-7 report-card">
              <CardHead
                eyebrow={`Week of ${formatShortIsoDate(selectedWeek)} – ${formatShortIsoDate(weekEnd)}`}
                icon={<Sparkles size={13} aria-hidden="true" />}
                title="Weekly report"
                action={
                  report && !generatingWeek ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void generateReport(selectedWeek)}
                      disabled={generatingWeek !== null}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      Regenerate
                    </Button>
                  ) : undefined
                }
              />

              <div className="week-picker" role="tablist" aria-label="Choose a week">
                {weekOptions.map((wk) => {
                  const saved = reportsByWeek.has(wk);
                  const label = wk === monday ? "This week" : formatShortIsoDate(wk);
                  return (
                    <button
                      key={wk}
                      type="button"
                      role="tab"
                      aria-selected={selectedWeek === wk}
                      className={`week-pick ${selectedWeek === wk ? "is-active" : ""}`.trim()}
                      onClick={() => setSelectedWeek(wk)}
                    >
                      {label}
                      {saved && <span className="week-pick__dot" aria-label="report saved" />}
                    </button>
                  );
                })}
              </div>

              {generatingWeek === selectedWeek ? (
                <div className="plan-loading" role="status" aria-live="polite">
                  <span className="plan-loading__icon" aria-hidden="true">
                    <Spinner size={18} />
                  </span>
                  <div>
                    <p className="plan-loading__title">Zaza is writing your weekly report…</p>
                    <p className="plan-loading__text">
                      Reading your missions, check-ins, reschedules and XP for this week.
                    </p>
                  </div>
                </div>
              ) : reportError?.week === selectedWeek ? (
                <div>
                  <PlanErrorBox
                    title="Zaza could not write this report."
                    message={reportError.text}
                    onRetry={() => void generateReport(selectedWeek)}
                  />
                  {report && <ReportBody report={report} />}
                </div>
              ) : report ? (
                <ReportBody report={report} />
              ) : (
                <EmptyState
                  compact
                  icon={Sparkles}
                  title="No report for this week yet."
                  description="Zaza can read this week's missions, check-ins, reschedules and XP, then write an honest report with achievements, missed goals, patterns and next steps."
                  action={
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void generateReport(selectedWeek)}
                      disabled={generatingWeek !== null}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      Generate weekly report
                    </Button>
                  }
                />
              )}
            </Card>

            <Card tone="stone" className="col-5 xp-card">
              <CardHead
                eyebrow="Rewards"
                icon={<Award size={13} aria-hidden="true" />}
                title="Level & XP"
              />
              <div className="xp-summary">
                <p className="xp-level">Level {level}</p>
                <p className="xp-total">{xp} XP total</p>
              </div>
              <div
                className="xp-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={levelPercent}
                aria-label={`Progress to Level ${level + 1}`}
              >
                <span style={{ width: `${levelPercent}%` }} />
              </div>
              <p className="xp-next">
                {nextLevelXp - xp} XP to Level {level + 1} ({nextLevelXp} XP needed in total)
              </p>
              <p className="xp-explain">
                How XP works: a completed mission gives 10 XP plus 2 XP for each difficulty level above 1.
                Milestones give their bonus once. Level L starts at 100 × (L − 1)² XP.
              </p>
              {xpEvents.length > 0 ? (
                <ul className="xp-list" aria-label="Recent XP">
                  {xpEvents.slice(0, 6).map((ev) => (
                    <li key={ev.id}>
                      <span className="xp-list__label">{xpReason(ev.reason)}</span>
                      <span className="xp-list__meta">
                        {formatShortIsoDate(localIsoOf(ev.created_at) || today)}
                      </span>
                      <strong className="xp-list__amount">{ev.amount > 0 ? `+${ev.amount}` : ev.amount}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="card__note">Complete a mission to earn your first XP.</p>
              )}
            </Card>
          </div>

          {/* ---------- Milestones + Personal bests ---------- */}
          <div className="dash-grid stats-row">
            <Card className="col-7">
              <CardHead
                eyebrow="Milestones"
                icon={<Trophy size={13} aria-hidden="true" />}
                title="Achievements"
              />
              {achievements.length === 0 ? (
                <p className="card__note">Milestones will appear here once they are available.</p>
              ) : (
                <div className="milestone-grid">
                  {achievements.map((a) => {
                    const Icon = MILESTONE_ICONS[a.code] ?? Award;
                    const prog = milestoneProgress[a.code];
                    const percent = prog && prog.need > 0 ? Math.round((prog.have / prog.need) * 100) : 0;
                    return (
                      <div
                        key={a.id}
                        className={`milestone ${a.unlocked ? "is-unlocked" : "is-locked"}`.trim()}
                      >
                        <span className="milestone__icon" aria-hidden="true">
                          <Icon size={18} strokeWidth={1.6} />
                        </span>
                        <div className="milestone__body">
                          <p className="milestone__title">{a.title}</p>
                          <p className="milestone__desc">{a.description}</p>
                          {a.unlocked ? (
                            <p className="milestone__meta milestone__meta--done">
                              Unlocked{a.unlocked_at ? ` · ${formatStamp(a.unlocked_at)}` : ""} · +{a.xp_reward} XP
                            </p>
                          ) : (
                            <>
                              <p className="milestone__meta">
                                {prog
                                  ? prog.unit
                                    ? `${prog.have}/${prog.need} ${prog.unit}`
                                    : `${prog.have}/${prog.need}`
                                  : "Locked"}{" "}
                                · +{a.xp_reward} XP
                              </p>
                              <div className="milestone__bar" aria-hidden="true">
                                <span style={{ width: `${Math.min(100, percent)}%` }} />
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card className="col-5">
              <CardHead
                eyebrow="Personal bests"
                icon={<Flame size={13} aria-hidden="true" />}
                title="Your records"
              />
              <div className="best-grid">
                <div className="best-item">
                  <span className="best-item__label">Best day</span>
                  <strong className="best-item__value">
                    {bests.bestDay ? `${bests.bestDay.count} mission${bests.bestDay.count === 1 ? "" : "s"}` : "—"}
                  </strong>
                  <span className="best-item__meta">
                    {bests.bestDay ? formatShortIsoDate(bests.bestDay.date) : "Complete a mission to set one."}
                  </span>
                </div>
                <div className="best-item">
                  <span className="best-item__label">Best week</span>
                  <strong className="best-item__value">
                    {bests.bestWeek ? `${bests.bestWeek.count} mission${bests.bestWeek.count === 1 ? "" : "s"}` : "—"}
                  </strong>
                  <span className="best-item__meta">
                    {bests.bestWeek ? `Week of ${formatShortIsoDate(bests.bestWeek.start)}` : "No finished missions yet."}
                  </span>
                </div>
                <div className="best-item">
                  <span className="best-item__label">Longest streak</span>
                  <strong className="best-item__value">
                    {longestStreak} {longestStreak === 1 ? "day" : "days"}
                  </strong>
                  <span className="best-item__meta">Consecutive daily check-ins.</span>
                </div>
                <div className="best-item">
                  <span className="best-item__label">Total completed</span>
                  <strong className="best-item__value">{completedTotal}</strong>
                  <span className="best-item__meta">
                    {stats && stats.missions_skipped > 0 ? `${stats.missions_skipped} skipped so far.` : "Missions finished all time."}
                  </span>
                </div>
              </div>
            </Card>
          </div>

          {/* ---------- Weekly rhythm + Zaza insights ---------- */}
          <div className="dash-grid stats-row">
            <Card className="col-7">
              <CardHead
                eyebrow={formatMonthYear(now)}
                icon={<TrendingUp size={13} aria-hidden="true" />}
                title="Weekly rhythm"
              />
              <WeeklyBars labels={DAY_LABELS} values={week.values} todayIndex={todayIndex} tall />
              <p className="card__note">
                {week.total === 0
                  ? "No missions yet this week. Complete a mission to draw the first bar."
                  : week.completed === week.total
                    ? "Every mission this week is done. Beautiful rhythm."
                    : `${week.completed} of ${week.total} missions completed this week.`}
              </p>
            </Card>

            <Card tone="stone" className="col-5 insights-card">
              <CardHead
                eyebrow="Patterns"
                icon={<Sparkles size={13} aria-hidden="true" />}
                title="Gentle insights"
              />
              {latestFeedback?.ai_feedback ? (
                <div className="insights-body">
                  <p className="insights-quote">“{latestFeedback.ai_feedback.headline}”</p>
                  <p className="insights-meta">
                    From your check-in on {formatShortIsoDate(latestFeedback.entry_date)}
                  </p>
                  {latestFeedback.ai_feedback.patterns.length > 0 ? (
                    <ul className="insights-list">
                      {latestFeedback.ai_feedback.patterns.map((p, i) => (
                        <li key={i}>
                          <Sparkles size={13} aria-hidden="true" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="card__note">
                      No repeating pattern yet. Zaza needs a few more check-ins to spot one.
                    </p>
                  )}
                  <Link to="/checkin" className="text-link">
                    Open check-ins
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={Sparkles}
                  title="Your story is still unwritten."
                  description="After each daily check-in, Zaza writes an honest read of your day, the patterns it sees and the next small step."
                  action={
                    <Link to="/checkin" className="text-link">
                      Start today's check-in
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  }
                />
              )}
            </Card>
          </div>

          {/* ---------- Mood & energy + recent check-ins ---------- */}
          <div className="dash-grid stats-row">
            <Card className="col-7">
              <CardHead
                eyebrow="Mood & energy"
                icon={<TrendingUp size={13} aria-hidden="true" />}
                title="How your days have felt"
              />
              <MoodTrendChart items={checkins} />
            </Card>

            <Card className="col-5">
              <CardHead
                eyebrow="History"
                icon={<Sparkles size={13} aria-hidden="true" />}
                title="Recent check-ins"
                action={
                  <Link to="/checkin" className="text-link">
                    All
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                }
              />
              {checkins.length === 0 ? (
                <EmptyState
                  compact
                  icon={Sparkles}
                  title="No check-ins yet."
                  description="Your daily reports and Zaza's feedback will be saved here."
                />
              ) : (
                <div className="history-list">
                  {checkins.slice(0, 5).map((c) => (
                    <Link key={c.id} to="/checkin" className="history-item history-item--link">
                      <span className="history-item__top">
                        <span className="history-item__date">
                          {c.entry_date === today ? "Today" : formatShortIsoDate(c.entry_date)}
                        </span>
                        <span className="history-item__scores">
                          Mood {c.mood ?? "—"} · Energy {c.energy ?? "—"}
                        </span>
                      </span>
                      <span className="history-item__win">
                        {c.win ? clipText(c.win, 80) : "No completion written"}
                      </span>
                      <span className="history-item__meta">
                        {c.ai_feedback ? (
                          <span className="history-item__tag">
                            <Sparkles size={11} aria-hidden="true" />
                            {MISS_TYPE_LABELS[c.ai_feedback.miss_analysis.type] ?? "Feedback ready"}
                          </span>
                        ) : (
                          <span className="history-item__pending">No Zaza feedback yet</span>
                        )}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Weekly report body ---------- */

function ReportList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section className="feedback__section" aria-label={title}>
      <h3 className="feedback__section-title">{title}</h3>
      <ul className="feedback__list">
        {items.map((item, i) => (
          <li key={i}>
            <Sparkles size={15} aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReportBody({ report }: { report: WeeklyReportRow }) {
  const highlights = stringList(report.highlights);
  const missedGoals = stringList(report.missed_goals);
  const patterns = stringList(report.patterns);
  const challenges = stringList(report.challenges);
  const areas = stringList(report.areas_to_improve);
  const suggestions = stringList(report.suggestions);

  const chips: { label: string; value: string }[] = [
    { label: "Planned", value: String(report.missions_planned) },
    { label: "Completed", value: String(report.missions_completed) },
    { label: "Rate", value: report.completion_rate != null ? `${Math.round(Number(report.completion_rate))}%` : "—" },
    { label: "Skipped", value: String(report.missions_skipped ?? 0) },
    { label: "Missed", value: String(report.missions_missed ?? 0) },
    { label: "Rescheduled", value: String(report.missions_rescheduled ?? 0) },
    { label: "Check-ins", value: String(report.checkins_count) },
    { label: "XP earned", value: String(report.xp_earned) },
  ];

  return (
    <div className="report">
      <div className="report-stats">
        {chips.map((c) => (
          <div key={c.label} className="report-stat">
            <strong>{c.value}</strong>
            <span>{c.label}</span>
          </div>
        ))}
      </div>

      {report.avg_mood != null || report.avg_energy != null ? (
        <p className="report-averages">
          Average mood {report.avg_mood != null ? `${report.avg_mood}/10` : "—"} · Average energy{" "}
          {report.avg_energy != null ? `${report.avg_energy}/10` : "—"}
        </p>
      ) : null}

      <p className="report-summary">{report.summary}</p>

      {report.consistency && (
        <div className="report-consistency">
          <span className="report-label">Consistency</span>
          <p>{report.consistency}</p>
        </div>
      )}

      <ReportList title="Achievements" items={highlights} />
      <ReportList title="Missed goals" items={missedGoals} />
      <ReportList title="Patterns" items={patterns} />
      <ReportList title="Obstacles" items={challenges} />
      <ReportList title="Areas to improve" items={areas} />
      <ReportList title="Next week" items={suggestions} />

      <div className="feedback__foot">
        <span className="plan-foot">
          Written by Zaza (DeepSeek){report.model ? ` · ${report.model}` : ""} · Saved{" "}
          {formatStamp(report.updated_at || report.created_at)}
        </span>
      </div>
    </div>
  );
}
