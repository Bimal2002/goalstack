import { Goal } from "../lib/model";
import { useAppState } from "../lib/store";
import { childrenOf, focusMinutesForGoal, habitThisWeek, pace, progress } from "../lib/progress";
import { logNumber, startFocus, toggleDone, toggleHabit, toggleStep, toggleTop3 } from "../lib/actions";
import { dayKey, periodElapsed, addDays } from "../lib/dates";
import { Bar, Check, PaceTag } from "./ui";
import { Bell, CornerLeftUp, Minus, Play, Plus, Star } from "lucide-react";
import { AreaIcon } from "./Icon";

export function GoalCard({ goal, onEdit, compact, showParent }: { goal: Goal; onEdit: (g: Goal) => void; compact?: boolean; showParent?: boolean }) {
  const s = useAppState();
  const area = s.areas.find((a) => a.id === goal.areaId);
  const color = area?.color ?? "var(--accent)";
  const p = progress(s, goal);
  const kids = childrenOf(s, goal.id);
  const parent = goal.parentId ? s.goals.find((x) => x.id === goal.parentId) : undefined;
  const fm = focusMinutesForGoal(s, goal.id);
  const expected = goal.level === "life" || goal.level === "day" ? undefined : periodElapsed(goal.level, goal.period);
  const isTask = goal.level === "day";

  return (
    <div className={`goal ${compact ? "compact" : ""} ${goal.done ? "is-done" : ""}`} style={{ ["--area" as string]: color }}>
      <div className="goal-main" onClick={() => onEdit(goal)}>
        {goal.type === "yesno" && <Check checked={!!goal.done} onChange={() => toggleDone(goal.id)} color={color} />}
        {goal.type === "habit" && <Check checked={!!goal.log?.includes(dayKey())} onChange={() => toggleHabit(goal.id)} color={color} />}
        <div className="goal-body">
          <div className="goal-title">
            <span className="area-dot" title={area?.name}><AreaIcon icon={area?.icon} size={15} color={color} /></span>
            <span className="t">{goal.title}</span>
            {isTask && (
              <button
                className={`star ${goal.top3 ? "on" : ""}`}
                title={goal.top3 ? "In today's top 3" : "Add to top 3"}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTop3(goal.id);
                }}
              >
                <Star size={15} fill={goal.top3 ? "currentColor" : "none"} />
              </button>
            )}
            {goal.remindAt && <span className="chip"><Bell size={11} /> {goal.remindAt}</span>}
          </div>
          {showParent && parent && <div className="goal-parent"><CornerLeftUp size={12} /> {parent.title}</div>}
          {!compact && goal.type === "number" && (
            <div className="goal-number" onClick={(e) => e.stopPropagation()}>
              <button className="mini" onClick={() => logNumber(goal.id, -1)} aria-label="Minus one"><Minus size={13} /></button>
              <span>
                {(goal.current ?? 0).toLocaleString("en-IN")} / {(goal.target ?? 0).toLocaleString("en-IN")} {goal.unit}
              </span>
              <button className="mini" onClick={() => logNumber(goal.id, 1)} aria-label="Plus one"><Plus size={13} /></button>
              <button
                className="mini"
                onClick={() => {
                  const v = prompt(`Add how much to “${goal.title}”?`, "1");
                  if (v && !isNaN(Number(v))) logNumber(goal.id, Number(v));
                }}
              >
                +…
              </button>
            </div>
          )}
          {!compact && goal.type === "habit" && <HabitWeek goal={goal} color={color} />}
          {!compact && goal.type === "checklist" && (
            <div className="steps" onClick={(e) => e.stopPropagation()}>
              {(goal.steps ?? []).map((st) => (
                <label key={st.id} className={st.done ? "done" : ""}>
                  <input type="checkbox" checked={st.done} onChange={() => toggleStep(goal.id, st.id)} /> {st.title}
                </label>
              ))}
            </div>
          )}
          {!isTask && (
            <div className="goal-meta">
              <Bar value={p} marker={expected} color={color} />
              <span className="goal-pct">{Math.round(p * 100)}%</span>
              <PaceTag pace={pace(s, goal)} />
              {kids.length > 0 && <span className="muted">{kids.length} linked</span>}
              {fm > 0 && <span className="muted">{fm >= 60 ? `${(fm / 60).toFixed(1)} h` : `${fm} min`} focus</span>}
            </div>
          )}
        </div>
      </div>
      {!goal.done && (
        <button className="icon-btn focus-btn" title="Start a focus session on this" onClick={() => startFocus(s.timer.mode === "stopwatch" ? "stopwatch" : s.timer.mode, goal.id)}>
          <Play size={15} fill="currentColor" />
        </button>
      )}
    </div>
  );
}

function HabitWeek({ goal, color }: { goal: Goal; color: string }) {
  const now = new Date();
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <div className="habit-week" onClick={(e) => e.stopPropagation()}>
      {days.map((d) => {
        const k = dayKey(d);
        const on = goal.log?.includes(k);
        return (
          <button key={k} className={`hday ${on ? "on" : ""} ${k === dayKey() ? "today" : ""}`} style={on ? { background: color } : undefined} onClick={() => toggleHabit(goal.id, k)} title={d.toDateString()}>
            {"MTWTFSS"[(d.getDay() + 6) % 7]}
          </button>
        );
      })}
      <span className="muted">
        {habitThisWeek(goal)}/{goal.perWeek ?? 7} this week
      </span>
    </div>
  );
}
