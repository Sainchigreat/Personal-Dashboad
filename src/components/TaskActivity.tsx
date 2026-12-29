import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { addDays, displayDate, localDateTime } from "../lib/date";
import { useApp } from "../lib/store";

type Counts = { planned: number; done: number };
function drawSeries(values: number[], max: number) {
  const width = 600 / (values.length - 1);
  const y = values.map((v) => 180 - (180 * v) / max);
  // Monotone segments prevent the interpolated count from going below zero.
  const slope = y.map((current, i) => {
    const a = current - y[i - 1],
      b = y[i + 1] - current;
    if (i === 0) return b;
    if (i === y.length - 1) return a;
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  });
  return y.reduce((d, height, i) => {
    if (!i) return "M0 " + height;
    return (
      d +
      " C" +
      [
        (i - 2 / 3) * width,
        y[i - 1] + slope[i - 1] / 3,
        (i - 1 / 3) * width,
        height - slope[i] / 3,
        width * i,
        height,
      ].join(" ")
    );
  }, "");
}

export default function TaskActivity() {
  const { data, today } = useApp();
  const [range, setRange] = useState(7);
  const [active, setActive] = useState<number | null>(null);
  const days = useMemo(() => {
    const start = addDays(today, 1 - range);
    const cutoff = addDays(start, -1);
    const counts = new Map<string, Counts>();
    for (let i = 0; i < range; i++)
      counts.set(addDays(start, i), { planned: 0, done: 0 });
    for (const task of data.tasks) {
      const due = task.due_date && counts.get(task.due_date);
      if (due && !["cancelled", "carried"].includes(task.status)) due.planned++;
      if (
        task.status !== "done" ||
        !task.completed_at ||
        task.completed_at < cutoff
      )
        continue;
      const date = localDateTime(task.completed_at, data.settings.timezone);
      const finished = date && counts.get(date);
      if (finished) finished.done++;
    }
    return Array.from(counts, ([date, value]) => ({ date, ...value }));
  }, [range, today, data.settings.timezone, data.tasks]);
  const step = Math.max(
    1,
    Math.ceil(Math.max(...days.map((d) => Math.max(d.planned, d.done))) / 4),
  );
  const series = [
    { key: "planned", name: "Planned" },
    { key: "done", name: "Completed" },
  ] as const;
  return (
    <section className="panel activity-card">
      <div className="dashboard-title activity-title">
        <h2>Task activity</h2>
        <div className="plot-legend">
          {series.map(({ key, name }) => (
            <span key={key} className={key}>
              {name}
            </span>
          ))}
        </div>
        <label>
          <select
            aria-label="Activity period"
            value={range}
            onChange={(event) => {
              setRange(Number(event.target.value));
              setActive(null);
            }}
          >
            <option value="7">Last 7 days</option>
            <option value="14">Last 14 days</option>
            <option value="30">Last 30 days</option>
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      <div className="activity-plot">
        {[4, 3, 2, 1, 0].map((n) => (
          <div className="plot-grid" key={n} style={{ bottom: n * 25 + "%" }}>
            <span>{n * step}</span>
          </div>
        ))}
        <svg
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {series.map(({ key }) => {
            const d = drawSeries(
              days.map((day) => day[key]),
              step * 4,
            );
            return (
              <g key={key} className={key}>
                <defs>
                  <linearGradient
                    id={"area-" + key}
                    x1="0"
                    x2="0"
                    y1="0"
                    y2="1"
                  >
                    <stop stopColor="currentColor" stopOpacity=".17" />
                    <stop
                      offset="100%"
                      stopColor="currentColor"
                      stopOpacity=".01"
                    />
                  </linearGradient>
                </defs>
                <path fill={"url(#area-" + key + ")"} d={d + " L600 180H0Z"} />
                <path
                  stroke="currentColor"
                  fill="none"
                  d={d}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
        {days.map(({ date, planned, done }, i) => {
          const pct = (100 * i) / (range - 1);
          const showLabel =
            range === 7 ||
            i ===
              Math.floor((Math.round((i * 6) / (range - 1)) * (range - 1)) / 6);
          return (
            <div
              key={date}
              className="plot-point"
              style={{ left: pct + "%", width: 100 / (range - 1) + "%" }}
              tabIndex={0}
              role="img"
              aria-label={
                displayDate(date) +
                ", " +
                planned +
                " planned, " +
                done +
                " completed"
              }
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            >
              {active === i && (
                <div
                  className="plot-tooltip"
                  style={{ transform: "translateX(-" + pct + "%)" }}
                >
                  <b>{displayDate(date)}</b>
                  <span>
                    Planned <b>{planned}</b>
                  </span>
                  <span>
                    Completed <b>{done}</b>
                  </span>
                </div>
              )}
              {showLabel && (
                <span className="point-day">
                  {displayDate(
                    date,
                    range === 7
                      ? { weekday: "short" }
                      : { month: "short", day: "numeric" },
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
