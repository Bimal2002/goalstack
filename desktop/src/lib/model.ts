import { defaultQuoteSettings, type QuoteSettings } from "./quotes";
import { Level, periodKey, dayKey, addDays } from "./dates";
import { normaliseAreaIcon } from "../components/Icon";

export type GoalType = "yesno" | "number" | "checklist" | "habit";

export interface Area {
  id: string;
  name: string;
  color: string;
  icon: string;
  vision: string;
}

export interface Step {
  id: string;
  title: string;
  done: boolean;
}

export interface Goal {
  id: string;
  level: Level;
  /** Period key, see dates.ts (life | 2026 | 2026-12 | 2026-W52 | 2026-12-26). */
  period: string;
  title: string;
  areaId: string;
  parentId?: string;
  weight: number;
  type: GoalType;
  done?: boolean;
  /** number goals */
  current?: number;
  target?: number;
  unit?: string;
  /** checklist goals */
  steps?: Step[];
  /** habit goals: times per week, and the days it was done */
  perWeek?: number;
  log?: string[];
  /** day tasks */
  top3?: boolean;
  /** When ticked, add this much to a number-type parent. */
  adds?: number;
  /** Reminder time HH:MM for day tasks. */
  remindAt?: string;
  reminded?: boolean;
  notes?: string;
  createdAt: number;
  /** Last change time (ms), so the phone and the PC can tell which copy is newer. */
  mod?: number;
}

export interface FocusSession {
  id: string;
  goalId?: string;
  start: number;
  end: number;
  minutes: number;
  mode: string;
}

export type SoundId = "chime" | "bell" | "digital" | "birds" | "custom";

export interface Alarm {
  id: string;
  time: string; // HH:MM
  days: number[]; // 0 = Sunday ... 6 = Saturday; empty = once
  label: string;
  sound: SoundId;
  snoozeMin: number;
  enabled: boolean;
  /** ring = full window over everything, notify = quiet Windows notification */
  kind: "ring" | "notify";
  /** Start a focus session of this many minutes on today's first top-3 task. */
  startFocusMin?: number;
  lastFired?: string; // day key + time it last fired
  snoozedUntil?: number;
}

export interface Countdown {
  id: string;
  title: string;
  date: string; // day key
}

export type TimerMode = "pomodoro" | "deep50" | "deep90" | "custom" | "stopwatch";
export type TimerPhase = "focus" | "break" | "long";

export interface TimerState {
  running: boolean;
  paused: boolean;
  mode: TimerMode;
  phase: TimerPhase;
  goalId?: string;
  /** epoch ms when the current phase (re)started counting */
  startedAt: number;
  /** total length of this phase in seconds (0 for stopwatch) */
  durationSec: number;
  /** seconds already spent before the last resume */
  elapsedBefore: number;
  cycle: number;
  /** epoch ms when the focus phase first started (for logging) */
  sessionStart: number;
}

export type WidgetKind =
  | "top3"
  | "clock"
  | "focus"
  | "habits"
  | "week"
  | "goals"
  | "year"
  | "lifeweeks"
  | "countdown"
  | "quote"
  | "score"
  | "water"
  | "mood"
  | "sleep";

export interface DesktopWidget {
  id: string;
  kind: WidgetKind;
  x: number;
  y: number;
  size: "s" | "m" | "l";
  style: "glass" | "solid" | "minimal";
}

export type SceneId =
  | "aurora" | "particles" | "starfield" | "rain" | "waves" | "sunrise" | "focus" | "celebrate"
  | "mountains" | "fireflies" | "snow" | "mandala" | "diya" | "marigold" | "lotus"
  | "silk" | "bokeh" | "gradient" | "zen" | "neon" | "nebula" | "contours";

export interface WallpaperSettings {
  enabled: boolean;
  source: "scene" | "video" | "photo";
  scene: SceneId;
  videoSrc?: string;
  photoSrc?: string;
  /** Path on disk of the chosen photo, so it can also be set as the Windows wallpaper. */
  photoPath?: string;
  photoMotion: "kenburns" | "parallax" | "sparkle";
  byTimeOfDay: boolean;
  timeScenes: { morning: SceneId; day: SceneId; evening: SceneId; night: SceneId };
  focusScene: boolean;
  celebrate: boolean;
  info: { top3: boolean; year: boolean; countdown: boolean; quote: boolean; timer: boolean };
  infoPos: "tl" | "tr" | "bl" | "br" | "center";
  infoOpacity: number;
  fps: number;
  pauseOnBattery: boolean;
  pauseOnFullscreen: boolean;
  speed: number;
  hue: number;
}

