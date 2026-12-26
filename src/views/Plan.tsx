// Week, Month and Year planning views share this screen.
import { useState } from "react";
import { useAppState } from "../lib/store";
import { Goal } from "../lib/model";
import { Level, LEVEL_LABEL, addDays, dayKey, periodElapsed, periodKey, periodLabel, periodRange, shiftPeriod, parentPeriod } from "../lib/dates";
import { areaProgress, childrenOf, dayTasks, progress, scoreFor } from "../lib/progress";
import { GoalCard } from "../components/GoalCard";
import { GoalEditor, newGoal } from "../components/GoalEditor";
import { Bar, Empty, Ring, Section } from "../components/ui";

const CHILD: Record<Level, Level | null> = { life: "year", year: "month", month: "week", week: "day", day: null };
const PARENT: Record<Level, Level | null> = { life: null, year: "life", month: "year", week: "month", day: "week" };
const HINT: Record<string, string> = {
  year: "3 to 7 measurable goals for the year. Link each to a life goal.",
  month: "3 to 5 milestones that move your year goals, plus monthly habits.",
  week: "3 to 5 priorities for the week. Link each to a month milestone, then add day tasks under them.",
};

export function Plan({ level }: { level: "week" | "month" | "year" }) {
  const s = useAppState();
  const [key, setKey] = useState(periodKey(level));
  const [edit, setEdit] = useState<{ g: Goal; isNew?: boolean } | null>(null);
  const goals = s.goals.filter((g) => g.level === level && g.period === key);
  const elapsed = periodElapsed(level, key);
  const overall = goals.length ? goals.reduce((a, g) => a + progress(s, g), 0) / goals.length : 0;
  const parentLevel = PARENT[level]!;
  const pKey = level === "year" ? "life" : parentPeriod(level, key);
  const parents = s.goals.filter((g) => g.level === parentLevel && (parentLevel === "life" || g.period === pKey));
  const child = CHILD[level]!;

  const add = (parentId?: string, areaId?: string) => setEdit({ g: newGoal(level, key, parentId, areaId ?? s.areas[0]?.id), isNew: true });
  const addChild = (g: Goal) => {
    const [ps, pe] = periodRange(level, key);
    const now = new Date();
    const ref = now >= ps && now < pe ? now : ps;
    const childKey = periodKey(child, ref);
    setEdit({ g: newGoal(child, childKey, g.id, g.areaId), isNew: true });
  };

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>{LEVEL_LABEL[level]} plan</h1>
          <div className="period-nav">
            <button className="icon-btn" onClick={() => setKey(shiftPeriod(level, key, -1))}>‹</button>
            <span>{periodLabel(level, key)}</span>
            <button className="icon-btn" onClick={() => setKey(shiftPeriod(level, key, 1))}>›</button>
            {key !== periodKey(level) && <button className="btn ghost sm" onClick={() => setKey(periodKey(level))}>Now</button>}
          </div>
        </div>
        <div className="score-head">
          <Ring value={overall} size={72} stroke={8} color={overall + 0.1 < elapsed ? "var(--warn)" : "var(--good)"} />
          <div>
            <div>{goals.length} {level === "week" ? "priorities" : level === "month" ? "milestones" : "goals"}</div>
            <div className="muted small">{Math.round(elapsed * 100)}% of the {level} gone</div>
          </div>
        </div>
      </header>

      {level === "week" && <WeekStrip weekKey={key} />}
      {level === "month" && <MonthCalendar monthKey={key} />}
      {level === "year" && <AreaBalance yearKey={key} />}

      <div className="two-col">
        <Section title={`${LEVEL_LABEL[level]} ${level === "week" ? "priorities" : level === "month" ? "milestones" : "goals"}`} right={<button className="btn sm" onClick={() => add()}>+ Add</button>}>
          {goals.length === 0 ? (
            <Empty>{HINT[level]}</Empty>
          ) : (
            <div className="goal-list">
              {goals.map((g) => (
                <div key={g.id} className="goal-group">
                  <GoalCard goal={g} onEdit={(x) => setEdit({ g: x })} showParent />
                  <div className="children">
                    {childrenOf(s, g.id).map((c) => (
                      <GoalCard key={c.id} goal={c} onEdit={(x) => setEdit({ g: x })} compact />
                    ))}
                    <button className="link-btn" onClick={() => addChild(g)}>
                      + {child === "day" ? "day task" : `${LEVEL_LABEL[child].toLowerCase()} ${child === "week" ? "priority" : child === "month" ? "milestone" : "goal"}`} for this
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section title={`From your ${LEVEL_LABEL[parentLevel].toLowerCase()} plan`}>
          {parents.length === 0 ? (
            <Empty>No {LEVEL_LABEL[parentLevel].toLowerCase()} goals yet. You can still plan here without them.</Empty>
          ) : (
            <div className="goal-list">
              {parents.map((p) => {
                const linked = goals.filter((g) => g.parentId === p.id).length;
                const a = s.areas.find((x) => x.id === p.areaId);
                return (
                  <div key={p.id} className="parent-row">
                    <div className="grow">
                      <div>
                        {a?.icon} {p.title}
                      </div>
                      <Bar value={progress(s, p)} color={a?.color} height={5} />
                    </div>
                    <span className={`muted small ${linked ? "" : "warn-text"}`}>{linked ? `${linked} this ${level}` : "nothing planned"}</span>
                    <button className="btn ghost sm" onClick={() => add(p.id, p.areaId)}>+ Plan</button>
                  </div>
                );
              })}
            </div>
          )}
        </Section>
      </div>

      {edit && <GoalEditor goal={edit.g} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}

function WeekStrip({ weekKey }: { weekKey: string }) {
  const s = useAppState();
  const [start] = periodRange("week", weekKey);
  const [edit, setEdit] = useState<{ g: Goal; isNew?: boolean } | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <div className="week-strip">
      {days.map((d) => {
        const k = dayKey(d);
        const tasks = dayTasks(s, k);
        const sc = scoreFor(s, k);
        return (
          <div key={k} className={`week-day ${k === dayKey() ? "today" : ""}`}>
            <div className="week-day-head">
              <b>{d.toLocaleDateString("en-IN", { weekday: "short" })}</b> {d.getDate()}
              {d <= new Date() && <span className={`score-dot ${sc >= s.settings.dayWonAt ? "won" : ""}`}>{sc}</span>}
            </div>
            {tasks.map((t) => (
              <div key={t.id} className={`week-task ${t.done ? "done" : ""}`} onClick={() => setEdit({ g: t })}>
                {t.top3 ? "★ " : ""}
                {t.title}
              </div>
            ))}
            <button className="link-btn" onClick={() => setEdit({ g: newGoal("day", k, undefined, s.areas[0]?.id), isNew: true })}>+ task</button>
          </div>
        );
      })}
      {edit && <GoalEditor goal={edit.g} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}

function MonthCalendar({ monthKey }: { monthKey: string }) {
  const s = useAppState();
  const [start, end] = periodRange("month", monthKey);
  const lead = (start.getDay() + 6) % 7;
  const cells: (Date | null)[] = Array(lead).fill(null);
  for (let d = new Date(start); d < end; d = addDays(d, 1)) cells.push(new Date(d));
  return (
    <div className="month-cal">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
        <div key={d} className="cal-h">{d}</div>
      ))}
      {cells.map((d, i) => {
        if (!d) return <div key={i} />;
        const k = dayKey(d);
        const past = d <= new Date();
        const sc = past ? scoreFor(s, k) : 0;
        const n = dayTasks(s, k).length;
        return (
          <div key={i} className={`cal-day ${k === dayKey() ? "today" : ""}`} style={past ? { background: `color-mix(in srgb, var(--good) ${Math.round(sc * 0.7)}%, var(--card))` } : undefined} title={past ? `Score ${sc}` : ""}>
            <span>{d.getDate()}</span>
            {n > 0 && <span className="muted small">{n} task{n > 1 ? "s" : ""}</span>}
          </div>
        );
      })}
    </div>
  );
}

function AreaBalance({ yearKey }: { yearKey: string }) {
  const s = useAppState();
  return (
    <div className="area-grid">
      {s.areas.map((a) => {
        const p = areaProgress(s, a.id, yearKey);
        const n = s.goals.filter((g) => g.level === "year" && g.period === yearKey && g.areaId === a.id).length;
        return (
          <div key={a.id} className="card area-card" style={{ ["--area" as string]: a.color }}>
            <Ring value={p} size={54} stroke={6} color={a.color}>
              <span>{a.icon}</span>
            </Ring>
            <div>
              <b>{a.name}</b>
              <div className="muted small">{n ? `${n} goal${n > 1 ? "s" : ""} · ${Math.round(p * 100)}%` : "No goals"}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
