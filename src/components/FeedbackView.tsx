import { ArrowRight, Check, Clock, Flag, Heart, Sparkles, TrendingUp } from "lucide-react";
import type {
  CheckinFeedback,
  CheckinMissType,
  MissionAdjustmentAction,
} from "../lib/database.types";
import { PERSONALITY_LABELS, type Personality } from "../lib/ai";
import { formatShortIsoDate } from "../lib/utils";

export const MISS_TYPE_LABELS: Record<CheckinMissType, string> = {
  procrastination: "Procrastination",
  genuine_difficulty: "Genuine difficulty",
  mixed: "A mix of both",
  nothing_missed: "Nothing missed",
  unclear: "Not clear yet",
};

export const ADJUSTMENT_LABELS: Record<MissionAdjustmentAction, string> = {
  reschedule: "Move mission",
  reduce: "Make it shorter",
  replace: "Swap for a lighter task",
  cancel: "Drop it for now",
};

function adjustmentSummary(feedback: CheckinFeedback, index: number): string {
  const a = feedback.mission_adjustments[index];
  if (!a) return "";
  if (a.action === "reschedule" && a.suggested_date) {
    return `Move to ${formatShortIsoDate(a.suggested_date)}`;
  }
  if (a.action === "reduce" && a.suggested_minutes) {
    return `Shorten to ${a.suggested_minutes} min`;
  }
  return ADJUSTMENT_LABELS[a.action];
}

/** Shows Zaza's structured feedback for one daily check-in. */
export function FeedbackView({
  feedback,
  personality,
}: {
  feedback: CheckinFeedback;
  personality?: Personality;
}) {
  const miss = feedback.miss_analysis;

  return (
    <div className="feedback">
      <div className="feedback__head">
        <p className="feedback__headline">{feedback.headline}</p>
        <div className="feedback__badges">
          {feedback.performance_score != null && (
            <span className="feedback__score">Day score {feedback.performance_score}/10</span>
          )}
          {personality && (
            <span className="feedback__style">
              <Sparkles size={11} aria-hidden="true" />
              {PERSONALITY_LABELS[personality]} style
            </span>
          )}
        </div>
      </div>

      <p className="feedback__assessment">{feedback.assessment}</p>

      <div className="feedback__miss">
        <span className={`miss-tag miss-tag--${miss.type}`}>{MISS_TYPE_LABELS[miss.type] ?? "Not clear yet"}</span>
        <p className="feedback__miss-text">{miss.explanation}</p>
      </div>

      {feedback.achievements.length > 0 && (
        <section className="feedback__section" aria-label="What you really did">
          <h3 className="feedback__section-title">
            <Flag size={12} aria-hidden="true" />
            Real wins
          </h3>
          <ul className="feedback__list">
            {feedback.achievements.map((item, i) => (
              <li key={i}>
                <Check size={15} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {feedback.patterns.length > 0 && (
        <section className="feedback__section" aria-label="Patterns Zaza noticed">
          <h3 className="feedback__section-title">
            <TrendingUp size={12} aria-hidden="true" />
            Patterns I notice
          </h3>
          <ul className="feedback__list">
            {feedback.patterns.map((item, i) => (
              <li key={i}>
                <TrendingUp size={15} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="feedback__section" aria-label="Energy and feelings">
        <h3 className="feedback__section-title">
          <Heart size={12} aria-hidden="true" />
          Energy and feelings
        </h3>
        <p className="feedback__text">{feedback.energy_read}</p>
      </section>

      {feedback.next_steps.length > 0 && (
        <section className="feedback__section" aria-label="Next steps">
          <h3 className="feedback__section-title">
            <ArrowRight size={12} aria-hidden="true" />
            Next steps
          </h3>
          <ol className="feedback__steps">
            {feedback.next_steps.map((step, i) => (
              <li key={i}>
                <span className="feedback__step-num">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {feedback.mission_adjustments.length > 0 && (
        <section className="feedback__section" aria-label="Suggested mission changes">
          <h3 className="feedback__section-title">
            <Clock size={12} aria-hidden="true" />
            Suggested plan changes
          </h3>
          <ul className="feedback__adjust-list">
            {feedback.mission_adjustments.map((a, i) => (
              <li key={a.mission_id ?? i} className="feedback__adjust">
                <div className="feedback__adjust-top">
                  <span className="adjust-action">{adjustmentSummary(feedback, i)}</span>
                  <span className="feedback__adjust-title">{a.title}</span>
                </div>
                <p className="feedback__adjust-reason">{a.reason}</p>
              </li>
            ))}
          </ul>
          <p className="feedback__adjust-note">
            These are suggestions only. Change, move or skip missions yourself on My Missions.
          </p>
        </section>
      )}
    </div>
  );
}
