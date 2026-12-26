import { AppState, Goal } from "./model";
import { dayKey, periodElapsed, periodRange, addDays, parseDay, weekKey } from "./dates";

/** How many habit check-ins are expected for a habit goal over its whole period. */
function habitExpected(g: Goal): number {
  const per = g.perWeek ?? 7;
  if (g.level === "day") return 1;
  if (g.level === "life") return per * 52;
  const [s, e] = periodRange(g.level, g.period);
  const weeks = (e.getTime() - s.getTime()) / (7 * 86400000);
  return Math.max(1, Math.round(per * weeks));
}

function habitDone(g: Goal): number {
  if (!g.log) return 0;
  if (g.level === "life") return g.log.length;
  const [s, e] = periodRange(g.level, g.period);
  return g.log.filter((k) => {
    const d = parseDay(k);
    return d >= s && d < e;
  }).length;
}

export function childrenOf(state: AppState, id: string): Goal[] {
  return state.goals.filter((g) => g.parentId === id);
}

/** Progress of one goal, 0..1. Measurable goals use their own numbers; yes/no goals roll up their children. */
export function progress(state: AppState, g: Goal, depth = 0): number {
  if (depth > 8) return 0;
  switch (g.type) {
    case "number":
      return g.target ? clamp((g.current ?? 0) / g.target) : 0;
    case "checklist": {
      const steps = g.steps ?? [];
      return steps.length ? steps.filter((s) => s.done).length / steps.length : 0;
    }
    case "habit":
      return clamp(habitDone(g) / habitExpected(g));
    default: {
      if (g.done) return 1;
      const kids = childrenOf(state, g.id);
      if (!kids.length) return 0;
      const total = kids.reduce((a, k) => a + (k.weight || 1), 0);
      return kids.reduce((a, k) => a + progress(state, k, depth + 1) * (k.weight || 1), 0) / total;
    }
  }
}

export type Pace = "done" | "ahead" | "on" | "behind" | "none";

/** Compare progress with how much of the period has passed. */
export function pace(state: AppState, g: Goal, now = new Date()): Pace {
  const p = progress(state, g);
  if (p >= 1) return "done";
  if (g.level === "life" || g.level === "day") return "none";
  const expected = periodElapsed(g.level, g.period, now);
  if (p >= expected + 0.1) return "ahead";
  if (p < expected - 0.1) return "behind";
  return "on";
}

export const PACE_LABEL: Record<Pace, string> = {
  done: "Done",
  ahead: "Ahead",
  on: "On pace",
  behind: "Behind",
  none: "",
};

export function areaProgress(state: AppState, areaId: string, yearKey: string): number {
  const gs = state.goals.filter((g) => g.areaId === areaId && g.level === "year" && g.period === yearKey);
  if (!gs.length) return 0;
  return gs.reduce((a, g) => a + progress(state, g), 0) / gs.length;
}

export function focusMinutesOn(state: AppState, day: string): number {
  const s = parseDay(day).getTime();
  const e = addDays(parseDay(day), 1).getTime();
  return state.sessions.filter((x) => x.start >= s && x.start < e).reduce((a, x) => a + x.minutes, 0);
}

/** Focus minutes for a goal and everything below it. */
export function focusMinutesForGoal(state: AppState, id: string): number {
  const ids = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const g of state.goals) if (g.parentId && ids.has(g.parentId) && !ids.has(g.id)) {
      ids.add(g.id);
      grew = true;
    }
  }
  return state.sessions.filter((s) => s.goalId && ids.has(s.goalId)).reduce((a, s) => a + s.minutes, 0);
}

/** Habit goals that are active today (their period contains today). */
export function activeHabits(state: AppState, now = new Date()): Goal[] {
  return state.goals.filter((g) => {
    if (g.type !== "habit") return false;
    if (g.level === "life") return true;
    const [s, e] = periodRange(g.level, g.period);
    return now >= s && now < e;
  });
}

export function dayTasks(state: AppState, day: string): Goal[] {
  return state.goals.filter((g) => g.level === "day" && g.period === day);
}

