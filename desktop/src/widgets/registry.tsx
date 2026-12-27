// Every widget, used both on the Today dashboard and as a desktop widget window.
import { ReactNode, useState } from "react";
import { useAppState, useNow, update } from "../lib/store";
import { WidgetKind, uid } from "../lib/model";
import { dayKey, daysBetween, fmtClock, parseDay, hhmm, addDays, weekKey } from "../lib/dates";
import { activeHabits, dayScore, dayTasks, goalsProgressForYear, habitStreak, pace, progress, streak, yearElapsed } from "../lib/progress";
import { logNumber, pauseTimer, resumeTimer, startFocus, stopTimer, timerRemaining, toggleDone, toggleHabit } from "../lib/actions";
import { Bar, Check, Ring } from "../components/ui";
import { showMain } from "../lib/platform";
import { pickQuote } from "../lib/quotes";
import { AlarmClock, Annoyed, Flame, Frown, GlassWater, Laugh, Meh, Minus, Moon, Plus, Smile, X } from "lucide-react";
import { AreaIcon } from "../components/Icon";

export const WIDGET_INFO: Record<WidgetKind, { title: string; desc: string }> = {
  top3: { title: "Top 3 today", desc: "Today's three most important tasks" },
  clock: { title: "Clock & next alarm", desc: "Time, date and the next alarm" },
  focus: { title: "Focus timer", desc: "Start, pause and stop a session" },
  habits: { title: "Habits", desc: "Today's habits and streaks" },
  week: { title: "Week rings", desc: "This week's priorities as rings" },
  goals: { title: "Goal bars", desc: "Year goals with pace" },
  year: { title: "Year progress", desc: "Year gone vs goals done" },
  lifeweeks: { title: "Life in weeks", desc: "Your life as a grid of weeks" },
  countdown: { title: "Countdown", desc: "Days to an exam, launch or trip" },
  quote: { title: "Quote", desc: "A quote that changes each day, from the built-in set or your own lines" },
  score: { title: "Day score", desc: "Today's score and streak" },
  water: { title: "Water", desc: "Glasses of water today" },
  mood: { title: "Mood", desc: "How you feel today, and your week" },
  sleep: { title: "Sleep", desc: "Hours slept last night, and your week" },
};

export function WidgetBody({ kind, size = "m" }: { kind: WidgetKind; size?: "s" | "m" | "l" }) {
  switch (kind) {
    case "top3":
      return <Top3 />;
    case "clock":
      return <Clock />;
    case "focus":
      return <Focus size={size} />;
    case "habits":
      return <Habits />;
    case "week":
      return <WeekRings />;
    case "goals":
      return <GoalBars />;
    case "year":
      return <YearProgress />;
    case "lifeweeks":
      return <LifeWeeks size={size} />;
    case "countdown":
      return <Countdowns />;
    case "quote":
      return <Quote />;
    case "score":
      return <Score />;
    case "water":
      return <Water />;
    case "mood":
      return <Mood />;
    case "sleep":
      return <Sleep />;
  }
}

function W({ children }: { children: ReactNode }) {
  return <div className="w-body">{children}</div>;
}

function Top3() {
  const s = useAppState();
  const tasks = dayTasks(s, dayKey());
  let top = tasks.filter((t) => t.top3);
  if (!top.length) top = tasks.slice(0, 3);
  return (
    <W>
      {top.length === 0 && <div className="muted">No tasks yet. Add them on the Today tab.</div>}
      {top.map((t) => {
        const a = s.areas.find((x) => x.id === t.areaId);
        return (
          <div key={t.id} className={`w-task ${t.done ? "done" : ""}`}>
            <Check checked={!!t.done} onChange={() => toggleDone(t.id)} color={a?.color} />
            <span>{t.title}</span>
          </div>
        );
      })}
    </W>
  );
}

function nextAlarm(s: ReturnType<typeof useAppState>, now: Date) {
  let best: { label: string; at: Date } | null = null;
  for (const a of s.alarms) {
    if (!a.enabled) continue;
    const [h, m] = a.time.split(":").map(Number);
    for (let i = 0; i < 8; i++) {
      const d = addDays(now, i);
      d.setHours(h, m, 0, 0);
      if (d <= now) continue;
      if (a.days.length && !a.days.includes(d.getDay())) continue;
      if (!best || d < best.at) best = { label: a.label, at: d };
      break;
    }
  }
  return best;
}