export type Backdrop = "midnight" | "aurora" | "dusk" | "ocean" | "forest" | "graphite" | "sand" | "paper";
export type Accent = "amber" | "lavender" | "ice" | "mint" | "coral" | "rose";

export const BACKDROPS: { id: Backdrop; name: string; light?: boolean; swatch: [string, string, string] }[] = [
  { id: "midnight", name: "Midnight", swatch: ["#0d1017", "#1c2132", "#8f85c7"] },
  { id: "aurora", name: "Aurora", swatch: ["#08141a", "#103038", "#74c7b8"] },
  { id: "dusk", name: "Dusk", swatch: ["#170f1c", "#33203a", "#d98a7a"] },
  { id: "ocean", name: "Deep ocean", swatch: ["#07111f", "#0f2a44", "#68a9d4"] },
  { id: "forest", name: "Pine forest", swatch: ["#0b130f", "#1a2d22", "#9cc48a"] },
  { id: "graphite", name: "Graphite", swatch: ["#111113", "#232327", "#a1a1aa"] },
  { id: "sand", name: "Warm sand", light: true, swatch: ["#f3ede3", "#e6dccb", "#c9822f"] },
  { id: "paper", name: "Paper", light: true, swatch: ["#f6f7f9", "#e8ebf0", "#5b6294"] },
];
export const ACCENTS: { id: Accent; name: string; color: string; color2: string }[] = [
  { id: "amber", name: "Amber", color: "#e8a95a", color2: "#f4c265" },
  { id: "lavender", name: "Lavender", color: "#8f85c7", color2: "#b3abe6" },
  { id: "ice", name: "Ice", color: "#68a9d4", color2: "#9ccbea" },
  { id: "mint", name: "Mint", color: "#5fbfae", color2: "#8fdccd" },
  { id: "coral", name: "Coral", color: "#d97251", color2: "#ef9a7d" },
  { id: "rose", name: "Rose", color: "#d9768f", color2: "#efa3b5" },
];

export interface Settings {
  name: string;
  focusTargetMin: number;
  birthDate: string;
  lifeYears: number;
  currency: string;
  theme: "dark" | "light";
  backdrop: Backdrop;
  accent: Accent;
  onboarded: boolean;
  pomodoro: { focus: number; short: number; long: number; every: number };
  customMin: number;
  autoStartBreaks: boolean;
  guardEnabled: boolean;
  distracting: string[];
  /** Websites the focus guard pauses during focus (matched against the browser's page title). */
  blockedSites: string[];
  /** Screen language: English, or Hindi (main labels). */
  language?: "en" | "hi";
  /** Background sound for focus (generated noise). auto = play during focus sessions. */
  focusSound?: { kind: "white" | "pink" | "brown" | "rain" | "ocean"; volume: number; auto: boolean };
  startWithWindows: boolean;
  quickAddHotkey: string;
  focusHotkey: string;
  dashboard: WidgetKind[];
  dayWonAt: number;
}

export interface PhoneDay {
  /** "won" when the morning routine was proved, "emergency" when the alarm was stopped without it. */
  alarm?: "won" | "emergency";
  reels?: number;
  reelBudget?: number;
  reelMinutes?: number;
  /** When the phone last reported this day (ms). */
  at?: number;
}

export interface PairedPhone {
  id: string;
  name: string;
  key: string;
  pairedAt: number;
  lastSeen?: number;
}

