// Week, Month and Year planning views share this screen: one hero at the top,
// one board in the middle (week columns, month heat calendar, year overview),
// and the goals with what they feed into underneath.
import { useState } from "react";
import { useAppState } from "../lib/store";
import { AppState, Goal } from "../lib/model";
import { Level, LEVEL_LABEL, addDays, dayKey, monthKey, periodElapsed, periodKey, periodRange, shiftPeriod, parentPeriod } from "../lib/dates";
import { areaProgress, childrenOf, dayTasks, firstDay, focusMinutesOn, progress, scoreFor } from "../lib/progress";
import { toggleDone } from "../lib/actions";
import { GoalCard } from "../components/GoalCard";
import { GoalEditor, newGoal } from "../components/GoalEditor";
import { Ring } from "../components/ui";
import { Check, ChevronLeft, ChevronRight, Plus, Star } from "lucide-react";
import { AreaIcon } from "../components/Icon";
import { WeeklyReview } from "../components/WeeklyReview";

const CHILD: Record<Level, Level | null> = { life: "year", year: "month", month: "week", week: "day", day: null };
const PARENT: Record<Level, Level | null> = { life: null, year: "life", month: "year", week: "month", day: "week" };
const NOUN: Record<string, [string, string]> = { week: ["priority", "priorities"], month: ["milestone", "milestones"], year: ["goal", "goals"] };
const HINT: Record<string, string> = {
  year: "Pick 3 to 7 goals you can measure. Link each one to a life goal so you know why it matters.",
  month: "Pick 3 to 5 milestones that move your year goals forward.",
  week: "Pick 3 to 5 priorities for the week, then add day tasks under them.",
};

type Edit = { g: Goal; isNew?: boolean } | null;
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", o);

/** Days of a period that have already started, as day keys. */
function pastDays(level: Level, key: string): string[] {
  const [s, e] = periodRange(level, key);
  const out: string[] = [];
  const today = dayKey();
  for (let d = new Date(s); d < e; d = addDays(d, 1)) {
    const k = dayKey(d);
    if (k > today) break;
    out.push(k);
  }
  return out;
}

function heroTitle(level: Level, key: string) {
  const [s, e] = periodRange(level, key);
  if (level === "week") {
    const last = addDays(e, -1);
    const same = s.getMonth() === last.getMonth();
    return {
      eyebrow: `Week ${Number(key.split("-W")[1])} · ${s.getFullYear()}`,
      title: same ? `${s.getDate()} – ${fmt(last, { day: "numeric", month: "long" })}` : `${fmt(s, { day: "numeric", month: "short" })} – ${fmt(last, { day: "numeric", month: "short" })}`,
    };
  }
  if (level === "month") return { eyebrow: `Month plan · ${s.getFullYear()}`, title: fmt(s, { month: "long" }) };
  return { eyebrow: "Year plan", title: key };
}

function stats(s: AppState, level: Level, key: string) {
  // Count only days since the person started using the app.
  const from = firstDay(s);
  const days = pastDays(level, key).filter((d) => d >= from);
  const won = days.filter((d) => scoreFor(s, d) >= s.settings.dayWonAt).length;
  const focus = days.reduce((a, d) => a + focusMinutesOn(s, d), 0);
  return { days: days.length, won, focus };
}

const hours = (min: number) => (min >= 60 ? `${(min / 60).toFixed(min >= 600 ? 0 : 1)} h` : `${Math.round(min)} min`);

