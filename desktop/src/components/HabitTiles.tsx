import { useState } from "react";
import { useAppState } from "../lib/store";
import { Goal } from "../lib/model";
import { dayKey } from "../lib/dates";
import { activeHabits, habitStreak, habitThisWeek } from "../lib/progress";
import { startFocus, toggleHabit } from "../lib/actions";
import { GoalEditor, newGoal } from "./GoalEditor";
import { Section } from "./ui";
import { Check, Flame, Play, Plus } from "lucide-react";
import { AreaIcon } from "./Icon";

export function HabitTiles() {
  const s = useAppState();
  const [edit, setEdit] = useState<{ g: Goal; isNew?: boolean } | null>(null);
  const today = dayKey();
  const habits = activeHabits(s);
  return (
    <Section title="Habits">
      <div className="habit-tiles">
        {habits.map((h) => {
          const a = s.areas.find((x) => x.id === h.areaId);
          const done = !!h.log?.includes(today);
          const streak = habitStreak(h);
          const week = habitThisWeek(h);
          const target = h.perWeek ?? 7;
          return (
            <div key={h.id} className={`habit-tile ${done ? "done" : ""}`} style={{ ["--c" as string]: a?.color ?? "var(--accent)" }}>
              <div className="ht-top">
                <button className={`ht-check ${done ? "on" : ""}`} onClick={() => toggleHabit(h.id)} aria-pressed={done} aria-label={done ? "Mark not done" : "Mark done today"}>
                  {done ? <Check size={16} strokeWidth={3} /> : null}
                </button>
                <span className="ht-icon"><AreaIcon icon={a?.icon} size={18} color={a?.color} /></span>
                <span className="grow" />
                <span className={`ht-flame ${streak ? "" : "cold"}`} title="Day streak"><Flame size={14} /> {streak}</span>
              </div>
              <div className="ht-title" onClick={() => setEdit({ g: h })}>{h.title}</div>
              <div className="ht-progress">
                <div className="ht-bar">
                  <div style={{ width: `${Math.min(1, week / target) * 100}%` }} />
                </div>
                <span className="muted small">
                  {week} / {target} this week
                </span>
              </div>
              <button className="btn sm ht-start" onClick={() => startFocus(s.timer.mode, h.id)}><Play size={12} fill="currentColor" /> Start</button>
            </div>
          );
        })}
        <button className="habit-tile add" onClick={() => setEdit({ g: { ...newGoal("year", undefined, undefined, s.areas[0]?.id), type: "habit", perWeek: 4, log: [] }, isNew: true })}>
          <Plus size={26} strokeWidth={1.6} />
          <span>{habits.length ? "Add another" : "Add a habit"}</span>
        </button>
      </div>
      {edit && <GoalEditor goal={edit.g} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </Section>
  );
}
