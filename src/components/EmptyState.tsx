import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  compact?: boolean;
  tone?: "light" | "dark";
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
  tone = "light",
}: EmptyStateProps) {
  return (
    <div className={`empty empty--${tone} ${compact ? "empty--compact" : ""}`.trim()}>
      <span className="empty__icon" aria-hidden="true">
        <Icon size={compact ? 20 : 25} strokeWidth={1.5} />
      </span>
      <h3 className="empty__title">{title}</h3>
      <p className="empty__desc">{description}</p>
      {action && <div className="empty__action">{action}</div>}
    </div>
  );
}
