// Date helpers. All period keys use local time.
//   day   -> 2026-12-26
//   week  -> 2026-W52 (ISO week, Monday start)
//   month -> 2026-12
//   year  -> 2026
//   life  -> life

export type Level = "life" | "year" | "month" | "week" | "day";
export const LEVELS: Level[] = ["life", "year", "month", "week", "day"];
export const LEVEL_LABEL: Record<Level, string> = {
  life: "Life",
  year: "Year",
  month: "Month",
  week: "Week",
  day: "Day",
};

const pad = (n: number) => String(n).padStart(2, "0");

export function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** ISO week number and its year. */
export function isoWeek(d: Date): { year: number; week: number } {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: t.getUTCFullYear(), week };
}

export function weekKey(d: Date = new Date()): string {
  const { year, week } = isoWeek(d);
  return `${year}-W${pad(week)}`;
}
export function monthKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function yearKey(d: Date = new Date()): string {
  return String(d.getFullYear());
}

export function periodKey(level: Level, d: Date = new Date()): string {
  switch (level) {
    case "day":
      return dayKey(d);
    case "week":
      return weekKey(d);
    case "month":
      return monthKey(d);
    case "year":
      return yearKey(d);
    default:
      return "life";
  }
}

/** Monday of the given ISO week key. */
export function weekStart(key: string): Date {
  const [y, w] = key.split("-W").map(Number);
  const jan4 = new Date(y, 0, 4);
  const day = jan4.getDay() || 7;
  const mondayW1 = addDays(jan4, 1 - day);
  return addDays(mondayW1, (w - 1) * 7);
}

/** Start (inclusive) and end (exclusive) of a period. */
export function periodRange(level: Level, key: string): [Date, Date] {
  switch (level) {
    case "day": {
      const s = parseDay(key);
      return [s, addDays(s, 1)];
    }
    case "week": {
      const s = weekStart(key);
      return [s, addDays(s, 7)];
    }
    case "month": {
      const [y, m] = key.split("-").map(Number);
      return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    }
    case "year": {
      const y = Number(key);
      return [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
    }
    default:
      return [new Date(2000, 0, 1), new Date(2100, 0, 1)];
  }
}

/** Fraction of the period that has passed (0..1). Life returns 0. */
export function periodElapsed(level: Level, key: string, now = new Date()): number {
  if (level === "life") return 0;
  const [s, e] = periodRange(level, key);
  const f = (now.getTime() - s.getTime()) / (e.getTime() - s.getTime());
  return Math.max(0, Math.min(1, f));
}

/** Move a period key by n steps. */
export function shiftPeriod(level: Level, key: string, n: number): string {
  const [s] = periodRange(level, key);
  switch (level) {
    case "day":
      return dayKey(addDays(s, n));
    case "week":
      return weekKey(addDays(s, n * 7));
    case "month":
      return monthKey(new Date(s.getFullYear(), s.getMonth() + n, 1));
    case "year":
      return String(s.getFullYear() + n);
    default:
      return key;
  }
}

/** The period key at the level above that contains this period's start. */
export function parentPeriod(level: Level, key: string): string {
  const [s] = periodRange(level, key);
  switch (level) {
    case "day":
      return weekKey(s);
    case "week": {
      // A week belongs to the month holding its Thursday (ISO rule).
      return monthKey(addDays(s, 3));
    }
    case "month":
      return yearKey(s);
    default:
      return "life";
  }
}

export function periodLabel(level: Level, key: string): string {
  const [s, e] = periodRange(level, key);
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", o);
  switch (level) {
    case "day":
      return fmt(s, { weekday: "long", day: "numeric", month: "long" });
    case "week":
      return `Week ${key.split("-W")[1]} · ${fmt(s, { day: "numeric", month: "short" })} – ${fmt(addDays(e, -1), { day: "numeric", month: "short" })}`;
    case "month":
      return fmt(s, { month: "long", year: "numeric" });
    case "year":
      return key;
    default:
      return "Life vision";
  }
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((parseDay(dayKey(b)).getTime() - parseDay(dayKey(a)).getTime()) / 86400000);
}

export function fmtClock(sec: number): string {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function hhmm(d: Date = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
