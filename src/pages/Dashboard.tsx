import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUp,
  CalendarDays,
  Check,
  Compass,
  Flame,
  Sparkles,
  Sun,
  Target,
} from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardHead } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { DoodleNote, PageDoodles } from "../components/Doodles";
import { ZazaBuddy } from "../components/ZazaBuddy";
import { GeneratePlanButton } from "../components/GeneratePlanButton";
import { CATEGORY_LABELS, MissionCard } from "../components/MissionCard";
import { ADAPTATION_LABELS, MissionSkeleton, PlanErrorBox, PlanLoading } from "../components/PlanStates";
import { ProgressRing } from "../components/ProgressRing";
import { WeeklyBars } from "../components/WeeklyBars";
import { COMPANION_NAME } from "../data/navigation";
import { useMissionPlanner } from "../hooks/useMissionPlanner";
import { useAuth } from "../lib/auth";
import { getCheckinByDate } from "../lib/db";
import type { CheckinRow } from "../lib/database.types";
import {
  formatFullDate,
  formatMonthYear,
  formatShortIsoDate,
  formatShortMonth,
  getGreeting,
  getMondayFirstIndex,
  getWeekNumber,
} from "../lib/utils";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PROMPTS = ["Plan my morning", "Set a weekly goal", "Reflect on today"];