export interface AppState {
  version: 1;
  areas: Area[];
  goals: Goal[];
  sessions: FocusSession[];
  alarms: Alarm[];
  countdowns: Countdown[];
  quotes: string[];
  /** Which quotes show on the wallpaper and the quote widget. */
  quoteSettings: QuoteSettings;
  customSound?: string; // data URL of the user's own sound
  timer: TimerState;
  widgets: DesktopWidget[];
  wallpaper: WallpaperSettings;
  settings: Settings;
  /** Day score kept per day once the day has ended, for the heatmap. */
  scoreHistory: Record<string, number>;
  /** What the paired phone reported per day: morning alarm result and short videos watched. */
  phoneDays: Record<string, PhoneDay>;
  /** The paired phone, if any. */
  phone?: PairedPhone;
  /** Goals deleted recently (id -> time), so a sync deletes them on the phone too. */
  deletedGoals: Record<string, number>;
  lastReview?: { day?: string; week?: string; month?: string };
  /** A shared focus session joined with a code (Focus with a friend). */
  friendFocus?: { start: number; min: number };
  /** Wellbeing tiles, by day: glasses of water, mood 1-5, hours slept the night before. */
  wellbeing?: Record<string, { water?: number; mood?: number; sleep?: number }>;
  /** Weekly review answers, by week key. */
  reviews?: Record<string, { well: string; change: string; at: number }>;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const DEFAULT_AREAS: Area[] = [
  { id: "health", name: "Health", color: "#74c7b8", icon: "heart-pulse", vision: "Strong, light and full of energy at 60." },
  { id: "career", name: "Career", color: "#68a9d4", icon: "briefcase", vision: "Build a product people love and pay for." },
  { id: "money", name: "Money", color: "#f4c265", icon: "wallet", vision: "Financially free, no debt, giving freely." },
  { id: "relationships", name: "Relationships", color: "#e58fa6", icon: "users", vision: "Present and kind with family and friends." },
  { id: "learning", name: "Learning", color: "#8f85c7", icon: "book-open", vision: "Read widely, keep learning new skills." },
  { id: "mind", name: "Mind", color: "#7fc4e0", icon: "brain", vision: "Calm, focused, grateful." },
  { id: "fun", name: "Fun", color: "#d97251", icon: "palette", vision: "Travel, art and play every month." },
];

export function defaultTimer(): TimerState {
  return {
    running: false,
    paused: false,
    mode: "pomodoro",
    phase: "focus",
    startedAt: 0,
    durationSec: 25 * 60,
    elapsedBefore: 0,
    cycle: 0,
    sessionStart: 0,
  };
}

export function defaultWallpaper(): WallpaperSettings {
  return {
    enabled: false,
    source: "scene",
    scene: "aurora",
    photoMotion: "kenburns",
    byTimeOfDay: false,
    timeScenes: { morning: "sunrise", day: "particles", evening: "waves", night: "starfield" },
    focusScene: true,
    celebrate: true,
    info: { top3: true, year: true, countdown: true, quote: true, timer: true },
    infoPos: "tr",
    infoOpacity: 0.85,
    fps: 30,
    pauseOnBattery: true,
    pauseOnFullscreen: true,
    speed: 1,
    hue: 0,
  };
}

export function defaultSettings(): Settings {
  return {
    name: "",
    focusTargetMin: 120,
    birthDate: "1995-01-01",
    lifeYears: 80,
    currency: "₹",
    theme: "dark",
    backdrop: "midnight",
    accent: "amber",
    onboarded: false,
    pomodoro: { focus: 25, short: 5, long: 15, every: 4 },
    customMin: 40,
    autoStartBreaks: true,
    guardEnabled: false,
    distracting: ["steam.exe", "WhatsApp.exe", "Discord.exe", "EpicGamesLauncher.exe"],
    blockedSites: ["youtube.com", "instagram.com", "facebook.com", "reddit.com", "netflix.com", "twitter.com"],
    startWithWindows: true,
    quickAddHotkey: "CommandOrControl+Alt+Space",
    focusHotkey: "CommandOrControl+Alt+F",
    dashboard: ["top3", "focus", "score", "habits", "week", "goals", "clock", "year", "countdown", "quote", "lifeweeks"],
    dayWonAt: 70,
  };
}

/** A small, editable example plan so the app is not empty on first run. */
export function sampleState(): AppState {
  const now = new Date();
  const y = periodKey("year", now);
  const m = periodKey("month", now);
  const w = periodKey("week", now);
  const d = periodKey("day", now);
  const t = Date.now();
  const g = (p: Partial<Goal> & Pick<Goal, "id" | "level" | "title" | "areaId">): Goal => ({
    period: periodKey(p.level, now),
    weight: 1,
    type: "yesno",
    createdAt: t,
    ...p,
  });
  const goals: Goal[] = [
    g({ id: "l-career", level: "life", title: "Run my own profitable product company", areaId: "career" }),
    g({ id: "l-health", level: "life", title: "Stay fit and healthy for life", areaId: "health" }),
    g({ id: "l-learn", level: "life", title: "Read 500 great books", areaId: "learning" }),
    g({ id: "y-launch", level: "year", period: y, title: "Launch GoalStack", areaId: "career", parentId: "l-career", type: "checklist",
      steps: [
        { id: uid(), title: "Concept and plan", done: true },
        { id: uid(), title: "Goal planner", done: false },
        { id: uid(), title: "Focus timer and alarms", done: false },
        { id: uid(), title: "Widgets and wallpaper", done: false },
        { id: uid(), title: "First 100 users", done: false },
      ] }),
    g({ id: "y-books", level: "year", period: y, title: "Read 24 books", areaId: "learning", parentId: "l-learn", type: "number", current: 3, target: 24, unit: "books" }),
    g({ id: "y-gym", level: "year", period: y, title: "Gym 4× a week", areaId: "health", parentId: "l-health", type: "habit", perWeek: 4, log: [] }),
    g({ id: "y-save", level: "year", period: y, title: "Save 3 lakh", areaId: "money", type: "number", current: 40000, target: 300000, unit: "₹" }),
    g({ id: "m-planner", level: "month", period: m, title: "Ship the goal planner", areaId: "career", parentId: "y-launch" }),
    g({ id: "m-books", level: "month", period: m, title: "Finish 2 books", areaId: "learning", parentId: "y-books", type: "number", current: 0, target: 2, unit: "books" }),
    g({ id: "w-views", level: "week", period: w, title: "Build Week, Month and Year views", areaId: "career", parentId: "m-planner" }),
    g({ id: "w-read", level: "week", period: w, title: "Read 100 pages", areaId: "learning", parentId: "m-books", type: "number", current: 20, target: 100, unit: "pages" }),
    g({ id: "d-1", level: "day", period: d, title: "Finish the Week view", areaId: "career", parentId: "w-views", top3: true, remindAt: "11:00" }),
    g({ id: "d-2", level: "day", period: d, title: "Read 20 pages", areaId: "learning", parentId: "w-read", top3: true, adds: 20 }),
    g({ id: "d-3", level: "day", period: d, title: "30 min walk", areaId: "health", top3: true }),
    g({ id: "d-4", level: "day", period: d, title: "Call the bank", areaId: "money" }),
  ];
  return {
    version: 1,
    areas: DEFAULT_AREAS,
    goals,
    sessions: [],
    alarms: [
      { id: uid(), time: "09:00", days: [1, 2, 3, 4, 5], label: "Start work", sound: "chime", snoozeMin: 5, enabled: true, kind: "ring", startFocusMin: 50 },
      { id: uid(), time: "13:00", days: [1, 2, 3, 4, 5], label: "Lunch break", sound: "bell", snoozeMin: 10, enabled: true, kind: "notify" },
      { id: uid(), time: "21:30", days: [0, 1, 2, 3, 4, 5, 6], label: "Plan tomorrow", sound: "birds", snoozeMin: 10, enabled: true, kind: "ring" },
    ],
    countdowns: [{ id: uid(), title: "New Year", date: dayKey(new Date(now.getFullYear() + 1, 0, 1)) }],
    quotes: [],
    quoteSettings: defaultQuoteSettings(),
    timer: defaultTimer(),
    widgets: [],
    wallpaper: defaultWallpaper(),
    settings: defaultSettings(),
    scoreHistory: {},
    phoneDays: {},
    deletedGoals: {},
  };
}

/** Bring older or partial saved data up to the current shape. */

export function migrate(raw: unknown): AppState {
  const base = sampleState();
  if (!raw || typeof raw !== "object") return base;
  const s = raw as Partial<AppState>;
  return {
    ...base,
    ...s,
    timer: { ...defaultTimer(), ...(s.timer ?? {}) },
    wallpaper: {
      ...defaultWallpaper(),
      ...(s.wallpaper ?? {}),
      info: { ...defaultWallpaper().info, ...(s.wallpaper?.info ?? {}) },
      timeScenes: { ...defaultWallpaper().timeScenes, ...(s.wallpaper?.timeScenes ?? {}) },
    },
    settings: { ...defaultSettings(), ...(s.settings ?? {}), pomodoro: { ...defaultSettings().pomodoro, ...(s.settings?.pomodoro ?? {}) } },
    quoteSettings: { ...defaultQuoteSettings(), ...(s.quoteSettings ?? {}) },
    scoreHistory: s.scoreHistory ?? {},
    phoneDays: s.phoneDays ?? {},
    deletedGoals: s.deletedGoals ?? {},
    areas: (s.areas ?? base.areas).map((a) => ({ ...a, icon: normaliseAreaIcon(a.icon) })),
    version: 1,
  };
}

export function emptyState(): AppState {
  const s = sampleState();
  return { ...s, goals: [], alarms: [], countdowns: [], sessions: [], scoreHistory: {}, phoneDays: {}, deletedGoals: {} };
}

export { addDays };