export function Plan({ level }: { level: "week" | "month" | "year" }) {
  const s = useAppState();
  const [key, setKey] = useState(periodKey(level));
  const [edit, setEdit] = useState<Edit>(null);
  const [review, setReview] = useState(false);
  const goals = s.goals.filter((g) => g.level === level && g.period === key);
  const elapsed = periodElapsed(level, key);
  const overall = goals.length ? goals.reduce((a, g) => a + progress(s, g), 0) / goals.length : 0;
  const parentLevel = PARENT[level]!;
  const pKey = level === "year" ? "life" : parentPeriod(level, key);
  const parents = s.goals.filter((g) => g.level === parentLevel && (parentLevel === "life" || g.period === pKey));
  const child = CHILD[level]!;
  const isNow = key === periodKey(level);
  const isPast = periodRange(level, key)[1] <= new Date();
  const [one, many] = NOUN[level];
  const st = stats(s, level, key);
  const h = heroTitle(level, key);
  const behind = goals.length > 0 && overall + 0.1 < elapsed;
  const done = goals.filter((g) => progress(s, g) >= 1).length;

  const add = (parentId?: string, areaId?: string) => setEdit({ g: newGoal(level, key, parentId, areaId ?? s.areas[0]?.id), isNew: true });
  const addChild = (g: Goal) => {
    const [ps, pe] = periodRange(level, key);
    const now = new Date();
    const ref = now >= ps && now < pe ? now : ps;
    setEdit({ g: newGoal(child, periodKey(child, ref), g.id, g.areaId), isNew: true });
  };

  let status: string;
  if (!goals.length) status = `No ${many} yet. Start with the ones that matter most.`;
  else if (done === goals.length) status = `All ${many} done. Well played.`;
  else if (isPast) status = `${done} of ${goals.length} ${many} finished.`;
  else if (elapsed === 0) status = `Starts soon. ${goals.length} ${goals.length > 1 ? many : one} planned.`;
  else if (behind) status = `Behind pace. You are ${Math.round(overall * 100)}% done with ${Math.round(elapsed * 100)}% of the ${level} gone.`;
  else status = `On pace. Keep the streak going.`;

  return (
    <div className="view plan-view">
      <section className="plan-hero">
        <div className="ph-left">
          <div className="ph-eyebrow">{h.eyebrow}</div>
          <div className="ph-title-row">
            <button className="ph-nav" onClick={() => setKey(shiftPeriod(level, key, -1))} aria-label={`Previous ${level}`}><ChevronLeft size={20} /></button>
            <h1 className="ph-title">{h.title}</h1>
            <button className="ph-nav" onClick={() => setKey(shiftPeriod(level, key, 1))} aria-label={`Next ${level}`}><ChevronRight size={20} /></button>
            {!isNow && <button className="pill pill-btn" onClick={() => setKey(periodKey(level))}>This {level}</button>}
            {level === "week" && (isPast || new Date().getDay() === 0) && (
              <button className="pill pill-btn" onClick={() => setReview(true)}>{s.reviews?.[key] ? "See review" : "Review this week"}</button>
            )}
          </div>
          <p className="ph-status">{status}</p>
          <div className="ph-pace">
            <div className="ph-pace-row"><span>Goals done</span><b>{Math.round(overall * 100)}%</b></div>
            <div className="ph-track"><div className="ph-fill" style={{ width: `${overall * 100}%` }} /><div className="ph-mark" style={{ left: `${elapsed * 100}%` }} /></div>
            <div className="ph-pace-row muted"><span>{Math.round(elapsed * 100)}% of the {level} gone</span><span className="ph-legend"><i /> where you should be</span></div>
          </div>
        </div>
        <div className="ph-right">
          <Ring value={overall} size={128} stroke={11} color={behind ? "var(--warn)" : "var(--accent)"}>
            <div className="ph-ring-label"><b>{Math.round(overall * 100)}</b><span>%</span></div>
          </Ring>
          <div className="ph-stats">
            <div className="ph-stat"><b>{goals.length}</b><span>{goals.length === 1 ? one : many}</span></div>
            <div className="ph-stat"><b>{st.won}<small>/{st.days}</small></b><span>days won</span></div>
            <div className="ph-stat"><b>{hours(st.focus)}</b><span>focused</span></div>
          </div>
        </div>
      </section>

      {level === "week" && <WeekBoard weekKey={key} onEdit={setEdit} />}
      {level === "month" && <MonthBoard monthKey={key} onEdit={setEdit} />}
      {level === "year" && <YearBoard yearKey={key} />}

      <div className="plan-cols">
        <section className="plan-panel">
          <header className="pp-head">
            <div>
              <h2>{LEVEL_LABEL[level]} {many}</h2>
              <span className="muted small">{goals.length ? `${done} of ${goals.length} done` : HINT[level]}</span>
            </div>
            <button className="btn sm accent" onClick={() => add()}><Plus size={14} /> Add {one}</button>
          </header>
          {goals.length === 0 ? (
            <button className="plan-empty" onClick={() => add()}>
              <Plus size={18} />
              <span>Add your first {level} {one}</span>
            </button>
          ) : (
            <div className="plan-goals">
              {goals.map((g) => {
                const kids = childrenOf(s, g.id);
                return (
                  <div key={g.id} className="plan-group">
                    <GoalCard goal={g} onEdit={(x) => setEdit({ g: x })} showParent />
                    <div className="pg-children">
                      {kids.map((c) => (
                        <GoalCard key={c.id} goal={c} onEdit={(x) => setEdit({ g: x })} compact />
                      ))}
                      <button className="pg-add" onClick={() => addChild(g)}>
                        <Plus size={13} /> {child === "day" ? "Day task" : `${LEVEL_LABEL[child]} ${NOUN[child][0]}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="plan-panel side">
          <header className="pp-head">
            <div>
              <h2>Feeds into</h2>
              <span className="muted small">Your {LEVEL_LABEL[parentLevel].toLowerCase()} {parentLevel === "life" ? "goals" : NOUN[parentLevel][1]}</span>
            </div>
          </header>
          {parents.length === 0 ? (
            <p className="muted small pp-empty">No {LEVEL_LABEL[parentLevel].toLowerCase()} goals yet. You can still plan here without them.</p>
          ) : (
            <div className="feed-list">
              {parents.map((p) => {
                const linked = goals.filter((g) => g.parentId === p.id).length;
                const a = s.areas.find((x) => x.id === p.areaId);
                const pr = progress(s, p);
                return (
                  <div key={p.id} className="feed-row" style={{ ["--area" as string]: a?.color ?? "var(--accent)" }}>
                    <span className="feed-ico"><AreaIcon icon={a?.icon} size={16} color={a?.color} /></span>
                    <div className="feed-body">
                      <div className="feed-title">{p.title}</div>
                      <div className="feed-bar"><div style={{ width: `${pr * 100}%` }} /></div>
                      <div className="feed-meta">
                        <span>{Math.round(pr * 100)}%</span>
                        <span className={linked ? "" : "warn-text"}>{linked ? `${linked} planned this ${level}` : `Nothing planned this ${level}`}</span>
                      </div>
                    </div>
                    <button className="icon-btn feed-add" onClick={() => add(p.id, p.areaId)} title={`Plan a ${one} for this`} aria-label={`Plan a ${one} for ${p.title}`}><Plus size={16} /></button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {edit && <GoalEditor goal={edit.g} isNew={edit.isNew} onClose={() => setEdit(null)} />}
      {review && <WeeklyReview week={key} onClose={() => setReview(false)} />}
    </div>
  );
}

function WeekBoard({ weekKey: wk, onEdit }: { weekKey: string; onEdit: (e: Edit) => void }) {
  const s = useAppState();
  const [start] = periodRange("week", wk);
  const today = dayKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <div className="wk-board">
      {days.map((d) => {
        const k = dayKey(d);
        const tasks = dayTasks(s, k).sort((a, b) => Number(!!b.top3) - Number(!!a.top3));
        const past = k < today;
        const sc = k <= today ? scoreFor(s, k) : 0;
        const won = sc >= s.settings.dayWonAt;
        const fm = focusMinutesOn(s, k);
        const doneN = tasks.filter((t) => t.done).length;
        return (
          <div key={k} className={`wk-day ${k === today ? "today" : ""} ${past ? "past" : ""} ${won ? "won" : ""}`}>
            <div className="wk-head">
              <div>
                <div className="wk-name">{k === today ? "Today" : fmt(d, { weekday: "short" })}</div>
                <div className="wk-date">{d.getDate()}</div>
              </div>
              {k <= today && (sc > 0 || tasks.length > 0) && (
                <Ring value={sc / 100} size={34} stroke={4} color={won ? "var(--good)" : "var(--accent)"}>
                  <span className="wk-score">{sc}</span>
                </Ring>
              )}
            </div>
            <div className="wk-tasks">
              {tasks.map((t) => {
                const a = s.areas.find((x) => x.id === t.areaId);
                return (
                  <div key={t.id} className={`wk-task ${t.done ? "done" : ""}`} style={{ ["--area" as string]: a?.color ?? "var(--accent)" }} onClick={() => onEdit({ g: t })} title={t.title}>
                    <button className="wk-tick" onClick={(e) => { e.stopPropagation(); toggleDone(t.id); }} aria-label={t.done ? "Mark not done" : "Mark done"}>
                      {t.done && <Check size={10} strokeWidth={3.5} />}
                    </button>
                    <span className="wk-t">{t.title}</span>
                    {t.top3 && <Star size={11} fill="currentColor" className="wk-star" />}
                  </div>
                );
              })}
              {tasks.length === 0 && past && <div className="wk-none">Nothing planned</div>}
            </div>
            {!past && (
              <button className={`wk-add ${tasks.length ? "" : "big"}`} onClick={() => onEdit({ g: newGoal("day", k, undefined, s.areas[0]?.id), isNew: true })}>
                <Plus size={13} /> {tasks.length ? "Add" : "Plan this day"}
              </button>
            )}
            <div className="wk-foot">
              <span>{tasks.length ? `${doneN}/${tasks.length} done` : ""}</span>
              <span>{fm > 0 ? `${Math.round(fm)} min` : ""}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MonthBoard({ monthKey: mk, onEdit }: { monthKey: string; onEdit: (e: Edit) => void }) {
  const s = useAppState();
  const [start, end] = periodRange("month", mk);
  const today = dayKey();
  const lead = (start.getDay() + 6) % 7;
  const cells: (Date | null)[] = Array(lead).fill(null);
  for (let d = new Date(start); d < end; d = addDays(d, 1)) cells.push(new Date(d));
  while (cells.length % 7) cells.push(null);
  return (
    <section className="plan-panel mo-panel">
      <div className="mo-grid">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
          <div key={d} className={`mo-h ${i > 4 ? "we" : ""}`}>{d}</div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={i} className="mo-blank" />;
          const k = dayKey(d);
          const past = k <= today;
          const tasks = dayTasks(s, k);
          const sc = past ? scoreFor(s, k) : 0;
          const won = sc >= s.settings.dayWonAt;
          const heat = past && sc > 0 ? Math.round(12 + sc * 0.5) : 0;
          return (
            <button
              key={i}
              className={`mo-day ${k === today ? "today" : ""} ${past ? "past" : "future"} ${won ? "won" : ""} ${i % 7 > 4 ? "we" : ""}`}
              style={heat ? { background: `color-mix(in srgb, ${won ? "var(--good)" : "var(--accent)"} ${heat}%, var(--card))` } : undefined}
              onClick={() => onEdit({ g: newGoal("day", k, undefined, s.areas[0]?.id), isNew: true })}
              title={past ? `Score ${sc}. Click to add a task.` : "Click to add a task"}
            >
              <div className="mo-top">
                <span className="mo-num">{d.getDate()}</span>
                {past && sc > 0 && <span className="mo-score">{sc}</span>}
              </div>
              {tasks.length > 0 && (
                <div className="mo-dots">
                  {tasks.slice(0, 6).map((t) => {
                    const a = s.areas.find((x) => x.id === t.areaId);
                    return <i key={t.id} className={t.done ? "on" : ""} style={{ ["--area" as string]: a?.color ?? "var(--accent)" }} />;
                  })}
                  {tasks.length > 6 && <em>+{tasks.length - 6}</em>}
                </div>
              )}
              <Plus size={14} className="mo-plus" />
            </button>
          );
        })}
      </div>
      <div className="mo-legend">
        <span>Day score</span>
        <i style={{ background: "var(--card)" }} />
        <i style={{ background: "color-mix(in srgb, var(--accent) 25%, var(--card))" }} />
        <i style={{ background: "color-mix(in srgb, var(--accent) 45%, var(--card))" }} />
        <i style={{ background: "color-mix(in srgb, var(--good) 50%, var(--card))" }} />
        <span>Won</span>
        <span className="mo-legend-gap" />
        <i className="dot on" /> <span>Task done</span>
        <i className="dot" /> <span>Open</span>
      </div>
    </section>
  );
}

function YearBoard({ yearKey: yk }: { yearKey: string }) {
  const s = useAppState();
  const y = Number(yk);
  const today = dayKey();
  const nowMonth = monthKey();
  const months = Array.from({ length: 12 }, (_, m) => {
    const key = monthKey(new Date(y, m, 1));
    const ms = s.goals.filter((g) => g.level === "month" && g.period === key);
    const mp = ms.length ? ms.reduce((a, g) => a + progress(s, g), 0) / ms.length : 0;
    const [a, b] = periodRange("month", key);
    let won = 0;
    let n = 0;
    for (let d = new Date(a); d < b; d = addDays(d, 1)) {
      const k = dayKey(d);
      if (k > today) break;
      n++;
      if (scoreFor(s, k) >= s.settings.dayWonAt) won++;
    }
    return { key, name: fmt(a, { month: "short" }), ms: ms.length, mp, won, n, future: key > nowMonth };
  });
  return (
    <>
      <div className="yr-areas">
        {s.areas.map((a) => {
          const p = areaProgress(s, a.id, yk);
          const n = s.goals.filter((g) => g.level === "year" && g.period === yk && g.areaId === a.id).length;
          return (
            <div key={a.id} className={`yr-area ${n ? "" : "empty"}`} style={{ ["--area" as string]: a.color }}>
              <Ring value={p} size={52} stroke={5} color={a.color}>
                <AreaIcon icon={a.icon} size={19} color={a.color} />
              </Ring>
              <b>{a.name}</b>
              <span>{n ? `${n} goal${n > 1 ? "s" : ""} · ${Math.round(p * 100)}%` : "No goals yet"}</span>
            </div>
          );
        })}
      </div>
      <section className="plan-panel yr-months">
        <header className="pp-head">
          <div>
            <h2>Month by month</h2>
            <span className="muted small">Milestone progress, and the days you won</span>
          </div>
        </header>
        <div className="yr-grid">
          {months.map((m) => (
            <div key={m.key} className={`yr-month ${m.key === nowMonth ? "now" : ""} ${m.future ? "future" : ""}`}>
              <div className="yr-mname">{m.name}</div>
              <div className="yr-bar"><div style={{ height: `${Math.max(m.mp * 100, m.ms ? 4 : 0)}%` }} /></div>
              <div className="yr-mmeta">
                <span>{m.ms ? `${m.ms} milestone${m.ms > 1 ? "s" : ""}, ${Math.round(m.mp * 100)}%` : m.future ? "Not planned" : "No plan"}</span>
                <span>{m.won ? `${m.won} day${m.won > 1 ? "s" : ""} won` : m.future ? "Ahead" : ""}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

