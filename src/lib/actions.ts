import { AppState, Goal, TimerMode, TimerPhase, uid } from "./model";
import { getState, update } from "./store";
import { dayKey, Level, periodKey } from "./dates";

// ---------- goals ----------

export function addGoal(p: Partial<Goal> & Pick<Goal, "title" | "level">): Goal {
  const g: Goal = {
    id: uid(),
    period: periodKey(p.level),
    areaId: getState().areas[0]?.id ?? "",
    weight: 1,
    type: "yesno",
    createdAt: Date.now(),
    ...p,
  };
  if (g.type === "habit" && !g.log) g.log = [];
  if (g.type === "checklist" && !g.steps) g.steps = [];
  update((s) => {
    s.goals.push(g);
  });
  return g;
}

export function saveGoal(g: Goal) {
  update((s) => {
    const i = s.goals.findIndex((x) => x.id === g.id);
    if (i >= 0) s.goals[i] = g;
    else s.goals.push(g);
  });
}

export function deleteGoal(id: string) {
  update((s) => {
    const gone = s.goals.find((g) => g.id === id);
    s.goals = s.goals.filter((g) => g.id !== id);
    // Children move up to the deleted goal's parent.
    s.goals.forEach((g) => {
      if (g.parentId === id) g.parentId = gone?.parentId;
    });
  });
}

/** Tick or untick a yes/no goal or task. A task with `adds` moves its number-type parent. */
export function toggleDone(id: string) {
  update((s) => {
    const g = s.goals.find((x) => x.id === id);
    if (!g) return;
    g.done = !g.done;
    if (g.adds && g.parentId) {
      const p = s.goals.find((x) => x.id === g.parentId);
      if (p && p.type === "number") {
        p.current = Math.max(0, (p.current ?? 0) + (g.done ? g.adds : -g.adds));
      }
    }
  });
}

export function toggleHabit(id: string, day = dayKey()) {
  update((s) => {
    const g = s.goals.find((x) => x.id === id);
    if (!g) return;
    g.log = g.log ?? [];
    g.log = g.log.includes(day) ? g.log.filter((d) => d !== day) : [...g.log, day];
  });
}

export function logNumber(id: string, delta: number) {
  update((s) => {
    const g = s.goals.find((x) => x.id === id);
    if (!g) return;
    g.current = Math.max(0, Math.round(((g.current ?? 0) + delta) * 100) / 100);
  });
}

export function toggleStep(goalId: string, stepId: string) {
  update((s) => {
    const st = s.goals.find((x) => x.id === goalId)?.steps?.find((x) => x.id === stepId);
    if (st) st.done = !st.done;
  });
}

export function toggleTop3(id: string) {
  update((s) => {
    const g = s.goals.find((x) => x.id === id);
    if (g) g.top3 = !g.top3;
  });
}

/** Move unfinished tasks from an earlier day to today. */
export function carryOver(fromDay: string) {
  const today = dayKey();
  update((s) => {
    s.goals.forEach((g) => {
      if (g.level === "day" && g.period === fromDay && !g.done) {
        g.period = today;
        g.reminded = false;
      }
    });
  });
}

/** Possible parents for a goal at `level` in period `key`: goals one level up (any period is allowed, current first). */
export function parentChoices(s: AppState, level: Level): Goal[] {
  const up: Record<Level, Level | null> = { day: "week", week: "month", month: "year", year: "life", life: null };
  const l = up[level];
  if (!l) return [];
  const cur = periodKey(l);
  return s.goals
    .filter((g) => g.level === l)
    .sort((a, b) => Number(b.period === cur) - Number(a.period === cur) || b.createdAt - a.createdAt);
}

