import { useAppState } from "../lib/store";
import { addDays, dayKey, periodKey, periodRange, weekKey } from "../lib/dates";
import { activeHabits, areaProgress, dayScore, firstDay, dayTasks, focusMinutesForGoal, focusMinutesOn, pace, progress, scoreFor, streak } from "../lib/progress";
import { Bar, PaceTag, Section } from "../components/ui";
import { periodElapsed } from "../lib/dates";
import { AreaIcon } from "../components/Icon";

export function Insights() {
  const s = useAppState();
  const y = periodKey("year");
  const yearGoals = s.goals.filter((g) => (g.level === "year" && g.period === y) || (g.level === "month" && g.period === periodKey("month")));
  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Insights</h1>
          <div className="muted">How your days, goals and life areas are really going.</div>
        </div>
      </header>
      <YearRecap />
      <ReportCard />
      <Section title="Day scores, last 12 months">
        <div className="card">
          <Heatmap />
        </div>
      </Section>
      <div className="two-col">
        <Section title="Pace: actual vs expected">
          <div className="card">
            {yearGoals.length === 0 && <div className="muted">Add year or month goals to see their pace.</div>}
            {yearGoals.map((g) => {
              const a = s.areas.find((x) => x.id === g.areaId);
              const fm = focusMinutesForGoal(s, g.id);
              return (
                <div key={g.id} className="pace-row">
                  <div className="pace-row-top">
                    <span className="ellipsis">
                      <AreaIcon icon={a?.icon} size={14} color={a?.color} /> {g.title} <span className="muted small">· {g.level}</span>
                    </span>
                    <PaceTag pace={pace(s, g)} />
                  </div>
                  <Bar value={progress(s, g)} marker={periodElapsed(g.level, g.period)} color={a?.color} />
                  <div className="muted small">
                    {Math.round(progress(s, g) * 100)}% done · {Math.round(periodElapsed(g.level, g.period) * 100)}% of the {g.level} gone
                    {fm ? ` · ${(fm / 60).toFixed(1)} h focus` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
        <Section title="Life area balance">
          <div className="card center">
            <Radar values={s.areas.map((a) => ({ label: a.name, icon: a.icon, color: a.color, v: areaProgress(s, a.id, y) }))} />
            <div className="muted small">Average progress of this year's goals in each area. A dent shows an area you may be neglecting.</div>
          </div>
        </Section>
      </div>
    </div>
  );
}

function ReportCard() {
  const s = useAppState();
  const wk = weekKey();
  const [start] = periodRange("week", wk);
  const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(start, i))).filter((k) => k <= dayKey() && k >= firstDay(s));
  const won = days.filter((k) => scoreFor(s, k) >= s.settings.dayWonAt).length;
  const focus = days.reduce((a, k) => a + focusMinutesOn(s, k), 0);
  const tasks = days.flatMap((k) => dayTasks(s, k));
  const top = tasks.filter((t) => t.top3);
  const hab = activeHabits(s);
  const habitHits = hab.reduce((a, h) => a + days.filter((k) => h.log?.includes(k)).length, 0);
  const habitTarget = hab.reduce((a, h) => a + Math.min(days.length, h.perWeek ?? 7), 0);
  const behind = s.goals.filter((g) => (g.level === "year" || g.level === "month" || g.level === "week") && g.period === periodKey(g.level) && pace(s, g) === "behind");
  const avg = days.length ? Math.round(days.reduce((a, k) => a + scoreFor(s, k), 0) / days.length) : 0;
  const grade = avg >= 85 ? "A" : avg >= 70 ? "B" : avg >= 55 ? "C" : avg >= 40 ? "D" : "E";
  return (
    <Section title="This week's report card">
      <div className="report">
        <div className="card report-grade">
          <div className="grade">{grade}</div>
          <div className="muted small">average score {avg}</div>
        </div>
        <Stat label="Days won" value={`${won} / ${days.length}`} />
        <Stat label="Focus" value={`${(focus / 60).toFixed(1)} h`} />
        <Stat label="Top-3 done" value={top.length ? `${top.filter((t) => t.done).length} / ${top.length}` : "—"} />
        <Stat label="Habits hit" value={habitTarget ? `${habitHits} / ${habitTarget}` : "—"} />
        <Stat label="Day streak" value={`${streak(s)}`} />
        <Stat label="Today" value={`${dayScore(s).score}`} />
      </div>
      {behind.length > 0 && (
        <div className="banner warn">
          Behind pace: {behind.map((g) => g.title).join(", ")}. Plan one task for {behind.length > 1 ? "each" : "it"} this week.
        </div>
      )}
    </Section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card stat">
      <div className="big">{value}</div>
      <div className="muted small">{label}</div>
    </div>
  );
}

function Heatmap() {
  const s = useAppState();
  const today = new Date();
  const end = addDays(today, 6 - ((today.getDay() + 6) % 7)); // Sunday of this week
  const start = addDays(end, -7 * 53 + 1);
  const cells = [];
  for (let i = 0; i < 53 * 7; i++) {
    const d = addDays(start, i);
    const k = dayKey(d);
    const future = d > today;
    const sc = future ? -1 : scoreFor(s, k);
    const col = Math.floor(i / 7);
    const row = i % 7;
    cells.push(
      <rect key={k} x={col * 13} y={row * 13} width={11} height={11} rx={2} fill={sc < 0 ? "transparent" : sc === 0 ? "var(--track)" : `color-mix(in srgb, var(--good) ${Math.max(15, sc)}%, var(--track))`} stroke={sc >= s.settings.dayWonAt ? "var(--good)" : "none"}>
        <title>{`${d.toDateString()}: ${sc < 0 ? "" : sc}`}</title>
      </rect>,
    );
  }
  return (
    <div className="heatmap">
      <svg width={53 * 13} height={7 * 13}>{cells}</svg>
      <div className="muted small">Darker = higher score. Outlined = day won ({s.settings.dayWonAt}+).</div>
    </div>
  );
}

function Radar({ values }: { values: { label: string; icon: string; color: string; v: number }[] }) {
  const n = values.length;
  const R = 110;
  const cx = 150;
  const cy = 140;
  const pt = (i: number, r: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const poly = values.map((v, i) => pt(i, R * Math.max(0.04, v.v)).join(",")).join(" ");
  return (
    <svg width={300} height={290} className="radar">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={values.map((_, i) => pt(i, R * f).join(",")).join(" ")} fill="none" stroke="var(--track)" />
      ))}
      {values.map((_, i) => {
        const [x, y] = pt(i, R);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--track)" />;
      })}
      <polygon points={poly} fill="color-mix(in srgb, var(--accent) 35%, transparent)" stroke="var(--accent)" strokeWidth={2} />
      {values.map((v, i) => {
        const [x, y] = pt(i, R + 18);
        return (
          <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={12} fill="var(--text)">
            {v.label} {Math.round(v.v * 100)}%
          </text>
        );
      })}
    </svg>
  );
}