export function DashboardPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [question, setQuestion] = useState("");

  const now = useMemo(() => new Date(), []);
  const name = (profile?.nickname ?? "").trim();
  const greeting = getGreeting(now);
  const week = getWeekNumber(now);
  const todayIndex = getMondayFirstIndex(now);

  const {
    today,
    all,
    stats,
    loading,
    generating,
    loadError,
    planError,
    adaptation,
    xpNotice,
    todayMissions,
    openToday,
    pendingMissions,
    upcomingMissions,
    todayTotal,
    todayCompleted,
    todayPercent,
    weekProgress,
    generatePlan,
    refresh,
    retryLoad,
    awardXp,
  } = useMissionPlanner();

  const [todayCheckin, setTodayCheckin] = useState<CheckinRow | null>(null);
  useEffect(() => {
    let active = true;
    getCheckinByDate(today)
      .then((row) => {
        if (active) setTodayCheckin(row);
      })
      .catch(() => {
        // The check-in card simply keeps its default call to action.
      });
    return () => {
      active = false;
    };
  }, [today]);

  const openIds = useMemo(() => new Set(openToday.map((m) => m.id)), [openToday]);
  const closedToday = useMemo(() => todayMissions.filter((m) => !openIds.has(m.id)), [todayMissions, openIds]);
  const priorities = useMemo(
    () => [...pendingMissions.slice(0, 3), ...upcomingMissions.slice(0, Math.max(0, 3 - pendingMissions.length))],
    [pendingMissions, upcomingMissions],
  );
  const streak = stats?.current_streak ?? 0;
  const totalXp = stats?.xp ?? 0;

  const progressNote = loading
    ? "Checking your day…"
    : todayTotal === 0
      ? "Generate today's plan to start your rhythm."
      : todayCompleted === todayTotal
        ? "Today's plan is complete. Rest is part of the work."
        : `${todayTotal - todayCompleted} mission${todayTotal - todayCompleted === 1 ? "" : "s"} left today. Small steps count.`;

  const weeklyNote = loading
    ? "Loading your week…"
    : weekProgress.weekTotal === 0
      ? "No missions yet this week. Your first bar is one small plan away."
      : weekProgress.weekCompleted === weekProgress.weekTotal
        ? "Every mission this week is done. Beautiful rhythm."
        : `${weekProgress.weekCompleted} of ${weekProgress.weekTotal} missions completed this week.`;

  const askCompanion = (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    navigate(q ? `/companion?q=${encodeURIComponent(q)}` : "/companion");
  };

  return (
    <div className="page">
      <PageDoodles variant="dashboard" />
      {/* ---------- Greeting ---------- */}
      <section className="hero">
        <div className="hero__copy">
          <p className="eyebrow">
            <CalendarDays size={14} aria-hidden="true" />
            {formatFullDate(now)}
          </p>
          <h1 className="hero__title">
            {greeting}
            {name ? (
              <>
                , <em>{name}</em>
              </>
            ) : null}
            .
          </h1>
          <p className="hero__desc">
            {name
              ? "Your day is ready when you are. Pick one small promise, and let's keep it together."
              : "Welcome to your space. Tell Zaza what you are working toward, and let's make today count."}
          </p>
          <div className="hero__actions">
            <Button to="/checkin" variant="primary">
              <Sun size={17} aria-hidden="true" />
              {todayCheckin ? "Review daily check-in" : "Start daily check-in"}
            </Button>
            <Button to="/companion" variant="ghost">
              <Sparkles size={17} aria-hidden="true" />
              Talk to {COMPANION_NAME}
            </Button>
          </div>
          <DoodleNote icon="sunflower" className="hero__note">
            one gentle step at a time
          </DoodleNote>
        </div>

        <div className="dateline" aria-hidden="true">
          <span className="dateline__kicker">{formatShortMonth(now)}</span>
          <span className="dateline__day">{now.getDate()}</span>
          <span className="dateline__rule" />
          <span className="dateline__meta">{formatMonthYear(now)}</span>
          <span className="dateline__meta">Week {week} of 52</span>
        </div>
      </section>

      <div className="dash-grid">
        <ZazaBuddy
          loading={loading}
          streak={streak}
          todayTotal={todayTotal}
          todayCompleted={todayCompleted}
          pendingCount={pendingMissions.length}
        />

        {/* ---------- Today's missions ---------- */}
        <Card className="col-7 missions-card">
          <CardHead
            eyebrow="Today"
            icon={<Target size={13} aria-hidden="true" />}
            title="Today's missions"
            action={
              <GeneratePlanButton
                variant="dark"
                size="sm"
                hasOpen={openToday.length > 0}
                generating={generating}
                onGenerate={(replace) => void generatePlan(replace)}
                label={todayMissions.length === 0 ? "Generate plan" : "New plan"}
              />
            }
          />

          {loading ? (
            <MissionSkeleton rows={3} />
          ) : loadError && all.length === 0 ? (
            <PlanErrorBox
              title="We could not load your missions."
              message={loadError}
              onRetry={() => void retryLoad()}
            />
          ) : generating && todayMissions.length === 0 ? (
            <div className="plan-panel-inner">
              <PlanLoading />
              <MissionSkeleton rows={3} />
            </div>
          ) : planError && todayMissions.length === 0 ? (
            <PlanErrorBox message={planError} onRetry={() => void generatePlan(true)} />
          ) : todayMissions.length === 0 ? (
            <EmptyState
              icon={Target}
              title="A clear page for today."
              description="Zaza can build a short plan from your goals, check-ins and energy. Ask for a fresh plan when you are ready."
              action={
                <GeneratePlanButton
                  hasOpen={false}
                  generating={generating}
                  onGenerate={(replace) => void generatePlan(replace)}
                  label="Generate today's plan"
                />
              }
            />
          ) : (
            <>
              {adaptation && (
                <p className="plan-note">
                  <Sparkles size={15} aria-hidden="true" />
                  <span>
                    <strong>{ADAPTATION_LABELS[adaptation.mode]}:</strong> {adaptation.reason}
                  </span>
                </p>
              )}
              {planError && <PlanErrorBox compact message={planError} onRetry={() => void generatePlan(true)} />}
              {xpNotice && (
                <p className="xp-flash" role="status">
                  <Sparkles size={14} aria-hidden="true" />
                  {xpNotice}
                </p>
              )}
              <div className="mission-list">
                {openToday.map((mission) => (
                  <MissionCard
                    key={mission.id}
                    mission={mission}
                    onChanged={refresh}
                    onXp={awardXp}
                    zazaContext={{
                      todayTotal,
                      todayCompleted,
                      openToday: openToday.length,
                      pendingCount: pendingMissions.length,
                      streak,
                      longestStreak: stats?.longest_streak ?? 0,
                      missionsCompleted: stats?.missions_completed ?? 0,
                      missionsSkipped: stats?.missions_skipped ?? 0,
                    }}
                  />
                ))}
              </div>
              {closedToday.length > 0 && (
                <>
                  <p className="mission-group__label">Done or skipped today</p>
                  <div className="mission-list">
                    {closedToday.map((mission) => (
                      <MissionCard
                        key={mission.id}
                        mission={mission}
                        onChanged={refresh}
                        onXp={awardXp}
                        zazaContext={{
                          todayTotal,
                          todayCompleted,
                          openToday: openToday.length,
                          pendingCount: pendingMissions.length,
                          streak,
                          longestStreak: stats?.longest_streak ?? 0,
                          missionsCompleted: stats?.missions_completed ?? 0,
                          missionsSkipped: stats?.missions_skipped ?? 0,
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
              <p className="plan-foot">
                Plan for {formatShortIsoDate(today)} · saved to your account
              </p>
            </>
          )}
        </Card>

        {/* ---------- Daily completion ---------- */}
        <Card className="col-5 progress-card">
          <CardHead
            eyebrow="Daily progress"
            icon={<Check size={13} aria-hidden="true" />}
            title="Today's completion"
          />
          <ProgressRing value={todayPercent} />
          <div className="stat-list">
            <div className="stat-row">
              <span>Missions completed</span>
              <strong>
                {todayCompleted} of {todayTotal}
              </strong>
            </div>
            <div className="stat-row">
              <span>Current streak</span>
              <strong className="stat-row__icon">
                <Flame size={15} aria-hidden="true" />
                {streak} {streak === 1 ? "day" : "days"}
              </strong>
            </div>
            <div className="stat-row">
              <span>Total XP</span>
              <strong>{totalXp} XP</strong>
            </div>
          </div>
          <p className="card__note">{progressNote}</p>
        </Card>

        {/* ---------- AI companion intro ---------- */}
        <Card tone="olive" className="col-7 companion-card">
          <span className="orb orb--a" aria-hidden="true" />
          <div className="companion-card__top">
            <span className="glyph" aria-hidden="true">
              <Sparkles size={22} strokeWidth={1.5} />
            </span>
            <div>
              <p className="card__eyebrow">Your AI companion</p>
              <h2 className="card__title">
                Meet {COMPANION_NAME}, your <em>gentle</em> nudge.
              </h2>
            </div>
          </div>
          <p className="companion-card__text">
            {COMPANION_NAME} remembers what matters to you, turns big ambitions into small daily
            moves, and asks the questions nobody else will.
          </p>
          <div className="chips">
            {PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                className="chip"
                onClick={() => navigate(`/companion?q=${encodeURIComponent(p)}`)}
              >
                {p}
              </button>
            ))}
          </div>
          <form className="ask" onSubmit={askCompanion}>
            <label className="sr-only" htmlFor="ask-sage">
              Ask {COMPANION_NAME} anything
            </label>
            <input
              id="ask-sage"
              className="ask__input"
              placeholder={`Ask ${COMPANION_NAME} anything…`}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              autoComplete="off"
            />
            <button type="submit" className="ask__btn" aria-label={`Send to ${COMPANION_NAME}`}>
              <ArrowUp size={18} aria-hidden="true" />
            </button>
          </form>
        </Card>

        {/* ---------- Daily check-in ---------- */}
        <Card tone="stone" className="col-5 checkin-card">
          <p className="card__eyebrow">Daily check-in</p>
          {todayCheckin ? (
            <>
              <h2 className="card__title">
                Today's check-in is <em>done.</em>
              </h2>
              <p className="checkin-quote">
                {todayCheckin.ai_feedback?.headline ??
                  "Your answers are saved. Zaza's feedback is not ready yet."}
              </p>
              <div className="checkin-summary">
                <span className="checkin-pill">Mood {todayCheckin.mood ?? "—"}/10</span>
                <span className="checkin-pill">Energy {todayCheckin.energy ?? "—"}/10</span>
              </div>
              <Button to="/checkin" variant="dark">
                {todayCheckin.ai_feedback ? "Review Zaza's feedback" : "Open today's check-in"}
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              <h2 className="card__title">
                A minute to <em>close the day.</em>
              </h2>
              <ol className="steps">
                <li>
                  <span>01</span>What got done, and what slipped.
                </li>
                <li>
                  <span>02</span>Why it slipped, and your energy.
                </li>
                <li>
                  <span>03</span>An honest reply from Zaza, saved.
                </li>
              </ol>
              <Button to="/checkin" variant="dark">
                Start check-in
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </>
          )}
        </Card>

        {/* ---------- Weekly progress preview ---------- */}
        <Card className="col-7 weekly-card">
          <CardHead
            eyebrow={`Week ${week}`}
            icon={<CalendarDays size={13} aria-hidden="true" />}
            title="Weekly rhythm"
            action={
              <Link className="text-link" to="/progress">
                Full progress
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            }
          />
          <WeeklyBars labels={DAY_LABELS} values={weekProgress.values} todayIndex={todayIndex} />
          <p className="card__note">{weeklyNote}</p>
        </Card>

        {/* ---------- Upcoming priorities ---------- */}
        <Card className="col-5 upcoming-card">
          <CardHead
            eyebrow="Ahead"
            icon={<Compass size={13} aria-hidden="true" />}
            title="Upcoming priorities"
          />
          {loading ? (
            <MissionSkeleton rows={2} />
          ) : priorities.length === 0 ? (
            <EmptyState
              compact
              icon={Compass}
              title="Nothing on the horizon yet."
              description="Missions you skip or move for later days wait here, so nothing gets lost."
              action={
                <Link to="/missions" className="text-link">
                  Explore missions
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              }
            />
          ) : (
            <ul className="priority-list">
              {priorities.map((mission) => {
                const overdue = mission.mission_date < today;
                return (
                  <li key={mission.id}>
                    <Link to="/missions" className="priority-item">
                      <span className="priority-item__top">
                        <span
                          className={`priority-dot priority-dot--${mission.priority}`}
                          aria-hidden="true"
                        />
                        <span className="priority-item__title">{mission.title}</span>
                      </span>
                      <span className="priority-item__meta">
                        {overdue ? `Pending · from ${formatShortIsoDate(mission.mission_date)}` : formatShortIsoDate(mission.mission_date)}
                        {" · "}
                        {CATEGORY_LABELS[mission.category] ?? "General"}
                        {mission.estimated_minutes ? ` · ${mission.estimated_minutes} min` : ""}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