export interface DayScore {
  score: number;
  top3Done: number;
  top3Total: number;
  habitsDone: number;
  habitsTotal: number;
  focusMin: number;
  focusTarget: number;
  /** Phone parts, present only when a paired phone reported this day. */
  alarm?: "won" | "emergency";
  reels?: number;
  reelBudget?: number;
}

/**
 * Shared day score 0..100, the same on the PC and the phone:
 * top 3 (30), habits (25), focus minutes vs target (20), morning alarm proved (15), under the reel budget (10).
 * Parts with nothing to measure are left out and the rest re-weighted, so a PC-only user loses nothing.
 */
export function dayScore(state: AppState, day = dayKey()): DayScore {
  const tasks = dayTasks(state, day);
  const top = tasks.filter((t) => t.top3);
  const top3Total = top.length;
  const top3Done = top.filter((t) => t.done).length;
  const habits = activeHabits(state, parseDay(day));
  const habitsTotal = habits.length;
  const habitsDone = habits.filter((h) => h.log?.includes(day)).length;
  const focusMin = focusMinutesOn(state, day);
  const focusTarget = state.settings.focusTargetMin;
  const parts: [number, number][] = [];
  const phone = state.phoneDays?.[day];
  if (top3Total) parts.push([30, top3Done / top3Total]);
  else if (tasks.length) parts.push([30, tasks.filter((t) => t.done).length / tasks.length]);
  if (habitsTotal) parts.push([25, habitsDone / habitsTotal]);
  if (focusTarget > 0) parts.push([20, clamp(focusMin / focusTarget)]);
  if (phone?.alarm) parts.push([15, phone.alarm === "won" ? 1 : 0]);
  if (phone && phone.reelBudget && phone.reelBudget > 0 && phone.reels != null)
    parts.push([10, phone.reels <= phone.reelBudget ? 1 : clamp(1 - (phone.reels - phone.reelBudget) / phone.reelBudget)]);
  const w = parts.reduce((a, p) => a + p[0], 0);
  const score = w ? Math.round((parts.reduce((a, p) => a + p[0] * p[1], 0) / w) * 100) : 0;
  return { score, top3Done, top3Total, habitsDone, habitsTotal, focusMin, focusTarget, alarm: phone?.alarm, reels: phone?.reels, reelBudget: phone?.reelBudget };
}

export function scoreFor(state: AppState, day: string): number {
  if (day === dayKey()) return dayScore(state, day).score;
  return state.scoreHistory[day] ?? dayScore(state, day).score;
}

/** Consecutive days won, counting back from today (today counts only once it is won). */
export function streak(state: AppState): number {
  let n = 0;
  let d = new Date();
  const won = (k: string) => scoreFor(state, k) >= state.settings.dayWonAt;
  if (!won(dayKey(d))) d = addDays(d, -1);
  for (let i = 0; i < 3650; i++) {
    if (!won(dayKey(d))) break;
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function habitStreak(g: Goal): number {
  const set = new Set(g.log ?? []);
  let d = new Date();
  if (!set.has(dayKey(d))) d = addDays(d, -1);
  let n = 0;
  while (set.has(dayKey(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function habitThisWeek(g: Goal, now = new Date()): number {
  const wk = weekKey(now);
  return (g.log ?? []).filter((k) => weekKey(parseDay(k)) === wk).length;
}

export function yearElapsed(now = new Date()): number {
  return periodElapsed("year", String(now.getFullYear()), now);
}

export function goalsProgressForYear(state: AppState, year: string): number {
  const gs = state.goals.filter((g) => g.level === "year" && g.period === year);
  if (!gs.length) return 0;
  return gs.reduce((a, g) => a + progress(state, g), 0) / gs.length;
}

/** The first day the app was used (earliest goal or session). */
export function firstDay(state: AppState): string {
  const times = [...state.goals.map((g) => g.createdAt), ...state.sessions.map((x) => x.start)].filter(Boolean);
  return dayKey(times.length ? new Date(Math.min(...times)) : new Date());
}

export function clamp(x: number, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, x));
}

export function pct(x: number) {
  return `${Math.round(x * 100)}%`;
}
