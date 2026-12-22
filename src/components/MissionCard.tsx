import { useState, type FormEvent } from "react";
import { CalendarClock, Check, Clock, Flag, SkipForward, Sparkles } from "lucide-react";
import type { GoalCategory, MissionPriority, MissionRow } from "../lib/database.types";
import { completeMission, rescheduleMission, skipMission } from "../lib/db";
import { addDaysToIso, formatShortIsoDate, todayLocalIso } from "../lib/utils";
import { announceMissionAction, type ZazaProgressContext } from "../lib/zaza";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

export const CATEGORY_LABELS: Record<GoalCategory, string> = {
  academics: "Academics",
  career: "Career",
  financial: "Financial",
  fitness: "Fitness",
  personal: "Personal",
  relationships: "Relationships",
  creativity: "Creativity",
  travel: "Travel",
  custom: "General",
};

const PRIORITY_LABELS: Record<MissionPriority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

/** Same formula as public.complete_mission: 10 XP + 2 per difficulty level above 1. */
export function missionXp(difficulty: number | null | undefined): number {
  return 10 + (Math.max(1, difficulty ?? 1) - 1) * 2;
}

function isOpen(mission: MissionRow): boolean {
  return mission.status === "planned" || mission.status === "in_progress" || mission.status === "rescheduled";
}

type Panel = null | "skip" | "reschedule";
type Busy = null | "complete" | "skip" | "reschedule";

type MissionCardProps = {
  mission: MissionRow;
  /** Show the mission date on the card (used for pending, upcoming and history lists). */
  showDate?: boolean;
  onChanged: () => void | Promise<void>;
  onXp?: (amount: number) => void;
  /** Progress context used for immediate Zaza reactions. */
  zazaContext?: ZazaProgressContext;
};

