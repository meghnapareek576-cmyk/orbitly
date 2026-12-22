import { useMemo, useState } from "react";
import { Feather, Moon, Sparkles, Sun, Target } from "lucide-react";
import { Card } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { DoodleNote, PageDoodles } from "../components/Doodles";
import { GeneratePlanButton } from "../components/GeneratePlanButton";
import { MissionCard } from "../components/MissionCard";
import { ADAPTATION_LABELS, MissionSkeleton, PlanErrorBox, PlanLoading } from "../components/PlanStates";
import { PageHeader } from "../components/PageHeader";
import { useMissionPlanner } from "../hooks/useMissionPlanner";

const FILTERS = ["Today", "Pending", "Upcoming", "Completed", "All"] as const;
type Filter = (typeof FILTERS)[number];

const FILTER_COPY: Record<Filter, { title: string; description: string }> = {
  Today: {
    title: "Nothing planned for today yet.",
    description: "Let Zaza build a fresh plan from your goals, check-ins and energy. You can skip or move anything.",
  },
  Pending: {
    title: "Nothing pending.",
    description: "Unfinished missions from earlier days wait here, so you can finish, skip or move them.",
  },
  Upcoming: {
    title: "Nothing planned ahead.",
    description: "Missions you reschedule for later days will wait for you here.",
  },
  Completed: {
    title: "No finishes to celebrate yet.",
    description: "Every mission you complete will be kept here as proof of your follow-through.",
  },
  All: {
    title: "Your missions will live here.",
    description: "Generate your first plan and every mission you finish, skip or move will appear here.",
  },
};

const IDEAS = [
  { icon: Sun, title: "Morning movement", meta: "20 minutes · every weekday" },
  { icon: Feather, title: "Deep work block", meta: "One focused hour · no phone" },
  { icon: Moon, title: "Evening pages", meta: "Three lines · before bed" },
];