function Clock() {
  const s = useAppState();
  const now = new Date(useNow(1000));
  const n = nextAlarm(s, now);
  return (
    <W>
      <div className="w-clock">{hhmm(now)}</div>
      <div className="muted">{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</div>
      {n && (
        <div className="w-next">
          <AlarmClock size={13} /> {n.label} · {n.at.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
          {n.at.getDate() !== now.getDate() ? ` ${n.at.toLocaleDateString("en-IN", { weekday: "short" })}` : ""}
        </div>
      )}
    </W>
  );
}

function Focus({ size }: { size: string }) {
  const s = useAppState();
  useNow(500);
  const t = s.timer;
  const goal = s.goals.find((g) => g.id === t.goalId);
  const rem = timerRemaining(t);
  const frac = t.durationSec ? 1 - rem / t.durationSec : 0;
  const color = t.phase === "focus" ? "var(--accent)" : "var(--good)";
  return (
    <W>
      <div className="w-focus">
        <Ring value={t.running ? frac : 0} size={size === "s" ? 70 : 96} stroke={7} color={color}>
          <span className="w-time">{t.running ? fmtClock(rem) : fmtClock(t.durationSec)}</span>
        </Ring>
        <div className="w-focus-side">
          <div className="muted small">{t.running ? (t.phase === "focus" ? "Focusing on" : "Break") : "Ready"}</div>
          <div className="w-goal">{goal?.title ?? "No goal picked"}</div>
          <div className="w-btns">
            {!t.running && <button className="btn primary sm" onClick={() => startFocus(t.mode, t.goalId)}>Start</button>}
            {t.running && !t.paused && <button className="btn sm" onClick={pauseTimer}>Pause</button>}
            {t.running && t.paused && <button className="btn primary sm" onClick={resumeTimer}>Resume</button>}
            {t.running && <button className="btn ghost sm" onClick={stopTimer}>Stop</button>}
          </div>
        </div>
      </div>
    </W>
  );
}

function Habits() {
  const s = useAppState();
  const hs = activeHabits(s);
  const today = dayKey();
  return (
    <W>
      {hs.length === 0 && <div className="muted">No habits yet. Add a habit-type goal.</div>}
      {hs.map((h) => {
        const a = s.areas.find((x) => x.id === h.areaId);
        const st = habitStreak(h);
        return (
          <div key={h.id} className="w-task">
            <Check checked={!!h.log?.includes(today)} onChange={() => toggleHabit(h.id)} color={a?.color} />
            <span className="grow">{h.title}</span>
            {st > 0 && <span className="chip"><Flame size={11} /> {st}</span>}
          </div>
        );
      })}
    </W>
  );
}

function WeekRings() {
  const s = useAppState();
  const wk = weekKey();
  const gs = s.goals.filter((g) => g.level === "week" && g.period === wk).slice(0, 5);
  return (
    <W>
      {gs.length === 0 && <div className="muted">No week priorities yet.</div>}
      <div className="w-rings">
        {gs.map((g) => {
          const a = s.areas.find((x) => x.id === g.areaId);
          return (
            <div key={g.id} className="w-ring" title={g.title}>
              <Ring value={progress(s, g)} size={56} stroke={6} color={a?.color} />
              <div className="small ellipsis">{g.title}</div>
            </div>
          );
        })}
      </div>
    </W>
  );
}

function GoalBars() {
  const s = useAppState();
  const y = String(new Date().getFullYear());
  const gs = s.goals.filter((g) => g.level === "year" && g.period === y).slice(0, 5);
  const el = yearElapsed();
  return (
    <W>
      {gs.length === 0 && <div className="muted">No year goals yet.</div>}
      {gs.map((g) => {
        const a = s.areas.find((x) => x.id === g.areaId);
        const p = pace(s, g);
        return (
          <div key={g.id} className="w-goalbar">
            <div className="w-goalbar-top">
              <span className="ellipsis"><AreaIcon icon={a?.icon} size={13} color={a?.color} /> {g.title}</span>
              {g.type === "number" ? (
                <button className="mini" title="Log +1" onClick={() => logNumber(g.id, 1)}>+1</button>
              ) : null}
              <span className={`small pace-text-${p}`}>{Math.round(progress(s, g) * 100)}%</span>
            </div>
            <Bar value={progress(s, g)} marker={el} color={a?.color} height={6} />
          </div>
        );
      })}
    </W>
  );
}

function YearProgress() {
  const s = useAppState();
  const y = String(new Date().getFullYear());
  const el = yearElapsed();
  const gp = goalsProgressForYear(s, y);
  return (
    <W>
      <div className="w-year">
        <div>
          <div className="muted small">{y} gone</div>
          <div className="big">{Math.round(el * 100)}%</div>
          <Bar value={el} color="var(--muted)" />
        </div>
        <div>
          <div className="muted small">Goals done</div>
          <div className="big" style={{ color: gp + 0.1 < el ? "var(--warn)" : "var(--good)" }}>{Math.round(gp * 100)}%</div>
          <Bar value={gp} color={gp + 0.1 < el ? "var(--warn)" : "var(--good)"} />
        </div>
      </div>
      <div className="muted small">{gp + 0.1 < el ? "Behind the year. One focused hour today helps." : "You're keeping pace with the year."}</div>
    </W>
  );
}

function LifeWeeks({ size }: { size: string }) {
  const s = useAppState();
  const birth = parseDay(s.settings.birthDate);
  const lived = Math.floor(daysBetween(birth, new Date()) / 7);
  const total = s.settings.lifeYears * 52;
  const cols = 52;
  const rows = s.settings.lifeYears;
  const cell = size === "l" ? 4 : size === "s" ? 2 : 3;
  return (
    <W>
      <svg width={cols * cell} height={rows * cell} className="lifeweeks">
        {Array.from({ length: total }, (_, i) => (
          <rect key={i} x={(i % cols) * cell} y={Math.floor(i / cols) * cell} width={cell - 0.6} height={cell - 0.6} fill={i < lived ? "var(--accent)" : i === lived ? "var(--warn)" : "var(--track)"} />
        ))}
      </svg>
      <div className="muted small">
        Week {lived.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} · {Math.round((lived / total) * 100)}% lived
      </div>
    </W>
  );
}

function Countdowns() {
  const s = useAppState();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const list = [...s.countdowns].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <W>
      {list.slice(0, 3).map((c) => {
        const d = daysBetween(new Date(), parseDay(c.date));
        return (
          <div key={c.id} className="w-count">
            <span className="big">{d}</span>
            <span>
              {d === 1 ? "day" : "days"} to <b>{c.title}</b>
            </span>
            <button className="icon-btn small" title="Remove" onClick={() => update((x) => void (x.countdowns = x.countdowns.filter((y) => y.id !== c.id)))}><X size={13} /></button>
          </div>
        );
      })}
      {adding ? (
        <div className="w-add">
          <input placeholder="Exam, launch, trip" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <button
            className="btn primary sm"
            onClick={() => {
              if (title && date) update((x) => void x.countdowns.push({ id: uid(), title, date }));
              setAdding(false);
              setTitle("");
              setDate("");
            }}
          >
            Add
          </button>
        </div>
      ) : (
        <button className="btn ghost sm" onClick={() => setAdding(true)}>+ Countdown</button>
      )}
    </W>
  );
}

function Quote() {
  const s = useAppState();
  useNow(60000);
  const q = pickQuote(s.quoteSettings, s.quotes);
  return (
    <W>
      <div className="w-quote">“{q ? q.t : "Turn on quotes in Settings."}”</div>
      {q && s.quoteSettings.hindi && q.hi && <div className="w-quote-hi">{q.hi}</div>}
      {q?.a && q.a !== "GoalStack" && <div className="w-quote-by">{q.a}</div>}
    </W>
  );
}

function Score() {
  const s = useAppState();
  const d = dayScore(s);
  const st = streak(s);
  const won = d.score >= s.settings.dayWonAt;
  return (
    <W>
      <div className="w-score" onClick={() => showMain()}>
        <Ring value={d.score / 100} size={84} stroke={8} color={won ? "var(--good)" : "var(--accent)"}>
          <b className="big">{d.score}</b>
        </Ring>
        <div>
          <div>{won ? "Day won" : `${s.settings.dayWonAt - d.score} to win the day`}</div>
          <div className="muted small">
            Top 3 {d.top3Done}/{d.top3Total} · Habits {d.habitsDone}/{d.habitsTotal}
          </div>
          <div className="muted small">
            Focus {d.focusMin}/{d.focusTarget} min
          </div>
          <div className="chip"><Flame size={11} /> {st} day streak</div>
        </div>
      </div>
    </W>
  );
}

// ---------- Wellbeing tiles ----------
type WB = { water?: number; mood?: number; sleep?: number };
function setWB(day: string, patch: Partial<WB>) {
  update((d) => {
    d.wellbeing = d.wellbeing ?? {};
    d.wellbeing[day] = { ...(d.wellbeing[day] ?? {}), ...patch };
  });
}
function lastDays(n: number) {
  return Array.from({ length: n }, (_, i) => dayKey(addDays(new Date(), i - n + 1)));
}
const WATER_GOAL = 8;

function Water() {
  const s = useAppState();
  const k = dayKey();
  const n = s.wellbeing?.[k]?.water ?? 0;
  return (
    <W>
      <div className="wb-row">
        <Ring value={n / WATER_GOAL} size={64} stroke={7} color="#7cc4f0">
          <GlassWater size={20} color="#7cc4f0" />
        </Ring>
        <div className="wb-main">
          <div className="wb-big">{n}<small> / {WATER_GOAL}</small></div>
          <div className="muted small">{n >= WATER_GOAL ? "Goal reached" : `${WATER_GOAL - n} glass${WATER_GOAL - n === 1 ? "" : "es"} to go`}</div>
        </div>
      </div>
      <div className="wb-btns">
        <button className="btn ghost sm" onClick={() => setWB(k, { water: Math.max(0, n - 1) })} aria-label="One glass less"><Minus size={14} /></button>
        <button className="btn sm accent" onClick={() => setWB(k, { water: Math.min(20, n + 1) })}><Plus size={14} /> Glass</button>
      </div>
    </W>
  );
}

const MOODS = [
  { v: 1, label: "Low", Icon: Frown },
  { v: 2, label: "Meh", Icon: Annoyed },
  { v: 3, label: "Okay", Icon: Meh },
  { v: 4, label: "Good", Icon: Smile },
  { v: 5, label: "Great", Icon: Laugh },
];
function Mood() {
  const s = useAppState();
  const k = dayKey();
  const cur = s.wellbeing?.[k]?.mood;
  const week = lastDays(7).map((d) => s.wellbeing?.[d]?.mood ?? 0);
  return (
    <W>
      <div className="wb-moods">
        {MOODS.map(({ v, label, Icon }) => (
          <button key={v} className={`wb-mood ${cur === v ? "on" : ""}`} onClick={() => setWB(k, { mood: v })} title={label}>
            <Icon size={22} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="wb-spark" title="Last 7 days">
        {week.map((m, i) => <i key={i} style={{ height: `${m ? 20 + m * 16 : 6}%`, opacity: m ? 1 : 0.35 }} />)}
      </div>
    </W>
  );
}

function Sleep() {
  const s = useAppState();
  const k = dayKey();
  const cur = s.wellbeing?.[k]?.sleep;
  const week = lastDays(7).map((d) => s.wellbeing?.[d]?.sleep ?? 0);
  const logged = week.filter(Boolean);
  const avg = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0;
  return (
    <W>
      <div className="wb-row">
        <Moon size={26} color="#b7a8f0" />
        <div className="wb-main">
          <div className="wb-big">{cur ? cur : "–"}<small> h last night</small></div>
          <div className="muted small">{avg ? `${avg.toFixed(1)} h average this week` : "Log your sleep each morning"}</div>
        </div>
      </div>
      <div className="wb-chips">
        {[5, 6, 7, 8, 9].map((h) => (
          <button key={h} className={`wb-chip ${cur === h ? "on" : ""}`} onClick={() => setWB(k, { sleep: h })}>{h}h</button>
        ))}
      </div>
    </W>
  );
}
