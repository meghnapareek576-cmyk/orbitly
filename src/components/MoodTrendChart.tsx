import { formatShortIsoDate } from "../lib/utils";

export type TrendPoint = {
  entry_date: string;
  mood: number | null;
  energy: number | null;
};

type ChartPoint = { x: number; y: number; value: number };

function average(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

/** Small SVG line chart for mood and energy across recent check-ins. */
export function MoodTrendChart({ items }: { items: TrendPoint[] }) {
  const rows = [...items]
    .filter((i) => i.mood != null || i.energy != null)
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    .slice(-14);

  if (rows.length === 0) {
    return (
      <p className="trend-empty">
        No check-ins yet. Your mood and energy lines will appear here after your first check-in.
      </p>
    );
  }

  const W = 320;
  const H = 140;
  const padL = 24;
  const padR = 10;
  const padT = 12;
  const padB = 24;

  const xAt = (i: number) =>
    rows.length === 1 ? padL + (W - padL - padR) / 2 : padL + (i / (rows.length - 1)) * (W - padL - padR);
  const yAt = (v: number) => padT + ((10 - Math.min(10, Math.max(1, v))) / 9) * (H - padT - padB);

  const pointsFor = (key: "mood" | "energy"): ChartPoint[] => {
    const pts: ChartPoint[] = [];
    rows.forEach((row, i) => {
      const v = row[key];
      if (v != null) pts.push({ x: xAt(i), y: yAt(v), value: v });
    });
    return pts;
  };
  const pathFor = (pts: ChartPoint[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

  const moodPts = pointsFor("mood");
  const energyPts = pointsFor("energy");
  const latest = rows[rows.length - 1];
  const avgMood = average(rows.map((r) => r.mood));
  const avgEnergy = average(rows.map((r) => r.energy));

  const label = `Mood and energy over ${rows.length} check-in${rows.length === 1 ? "" : "s"}. Latest mood ${
    latest.mood ?? "unknown"
  } out of 10, latest energy ${latest.energy ?? "unknown"} out of 10.`;

  return (
    <div className="trend">
      <div className="trend__legend" aria-hidden="true">
        <span className="trend__key trend__key--mood">
          <i />
          Mood
        </span>
        <span className="trend__key trend__key--energy">
          <i />
          Energy
        </span>
      </div>
      <svg className="trend__svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[1, 5, 10].map((v) => (
          <g key={v}>
            <line x1={padL} x2={W - padR} y1={yAt(v)} y2={yAt(v)} className="trend__grid" />
            <text x={padL - 6} y={yAt(v) + 3} textAnchor="end" className="trend__axis">
              {v}
            </text>
          </g>
        ))}
        {moodPts.length > 1 && <path d={pathFor(moodPts)} className="trend__line trend__line--mood" />}
        {energyPts.length > 1 && <path d={pathFor(energyPts)} className="trend__line trend__line--energy" />}
        {moodPts.map((p, i) => (
          <circle key={`m-${i}`} cx={p.x} cy={p.y} r={3.1} className="trend__dot trend__dot--mood" />
        ))}
        {energyPts.map((p, i) => (
          <circle key={`e-${i}`} cx={p.x} cy={p.y} r={3.1} className="trend__dot trend__dot--energy" />
        ))}
        <text x={padL} y={H - 7} textAnchor="start" className="trend__axis">
          {formatShortIsoDate(rows[0].entry_date)}
        </text>
        {rows.length > 1 && (
          <text x={W - padR} y={H - 7} textAnchor="end" className="trend__axis">
            {formatShortIsoDate(rows[rows.length - 1].entry_date)}
          </text>
        )}
      </svg>
      <p className="trend__summary">
        Latest: mood {latest.mood ?? "—"}/10 · energy {latest.energy ?? "—"}/10
        {rows.length > 1
          ? ` · Average mood ${avgMood ?? "—"} · energy ${avgEnergy ?? "—"}`
          : ""}
      </p>
    </div>
  );
}