export function MissionsPage() {
  const [filter, setFilter] = useState<Filter>("Today");
  const copy = FILTER_COPY[filter];

  const {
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
    completedMissions,
    generatePlan,
    refresh,
    retryLoad,
    awardXp,
  } = useMissionPlanner();

  const openIds = useMemo(() => new Set(openToday.map((m) => m.id)), [openToday]);
  const closedToday = useMemo(() => todayMissions.filter((m) => !openIds.has(m.id)), [todayMissions, openIds]);
  const todayCompletedCount = todayMissions.filter((m) => m.status === "completed").length;

  const counts: Record<Filter, number> = {
    Today: todayMissions.length,
    Pending: pendingMissions.length,
    Upcoming: upcomingMissions.length,
    Completed: completedMissions.length,
    All: all.length,
  };

  const listForFilter = useMemo(() => {
    if (filter === "Pending") return pendingMissions;
    if (filter === "Upcoming") return upcomingMissions;
    if (filter === "Completed") return completedMissions;
    if (filter === "All") return all;
    return [];
  }, [filter, pendingMissions, upcomingMissions, completedMissions, all]);

  const emptyAction =
    filter === "All" || filter === "Completed" || filter === "Pending" ? (
      <GeneratePlanButton
        hasOpen={openToday.length > 0}
        generating={generating}
        onGenerate={(replace) => void generatePlan(replace)}
        label="Generate a fresh plan"
      />
    ) : undefined;

  return (
    <div className="page">
      <PageDoodles variant="missions" />
      <PageHeader
        eyebrow="My Missions"
        title={
          <>
            Promises worth <em>keeping.</em>
          </>
        }
        description="Zaza builds a fresh plan each day from your goals, check-ins and energy. Finish, skip or move missions, and everything is saved to your account."
        actions={
          <div className="head-action">
            <GeneratePlanButton
              hasOpen={openToday.length > 0}
              generating={generating}
              onGenerate={(replace) => void generatePlan(replace)}
              label={todayMissions.length === 0 ? "Generate plan" : "New plan"}
            />
          </div>
        }
      />

      <div className="page-flourish">
        <DoodleNote icon="star">progress, not perfection</DoodleNote>
      </div>

      <div className="filter-tabs" role="tablist" aria-label="Filter missions">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            className={`tab ${filter === f ? "is-active" : ""}`.trim()}
            onClick={() => setFilter(f)}
          >
            {f}
            <span className="tab__count">{counts[f]}</span>
          </button>
        ))}
      </div>

      {!loading && !(loadError && all.length === 0) && adaptation && (
        <p className="plan-note">
          <Sparkles size={15} aria-hidden="true" />
          <span>
            <strong>{ADAPTATION_LABELS[adaptation.mode]}:</strong> {adaptation.reason}
          </span>
        </p>
      )}

      {xpNotice && (
        <p className="xp-flash" role="status">
          <Sparkles size={14} aria-hidden="true" />
          {xpNotice}
        </p>
      )}

      {loading ? (
        <div className="plan-panel-card">
          <MissionSkeleton rows={4} />
        </div>
      ) : loadError && all.length === 0 ? (
        <div className="plan-panel-card">
          <PlanErrorBox
            title="We could not load your missions."
            message={loadError}
            onRetry={() => void retryLoad()}
          />
        </div>
      ) : (
        <>
          {loadError && <PlanErrorBox compact title="We could not refresh your missions." message={loadError} onRetry={() => void refresh()} />}

          {filter === "Today" ? (
            generating && todayMissions.length === 0 ? (
              <div className="plan-panel-card">
                <PlanLoading />
                <MissionSkeleton rows={3} />
              </div>
            ) : planError && todayMissions.length === 0 ? (
              <div className="plan-panel-card">
                <PlanErrorBox message={planError} onRetry={() => void generatePlan(true)} />
              </div>
            ) : todayMissions.length === 0 ? (
              <Card className="missions-empty">
                <EmptyState
                  icon={Target}
                  title={copy.title}
                  description={copy.description}
                  action={
                    <GeneratePlanButton
                      hasOpen={false}
                      generating={generating}
                      onGenerate={(replace) => void generatePlan(replace)}
                      label="Generate today's plan"
                    />
                  }
                />
              </Card>
            ) : (
              <>
                {planError && <PlanErrorBox compact message={planError} onRetry={() => void generatePlan(true)} />}
                <div className="mission-list">
                  {openToday.map((mission) => (
                    <MissionCard
                      key={mission.id}
                      mission={mission}
                      onChanged={refresh}
                      onXp={awardXp}
                      zazaContext={{
                        todayTotal: todayMissions.length,
                        todayCompleted: todayCompletedCount,
                        openToday: openToday.length,
                        pendingCount: pendingMissions.length,
                        streak: stats?.current_streak ?? 0,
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
                            todayTotal: todayMissions.length,
                            todayCompleted: todayCompletedCount,
                            openToday: openToday.length,
                            pendingCount: pendingMissions.length,
                            streak: stats?.current_streak ?? 0,
                            longestStreak: stats?.longest_streak ?? 0,
                            missionsCompleted: stats?.missions_completed ?? 0,
                            missionsSkipped: stats?.missions_skipped ?? 0,
                          }}
                        />
                      ))}
                    </div>
                  </>
                )}
              </>
            )
          ) : listForFilter.length === 0 ? (
            <Card className="missions-empty">
              <EmptyState icon={Target} title={copy.title} description={copy.description} action={emptyAction} />
            </Card>
          ) : (
            <>
              <p className="mission-group__label mission-group__label--first">
                {filter} · {listForFilter.length}
              </p>
              <div className="mission-list">
                {listForFilter.map((mission) => (
                  <MissionCard
                    key={mission.id}
                    mission={mission}
                    showDate
                    onChanged={refresh}
                    onXp={awardXp}
                    zazaContext={{
                      todayTotal: todayMissions.length,
                      todayCompleted: todayCompletedCount,
                      openToday: openToday.length,
                      pendingCount: pendingMissions.length,
                      streak: stats?.current_streak ?? 0,
                      longestStreak: stats?.longest_streak ?? 0,
                      missionsCompleted: stats?.missions_completed ?? 0,
                      missionsSkipped: stats?.missions_skipped ?? 0,
                    }}
                  />
                ))}
              </div>
              {filter === "Pending" && (
                <p className="plan-foot">Open a mission to complete it, skip it with a reason, or move it to today or a later date.</p>
              )}
            </>
          )}
        </>
      )}

      <section className="ideas" aria-labelledby="ideas-title">
        <div className="section-head">
          <p className="eyebrow">Ideas to borrow</p>
          <h2 id="ideas-title" className="section-head__title">
            Not sure where to begin?
          </h2>
        </div>
        <div className="idea-grid">
          {IDEAS.map((idea) => (
            <Card key={idea.title} className="idea-card">
              <span className="idea-card__icon" aria-hidden="true">
                <idea.icon size={20} strokeWidth={1.5} />
              </span>
              <h3 className="idea-card__title">{idea.title}</h3>
              <p className="idea-card__meta">{idea.meta}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
