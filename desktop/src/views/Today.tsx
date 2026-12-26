import { useState } from "react";
import { useAppState, update } from "../lib/store";
import { Goal, WidgetKind } from "../lib/model";
import { addDays, dayKey, periodLabel } from "../lib/dates";
import { dayScore, dayTasks, streak } from "../lib/progress";
import { carryOver, quickAdd } from "../lib/actions";
import { GoalCard } from "../components/GoalCard";
import { GoalEditor, newGoal } from "../components/GoalEditor";
import { Section, Empty } from "../components/ui";
import { Hero } from "../components/Hero";
import { WeeklyReview, reviewDue } from "../components/WeeklyReview";
import { ShareCard } from "../components/ShareCard";
import { HabitTiles } from "../components/HabitTiles";
import { WIDGET_INFO, WidgetBody } from "../widgets/registry";
import { addDesktopWidget } from "../widgets/desktop";
import { ChevronLeft, ChevronRight, Flame, Share2, GripVertical, Pin, Star, Timer, X, Zap } from "lucide-react";

export function Today() {
  const s = useAppState();
  const today = dayKey();
  const [day, setDay] = useState(today);
  const [edit, setEdit] = useState<{ g: Goal; isNew?: boolean } | null>(null);
  const [text, setText] = useState("");
  const [share, setShare] = useState(false);
  const [review, setReview] = useState<string | null>(null);
  const due = reviewDue(s);
  const tasks = dayTasks(s, day).sort((a, b) => Number(!!b.top3) - Number(!!a.top3) || Number(!!a.done) - Number(!!b.done));
  const sc = dayScore(s, day);
  const st = streak(s);
  const yesterday = dayKey(addDays(new Date(), -1));
  const leftover = dayTasks(s, yesterday).filter((t) => !t.done);
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="view">
      <Hero>
        <h1 className="hero-title">
          {hello}
          {s.settings.name ? `, ${s.settings.name}` : ""}
        </h1>
        <div className="period-nav hero-date">
          <button className="icon-btn" onClick={() => setDay(dayKey(addDays(new Date(day), -1)))} aria-label="Previous day"><ChevronLeft size={18} /></button>
          <span>{day === today ? "Today · " : ""}{periodLabel("day", day)}</span>
          <button className="icon-btn" onClick={() => setDay(dayKey(addDays(new Date(day), 1)))} aria-label="Next day"><ChevronRight size={18} /></button>
          {day !== today && <button className="btn ghost sm" onClick={() => setDay(today)}>Today</button>}
        </div>
        <div className="hero-pills">
          <span className="pill amber"><Flame size={14} /> {st} day streak</span>
          <span className={`pill ${sc.score >= s.settings.dayWonAt ? "mint" : "lav"}`}><Zap size={14} /> {sc.score} points {sc.score >= s.settings.dayWonAt ? "· day won" : "today"}</span>
          <span className="pill ice"><Timer size={14} /> {sc.focusMin} / {sc.focusTarget} min focus</span>
          <button className="pill pill-btn" onClick={() => setShare(true)}><Share2 size={14} /> Share my day</button>
        </div>
      </Hero>

      {day === today && due && (
        <div className="banner">
          Your weekly review is ready. It takes two minutes and sets up next week.
          <button className="btn sm accent" onClick={() => setReview(due)}>Start review</button>
        </div>
      )}

      {day === today && leftover.length > 0 && (
        <div className="banner">
          {leftover.length} unfinished task{leftover.length > 1 ? "s" : ""} from yesterday.
          <button className="btn sm" onClick={() => carryOver(yesterday)}>Move to today</button>
        </div>
      )}

      <Section
        title="Today's plan"
        right={
          <button className="btn sm" onClick={() => setEdit({ g: { ...newGoal("day", day), areaId: s.areas[0]?.id ?? "" }, isNew: true })}>
            + Task
          </button>
        }
      >
        <div className="quick">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Quick add: “call bank tomorrow 10:30 #money !”  (! = top 3)"
            onKeyDown={(e) => {
              if (e.key === "Enter" && text.trim()) {
                quickAdd(day === today ? text : `${text}`);
                setText("");
              }
            }}
          />
        </div>
        {tasks.length === 0 ? (
          <Empty>Nothing planned for this day. Pick your top 3: the tasks that would make the day a win.</Empty>
        ) : (
          <div className="goal-list">
            {tasks.map((t) => (
              <GoalCard key={t.id} goal={t} onEdit={(g) => setEdit({ g })} showParent />
            ))}
          </div>
        )}
        <div className="muted small hint"><Star size={12} className="star-inline" fill="currentColor" /> marks a top-3 task. Link a task to a week priority so finishing it moves your bigger goals.</div>
      </Section>

      <HabitTiles />

      <Dashboard />

      {edit && <GoalEditor goal={edit.g} isNew={edit.isNew} onClose={() => setEdit(null)} />}
      {share && <ShareCard onClose={() => setShare(false)} />}
      {review && <WeeklyReview week={review} onClose={() => setReview(null)} />}
    </div>
  );
}

function Dashboard() {
  const s = useAppState();
  const order = s.settings.dashboard;
  const [drag, setDrag] = useState<WidgetKind | null>(null);
  const [msg, setMsg] = useState("");
  const hidden = (Object.keys(WIDGET_INFO) as WidgetKind[]).filter((k) => !order.includes(k));

  const move = (from: WidgetKind, to: WidgetKind) => {
    if (from === to) return;
    update((d) => {
      const o = d.settings.dashboard.filter((k) => k !== from);
      o.splice(o.indexOf(to), 0, from);
      d.settings.dashboard = o;
    });
  };

  return (
    <Section
      title="Dashboard"
      right={
        hidden.length > 0 ? (
          <select
            className="sm"
            value=""
            onChange={(e) => e.target.value && update((d) => void d.settings.dashboard.push(e.target.value as WidgetKind))}
          >
            <option value="">+ Add widget</option>
            {hidden.map((k) => (
              <option key={k} value={k}>
                {WIDGET_INFO[k].title}
              </option>
            ))}
          </select>
        ) : undefined
      }
    >
      {msg && <div className="banner">{msg}</div>}
      <div className="dash">
        {order.map((k) => (
          <div
            key={k}
            className={`card widget-card ${k === "lifeweeks" ? "tall" : ""} ${drag === k ? "dragging" : ""}`}
            draggable
            onDragStart={() => setDrag(k)}
            onDragEnd={() => setDrag(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drag && move(drag, k)}
          >
            <div className="card-head">
              <span className="drag-handle" title="Drag to rearrange"><GripVertical size={15} /></span>
              <span className="card-title">{WIDGET_INFO[k].title}</span>
              <button
                className="icon-btn"
                title="Pin to desktop"
                onClick={async () => {
                  const ok = await addDesktopWidget(k);
                  setMsg(ok ? `“${WIDGET_INFO[k].title}” is now on your desktop. Drag it by its title bar.` : "Desktop widgets work in the installed Windows app. In the browser preview they stay on this dashboard.");
                  window.setTimeout(() => setMsg(""), 5000);
                }}
              >
                <Pin size={15} />
              </button>
              <button className="icon-btn" title="Hide from dashboard" onClick={() => update((d) => void (d.settings.dashboard = d.settings.dashboard.filter((x) => x !== k)))} aria-label="Hide from dashboard">
                <X size={15} />
              </button>
            </div>
            <WidgetBody kind={k} />
          </div>
        ))}
      </div>
    </Section>
  );
}
