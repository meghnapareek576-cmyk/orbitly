export type ProgressBarItem = {
  key: string;
  /** Short label under the bar. */
  label: string;
  /** Full label used for the tooltip and screen readers. */
  title: string;
  /** Completion percentage 0–100. 0 renders an empty bar. */
  percent: number;
  /** Extra text for the tooltip, for example "3 of 5 done". */
  detail?: string;
};

/** Simple vertical bar chart used for daily, weekly and monthly completion. */
export function ProgressChart({ items, ariaLabel }: { items: ProgressBarItem[]; ariaLabel: string }) {
  const summary = items.map((i) => `${i.title}: ${i.detail ?? `${i.percent}%`}`).join(". ");
  return (
    <div className="pchart" role="img" aria-label={`${ariaLabel}. ${summary}`}>
      {items.map((item) => (
        <div
          key={item.key}
          className={`pchart__col ${item.percent > 0 ? "has-value" : ""}`.trim()}
          title={`${item.title}${item.detail ? ` — ${item.detail}` : ""}`}
        >
          <div className="pchart__track">
            <span
              className={`pchart__bar ${item.percent > 0 ? "pchart__bar--filled" : ""}`.trim()}
              style={item.percent > 0 ? { height: `${Math.max(6, Math.min(100, item.percent))}%` } : undefined}
            />
          </div>
          <span className="pchart__label">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
