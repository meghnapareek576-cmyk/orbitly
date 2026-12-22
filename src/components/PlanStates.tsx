import { AlertCircle, RotateCw } from "lucide-react";
import type { PlanAdaptation } from "../lib/ai";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

export const ADAPTATION_LABELS: Record<PlanAdaptation["mode"], string> = {
  gentle: "Lighter day",
  steady: "Steady pace",
  stretch: "Stretch day",
};

/** Shimmer placeholder used while missions load or the plan is being written. */
export function MissionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="mission-skeleton" role="status" aria-label="Loading missions">
      {Array.from({ length: rows }).map((_, i) => (
        <div className="mission-skeleton__row" key={i}>
          <span className="sk sk--chip" />
          <span className="sk sk--title" />
          <span className="sk sk--line" />
          <span className="sk sk--line sk--short" />
        </div>
      ))}
    </div>
  );
}

/** Shown while DeepSeek writes today's plan. */
export function PlanLoading() {
  return (
    <div className="plan-loading" role="status" aria-live="polite">
      <span className="plan-loading__icon" aria-hidden="true">
        <Spinner size={18} />
      </span>
      <div>
        <p className="plan-loading__title">Zaza is writing today's plan…</p>
        <p className="plan-loading__text">Using your goals, check-ins, energy and recent rhythm.</p>
      </div>
    </div>
  );
}

type PlanErrorBoxProps = {
  message: string;
  title?: string;
  onRetry?: () => void;
  compact?: boolean;
};

/** Clear, friendly error box with an optional retry button. */
export function PlanErrorBox({
  message,
  title = "We could not build your plan.",
  onRetry,
  compact = false,
}: PlanErrorBoxProps) {
  return (
    <div className={`plan-error ${compact ? "plan-error--compact" : ""}`.trim()} role="alert">
      <span className="plan-error__icon" aria-hidden="true">
        <AlertCircle size={17} />
      </span>
      <div className="plan-error__body">
        <p className="plan-error__title">{title}</p>
        <p className="plan-error__text">{message}</p>
      </div>
      {onRetry && (
        <Button variant="ghost" size="sm" onClick={onRetry}>
          <RotateCw size={14} aria-hidden="true" />
          Try again
        </Button>
      )}
    </div>
  );
}
