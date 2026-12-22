type WeeklyBarsProps = {
  labels: string[];
  values: number[]; // 0–100 per day
  todayIndex: number;
  tall?: boolean;
};

export function WeeklyBars({ labels, values, todayIndex, tall = false }: WeeklyBarsProps) {
  return (
    <div className={`week ${tall ? "week--tall" : ""}`.trim()} role="img" aria-label="Weekly completion chart">
      {labels.map((label, i) => {
        const value = values[i] ?? 0;
        const isToday = i === todayIndex;
        return (
          <div key={`${label}-${i}`} className={`week__col ${isToday ? "is-today" : ""}`.trim()}>
            <div className="week__track">
              <span
                className={`week__bar ${value > 0 ? "week__bar--filled" : "week__bar--empty"}`}
                style={{ height: value > 0 ? `${Math.max(value, 8)}%` : undefined }}
              />
            </div>
            <span className="week__label">
              {isToday && <span className="week__dot" aria-hidden="true" />}
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