// ---------- quick add ----------

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** "call bank tomorrow 10:30 #money !" -> a day task. `!` marks it top 3. */
export function quickAdd(text: string): Goal | null {
  let t = text.trim();
  if (!t) return null;
  const s = getState();
  let day = new Date();
  let areaId: string | undefined;
  let remindAt: string | undefined;
  let top3 = false;
  t = t.replace(/(^|\s)!(\s|$)/, () => {
    top3 = true;
    return " ";
  });
  t = t.replace(/#(\w+)/g, (_, tag: string) => {
    const a = s.areas.find((x) => x.name.toLowerCase().startsWith(tag.toLowerCase()) || x.id === tag.toLowerCase());
    if (a) areaId = a.id;
    return "";
  });
  t = t.replace(/\b(\d{1,2}):(\d{2})\b/, (_, h, m) => {
    remindAt = `${String(h).padStart(2, "0")}:${m}`;
    return "";
  });
  t = t.replace(/\b(today|tomorrow|tmrw|mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/i, (w) => {
    const k = w.toLowerCase();
    if (k.startsWith("tom") || k === "tmrw") day.setDate(day.getDate() + 1);
    else if (k !== "today") {
      const target = WEEKDAYS.indexOf(k.slice(0, 3));
      let diff = (target - day.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      day.setDate(day.getDate() + diff);
    }
    return "";
  });
  const title = t.replace(/\s+/g, " ").trim();
  if (!title) return null;
  return addGoal({ title, level: "day", period: dayKey(day), areaId: areaId ?? s.areas[0]?.id, remindAt, top3 });
}

// ---------- focus timer ----------

export function phaseLength(s: AppState, mode: TimerMode, phase: TimerPhase): number {
  const p = s.settings.pomodoro;
  const table: Record<TimerMode, [number, number, number]> = {
    pomodoro: [p.focus, p.short, p.long],
    deep50: [50, 10, 20],
    deep90: [90, 15, 30],
    custom: [s.settings.customMin, Math.max(3, Math.round(s.settings.customMin / 5)), 15],
    stopwatch: [0, 5, 15],
  };
  const [f, sh, lo] = table[mode];
  return (phase === "focus" ? f : phase === "break" ? sh : lo) * 60;
}

export function timerElapsed(t: AppState["timer"], now = Date.now()): number {
  return t.elapsedBefore + (t.running && !t.paused ? (now - t.startedAt) / 1000 : 0);
}

export function timerRemaining(t: AppState["timer"], now = Date.now()): number {
  return t.durationSec ? t.durationSec - timerElapsed(t, now) : timerElapsed(t, now);
}

export function startFocus(mode: TimerMode, goalId?: string, minutes?: number) {
  update((s) => {
    const dur = minutes ? minutes * 60 : phaseLength(s, mode, "focus");
    s.timer = {
      running: true,
      paused: false,
      mode: minutes && mode !== "stopwatch" ? "custom" : mode,
      phase: "focus",
      goalId,
      startedAt: Date.now(),
      durationSec: mode === "stopwatch" ? 0 : dur,
      elapsedBefore: 0,
      cycle: s.timer.mode === mode ? s.timer.cycle : 0,
      sessionStart: Date.now(),
    };
    if (minutes && mode !== "stopwatch") s.settings.customMin = minutes;
  });
}

export function pauseTimer() {
  update((s) => {
    if (!s.timer.running || s.timer.paused) return;
    s.timer.elapsedBefore = timerElapsed(s.timer);
    s.timer.paused = true;
  });
}

export function resumeTimer() {
  update((s) => {
    if (!s.timer.running || !s.timer.paused) return;
    s.timer.paused = false;
    s.timer.startedAt = Date.now();
  });
}

function logSession(s: AppState, minutes: number) {
  if (minutes < 1) return;
  s.sessions.push({
    id: uid(),
    goalId: s.timer.goalId,
    start: s.timer.sessionStart || Date.now() - minutes * 60000,
    end: Date.now(),
    minutes: Math.round(minutes),
    mode: s.timer.mode,
  });
}

/** Stop now. Focus time so far is kept. */
export function stopTimer() {
  update((s) => {
    if (s.timer.running && s.timer.phase === "focus") logSession(s, timerElapsed(s.timer) / 60);
    s.timer = { ...s.timer, running: false, paused: false, phase: "focus", elapsedBefore: 0, durationSec: phaseLength(s, s.timer.mode, "focus") };
  });
}

export function toggleFocus() {
  const t = getState().timer;
  if (!t.running) startFocus(t.mode, t.goalId);
  else if (t.paused) resumeTimer();
  else pauseTimer();
}

/** Called by the engine when a phase runs out. Returns what just finished. */
export function completePhase(): TimerPhase {
  const finished = getState().timer.phase;
  update((s) => {
    const t = s.timer;
    if (t.phase === "focus") {
      logSession(s, t.durationSec / 60);
      const cycle = t.cycle + 1;
      const long = t.mode === "pomodoro" && cycle % s.settings.pomodoro.every === 0;
      const phase: TimerPhase = long ? "long" : "break";
      s.timer = {
        ...t,
        cycle,
        phase,
        running: s.settings.autoStartBreaks,
        paused: false,
        startedAt: Date.now(),
        elapsedBefore: 0,
        durationSec: phaseLength(s, t.mode, phase),
      };
    } else {
      s.timer = {
        ...t,
        phase: "focus",
        running: false,
        paused: false,
        elapsedBefore: 0,
        startedAt: 0,
        durationSec: phaseLength(s, t.mode, "focus"),
      };
    }
  });
  return finished;
}