export function MissionCard({ mission, showDate = false, onChanged, onXp, zazaContext }: MissionCardProps) {
  const context: ZazaProgressContext = zazaContext ?? {
    todayTotal: 0,
    todayCompleted: 0,
    openToday: 0,
    pendingCount: 0,
    streak: 0,
    longestStreak: 0,
    missionsCompleted: 0,
    missionsSkipped: 0,
  };
  const today = todayLocalIso();
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [newDate, setNewDate] = useState(() => addDaysToIso(today, 1));

  const open = isOpen(mission);
  const completed = mission.status === "completed";
  const skipped = mission.status === "skipped";
  const difficulty = Math.min(5, Math.max(1, mission.difficulty ?? 1));
  const category = CATEGORY_LABELS[mission.category] ?? "General";
  const priority = PRIORITY_LABELS[mission.priority] ?? "Medium";
  const xp = missionXp(mission.difficulty);
  const isOverdue = mission.mission_date < today;

  const closePanel = () => {
    if (busy) return;
    setPanel(null);
    setError(null);
  };

  const handleComplete = async () => {
    setBusy("complete");
    setError(null);
    try {
      await completeMission(mission.id);
      announceMissionAction({
        action: "completed",
        missionId: mission.id,
        title: mission.title,
        xp,
        difficulty: mission.difficulty,
        missionDate: mission.mission_date,
        context,
      });
      onXp?.(xp);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete the mission. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const handleSkip = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setError("Tell Zaza why you are skipping. A short reason is enough.");
      return;
    }
    setBusy("skip");
    setError(null);
    try {
      await skipMission(mission.id, trimmed);
      announceMissionAction({
        action: "skipped",
        missionId: mission.id,
        title: mission.title,
        missionDate: mission.mission_date,
        reason: trimmed,
        context,
      });
      setReason("");
      setPanel(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not skip the mission. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const handleReschedule = async (event: FormEvent) => {
    event.preventDefault();
    if (!newDate || newDate < today) {
      setError("Choose today or a later date.");
      return;
    }
    setBusy("reschedule");
    setError(null);
    try {
      await rescheduleMission(mission.id, newDate, reason.trim() || undefined);
      announceMissionAction({
        action: "rescheduled",
        missionId: mission.id,
        title: mission.title,
        missionDate: mission.mission_date,
        newDate,
        reason: reason.trim() || undefined,
        context,
      });
      setReason("");
      setPanel(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not move the mission. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className={`mission ${open ? "" : "mission--closed"}`.trim()}>
      <div className="mission__main">
        <div className="mission__tags">
          <span className={`mission-tag mission-tag--${mission.category}`}>{category}</span>
          <span className={`mission-priority mission-priority--${mission.priority}`}>
            <Flag size={11} aria-hidden="true" />
            {priority}
          </span>
          {completed && (
            <span className="mission-status mission-status--done">
              <Check size={12} aria-hidden="true" />
              Completed
            </span>
          )}
          {skipped && <span className="mission-status mission-status--skipped">Skipped</span>}
          {showDate && (
            <span className={`mission-date ${isOverdue && open ? "mission-date--late" : ""}`.trim()}>
              {isOverdue && open ? "From " : ""}
              {formatShortIsoDate(mission.mission_date)}
            </span>
          )}
        </div>

        <h3 className="mission__title">{mission.title}</h3>
        {mission.description && <p className="mission__desc">{mission.description}</p>}
        {mission.completion_criteria && (
          <p className="mission__criteria">
            <span>Done when</span> {mission.completion_criteria}
          </p>
        )}

        <div className="mission__meta">
          <span className="mission__meta-item">
            <Clock size={13} aria-hidden="true" />
            {mission.estimated_minutes ?? 20} min
          </span>
          <span className="mission__diff" aria-label={`Difficulty ${difficulty} of 5`}>
            <span className="mission__diff-label">Difficulty</span>
            {Array.from({ length: 5 }).map((_, i) => (
              <i key={i} className={i < difficulty ? "is-on" : ""} aria-hidden="true" />
            ))}
          </span>
          {open && (
            <span className="mission__xp">
              <Sparkles size={13} aria-hidden="true" />
              +{xp} XP
            </span>
          )}
        </div>
      </div>

      {open && (
        <div className="mission__actions">
          {panel === null && (
            <div className="mission__buttons">
              <Button variant="primary" size="sm" onClick={handleComplete} disabled={busy !== null}>
                {busy === "complete" ? <Spinner size={14} light /> : <Check size={15} aria-hidden="true" />}
                Complete
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="mission__soft"
                onClick={() => {
                  setPanel("skip");
                  setError(null);
                }}
                disabled={busy !== null}
              >
                <SkipForward size={14} aria-hidden="true" />
                Skip
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="mission__soft"
                onClick={() => {
                  setPanel("reschedule");
                  setReason("");
                  setNewDate(addDaysToIso(today, 1));
                  setError(null);
                }}
                disabled={busy !== null}
              >
                <CalendarClock size={14} aria-hidden="true" />
                Reschedule
              </Button>
            </div>
          )}

          {panel === "skip" && (
            <form className="mission__panel" onSubmit={handleSkip}>
              <label className="mission__panel-label" htmlFor={`skip-reason-${mission.id}`}>
                Why are you skipping?
              </label>
              <div className="mission__panel-row">
                <input
                  id={`skip-reason-${mission.id}`}
                  className="mission-input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Low energy today"
                  maxLength={200}
                  autoFocus
                  disabled={busy !== null}
                />
                <Button variant="dark" size="sm" type="submit" disabled={busy !== null || !reason.trim()}>
                  {busy === "skip" ? <Spinner size={14} light /> : "Skip mission"}
                </Button>
                <Button variant="ghost" size="sm" type="button" onClick={closePanel} disabled={busy !== null}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {panel === "reschedule" && (
            <form className="mission__panel" onSubmit={handleReschedule}>
              <label className="mission__panel-label" htmlFor={`move-date-${mission.id}`}>
                Move this mission to
              </label>
              <div className="mission__panel-row">
                <input
                  id={`move-date-${mission.id}`}
                  type="date"
                  className="mission-input mission-input--date"
                  value={newDate}
                  min={today}
                  max={addDaysToIso(today, 60)}
                  onChange={(e) => setNewDate(e.target.value)}
                  disabled={busy !== null}
                />
                <Button variant="dark" size="sm" type="submit" disabled={busy !== null}>
                  {busy === "reschedule" ? <Spinner size={14} light /> : "Move mission"}
                </Button>
                <Button variant="ghost" size="sm" type="button" onClick={closePanel} disabled={busy !== null}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {error && (
            <p className="mission__error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