/** "Your year in GoalStack": the year's totals, best month and the goals finished. */
function YearRecap() {
  const s = useAppState();
  const y = new Date().getFullYear();
  const from = firstDay(s);
  const today = dayKey();
  const days: string[] = [];
  for (let d = new Date(y, 0, 1); dayKey(d) <= today && d.getFullYear() === y; d = addDays(d, 1)) {
    const k = dayKey(d);
    if (k >= from) days.push(k);
  }
  if (days.length < 1) return null;
  const won = days.filter((k) => scoreFor(s, k) >= s.settings.dayWonAt);
  const focusMin = days.reduce((a, k) => a + focusMinutesOn(s, k), 0);
  const tasksDone = days.reduce((a, k) => a + dayTasks(s, k).filter((t) => t.done).length, 0);
  const habitDays = s.goals.filter((g) => g.type === "habit").reduce((a, h) => a + (h.log ?? []).filter((k) => k.startsWith(String(y))).length, 0);
  const byMonth = new Map<number, number>();
  won.forEach((k) => byMonth.set(Number(k.slice(5, 7)), (byMonth.get(Number(k.slice(5, 7))) ?? 0) + 1));
  const bestMonth = [...byMonth.entries()].sort((a, b) => b[1] - a[1])[0];
  const finished = s.goals.filter((g) => (g.level === "year" && g.period === String(y)) || (g.level === "month" && g.period.startsWith(`${y}-`))).filter((g) => progress(s, g) >= 1);
  // Longest run of won days this year.
  let best = 0;
  let run = 0;
  days.forEach((k) => {
    run = scoreFor(s, k) >= s.settings.dayWonAt ? run + 1 : 0;
    best = Math.max(best, run);
  });
  const monthName = (m: number) => new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long" });
  return (
    <section className="recap">
      <div>
        <div className="ph-eyebrow">Your {y} in GoalStack</div>
        <h2 className="recap-title">{won.length} days won{days.length > 1 ? ` out of ${days.length}` : ""}</h2>
        <p className="muted" style={{ margin: 0 }}>
          {bestMonth ? `Your best month was ${monthName(bestMonth[0])}, with ${bestMonth[1]} days won. ` : ""}
          {best > 1 ? `Your longest winning run was ${best} days in a row.` : "Win a few days in a row to start a run."}
        </p>
        {finished.length > 0 && (
          <div className="recap-list">
            <div className="muted small">Goals and milestones finished</div>
            {finished.slice(0, 6).map((g) => (
              <div key={g.id} className="chip">{g.title}</div>
            ))}
          </div>
        )}
      </div>
      <div className="recap-grid">
        <div><b>{(focusMin / 60).toFixed(focusMin >= 600 ? 0 : 1)}</b><span>hours focused</span></div>
        <div><b>{tasksDone}</b><span>tasks done</span></div>
        <div><b>{habitDays}</b><span>habit check-ins</span></div>
        <div><b>{finished.length}</b><span>goals finished</span></div>
        <div><b>{best}</b><span>longest run</span></div>
        <div><b>{Object.keys(s.reviews ?? {}).filter((k) => k.startsWith(String(y))).length}</b><span>weekly reviews</span></div>
      </div>
    </section>
  );
}
