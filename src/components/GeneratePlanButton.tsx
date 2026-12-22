import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

type GeneratePlanButtonProps = {
  /** True when today still has open missions, so replacing needs a confirm step. */
  hasOpen: boolean;
  generating: boolean;
  onGenerate: (replace: boolean) => void;
  variant?: "primary" | "dark";
  size?: "md" | "sm";
  label?: string;
};

/** "New plan" button that asks DeepSeek for a fresh daily plan (with an inline confirm). */
export function GeneratePlanButton({
  hasOpen,
  generating,
  onGenerate,
  variant = "primary",
  size = "md",
  label = "New plan",
}: GeneratePlanButtonProps) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!hasOpen) setConfirming(false);
  }, [hasOpen]);

  useEffect(() => {
    if (generating) setConfirming(false);
  }, [generating]);

  if (generating) {
    return (
      <Button variant={variant} size={size} disabled aria-live="polite">
        <Spinner size={size === "sm" ? 13 : 15} light={variant !== "primary"} />
        Planning…
      </Button>
    );
  }

  if (confirming) {
    return (
      <div className="plan-confirm" role="group" aria-label="Replace today's open missions">
        <span className="plan-confirm__text">Replace open missions with a fresh plan?</span>
        <Button variant="primary" size="sm" onClick={() => onGenerate(true)}>
          Yes, new plan
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <Button
      variant={variant}
      size={size}
      onClick={() => {
        if (hasOpen) {
          setConfirming(true);
          return;
        }
        onGenerate(true);
      }}
    >
      <Sparkles size={size === "sm" ? 14 : 16} aria-hidden="true" />
      {label}
    </Button>
  );
}
