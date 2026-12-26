// Phone link: pairing and sync with the GoalStack Android app over the home network.
//
// The Rust side (src-tauri/src/phone.rs) runs a tiny HTTP server that only
// answers devices on the home network that send the pairing key. Each sync
// the phone sends what changed (tasks, habits, its alarm result and short
// video count) and gets back today's plan, habits, focus minutes and whether
// a focus session is running, so one focus session covers both screens.
// Nothing goes through the internet.

import { AppState, Goal, PhoneDay } from "./model";
import { getState, update } from "./store";
import { invoke, isTauri, listen } from "./platform";
import { addDays, dayKey } from "./dates";
import { activeHabits, dayScore, focusMinutesOn } from "./progress";
import { startFocus, timerRemaining } from "./actions";

export interface PhoneInfo {
  ip: string;
  port: number;
  name: string;
}

/** A goal as the phone sends it: the fields the light planner edits. */
interface PhoneGoal {
  id: string;
  level: "day" | "life" | "year" | "month" | "week";
  period: string;
  title: string;
  type: "yesno" | "habit";
  top3?: boolean;
  done?: boolean;
  perWeek?: number;
  log?: string[];
  mod: number;
}

export interface SyncRequest {
  v: 1;
  device: { id: string; name?: string };
  goals?: PhoneGoal[];
  deleted?: Record<string, number>;
  phoneDays?: Record<string, PhoneDay>;
  /** Epoch ms when a focus session started on the phone (Quick Settings tile) ends. */
  focusUntil?: number;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export function newPairingKey(): string {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What goes in the pairing QR code. The phone scans it once. */
export function pairingPayload(info: PhoneInfo, key: string): string {
  return JSON.stringify({ t: "focusup-pair", v: 1, h: info.ip, p: info.port, k: key, n: info.name });
}

export async function phoneInfo(): Promise<PhoneInfo | null> {
  if (!isTauri) return null;
  try {
    return await invoke<PhoneInfo>("phone_info");
  } catch {
    return null;
  }
}

/** Start a new pairing: a fresh key replaces any older phone. */
export function startPairing(): string {
  const key = newPairingKey();
  update((s) => {
    s.phone = { id: "", name: "", key, pairedAt: 0 };
  });
  void invoke("phone_set_key", { key });
  return key;
}

export function unpairPhone() {
  update((s) => {
    s.phone = undefined;
  });
  void invoke("phone_set_key", { key: null });
}

function cleanGoal(g: unknown): PhoneGoal | null {
  if (!g || typeof g !== "object") return null;
  const o = g as Record<string, unknown>;
  const id = str(o.id, 40);
  const title = str(o.title, 140).trim();
  const mod = num(o.mod);
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(id) || !title || !mod) return null;
  const level = ["day", "life", "year", "month", "week"].includes(o.level as string) ? (o.level as PhoneGoal["level"]) : "life";
  return {
    id,
    level,
    period: str(o.period, 12) || (level === "day" ? dayKey() : "life"),
    title,
    type: o.type === "habit" ? "habit" : "yesno",
    top3: !!o.top3,
    done: !!o.done,
    perWeek: num(o.perWeek),
    log: Array.isArray(o.log) ? o.log.filter((d): d is string => typeof d === "string" && DAY_RE.test(d)).slice(-400) : undefined,
    mod,
  };
}

/** Merge what the phone sent into the PC's state. Newer change wins, per goal. */
export function mergeFromPhone(s: AppState, req: SyncRequest, now = Date.now()) {
  const areaId = s.areas[0]?.id ?? "self";
  for (const raw of req.goals ?? []) {
    const pg = cleanGoal(raw);
    if (!pg) continue;
    if ((s.deletedGoals[pg.id] ?? 0) >= pg.mod) continue;
    const g = s.goals.find((x) => x.id === pg.id);
    if (!g) {
      const fresh: Goal = {
        id: pg.id,
        level: pg.level,
        period: pg.period,
        title: pg.title,
        areaId: pg.type === "habit" ? s.areas.find((a) => a.id === "health")?.id ?? areaId : areaId,
        weight: 1,
        type: pg.type,
        done: pg.type === "yesno" ? pg.done : undefined,
        top3: pg.level === "day" ? pg.top3 : undefined,
        perWeek: pg.type === "habit" ? pg.perWeek ?? 7 : undefined,
        log: pg.type === "habit" ? pg.log ?? [] : undefined,
        createdAt: now,
        mod: pg.mod,
      };
      s.goals.push(fresh);
      continue;
    }
    if (pg.mod <= (g.mod ?? 0)) continue;
    g.title = pg.title;
    if (g.type === "habit") {
      g.log = pg.log ?? g.log;
      if (pg.perWeek) g.perWeek = pg.perWeek;
    } else if (g.type === "yesno") {
      const was = !!g.done;
      g.done = pg.done;
      // Same rule as ticking on the PC: a task with `adds` moves its number-type parent.
      if (was !== !!g.done && g.adds && g.parentId) {
        const p = s.goals.find((x) => x.id === g.parentId);
        if (p && p.type === "number") p.current = Math.max(0, (p.current ?? 0) + (g.done ? g.adds : -g.adds));
      }
    }
    if (g.level === "day") g.top3 = pg.top3;
    g.mod = pg.mod;
  }
  for (const [id, t] of Object.entries(req.deleted ?? {})) {
    if (typeof t !== "number") continue;
    const g = s.goals.find((x) => x.id === id);
    if (g && (g.mod ?? 0) > t) continue;
    if (g) s.goals = s.goals.filter((x) => x.id !== id);
    s.deletedGoals[id] = Math.max(s.deletedGoals[id] ?? 0, t);
  }
  const oldest = dayKey(addDays(new Date(now), -60));
  for (const [day, pd] of Object.entries(req.phoneDays ?? {})) {
    if (!DAY_RE.test(day) || day < oldest || !pd || typeof pd !== "object") continue;
    s.phoneDays[day] = {
      alarm: pd.alarm === "won" || pd.alarm === "emergency" ? pd.alarm : undefined,
      reels: num(pd.reels),
      reelBudget: num(pd.reelBudget),
      reelMinutes: num(pd.reelMinutes),
      at: now,
    };
  }
  for (const day of Object.keys(s.phoneDays)) if (day < oldest) delete s.phoneDays[day];
  if (s.phone) {
    s.phone.id = str(req.device?.id, 40) || s.phone.id;
    s.phone.name = str(req.device?.name, 40) || s.phone.name || "Phone";
    if (!s.phone.pairedAt) s.phone.pairedAt = now;
    s.phone.lastSeen = now;
  }
}

/** What the phone gets back: today's tasks, habits, focus and the score. */
export function replyFor(s: AppState, now = Date.now()) {
  const today = dayKey(new Date(now));
  const goals = s.goals
    .filter((g) => (g.level === "day" && g.period === today) || (g.type === "habit" && activeHabits(s, new Date(now)).includes(g)))
    .map((g) => ({
      id: g.id,
      level: g.level,
      period: g.period,
      title: g.title,
      type: g.type === "habit" ? "habit" : "yesno",
      top3: !!g.top3,
      done: !!g.done,
      perWeek: g.perWeek,
      log: g.type === "habit" ? (g.log ?? []).slice(-60) : undefined,
      mod: g.mod ?? g.createdAt,
    }));
  const t = s.timer;
  const focusUntil = t.running && !t.paused && t.phase === "focus" && t.durationSec > 0 ? now + timerRemaining(t, now) * 1000 : 0;
  return {
    v: 1,
    now,
    goals,
    deleted: Object.fromEntries(Object.entries(s.deletedGoals).filter(([, at]) => now - at < 14 * 864e5)),
    focus: { [today]: { min: focusMinutesOn(s, today), target: s.settings.focusTargetMin } },
    focusUntil,
    dayWonAt: s.settings.dayWonAt,
    score: dayScore(s, today).score,
  };
}

let lastFocusSent = -1;
let lastMinSent = "";
/**
 * Tell the phone link when a focus session ends, so the phone can lock short videos without a full sync,
 * and how many focus minutes are done today, so the phone can give reels back for them (earn-it-back).
 */
export function reportFocusToPhone(s: AppState, now = Date.now()) {
  if (!isTauri || !s.phone?.key) return;
  const t = s.timer;
  const until = t.running && !t.paused && t.phase === "focus" && t.durationSec > 0 ? Math.round(now + timerRemaining(t, now) * 1000) : 0;
  const day = dayKey();
  const min = Math.floor(focusMinutesOn(s, day));
  const minKey = `${day}:${min}`;
  // Send only real changes (a pause, a start, a new phase, a new minute), not every second of a running timer.
  if (minKey === lastMinSent && Math.abs(until - lastFocusSent) < 5000 && (until === 0) === (lastFocusSent === 0)) return;
  lastFocusSent = until;
  lastMinSent = minKey;
  void invoke("phone_set_focus", { until, min, day });
}

/** Main window only: answer the phone's sync requests. */
export async function startPhoneLink() {
  if (!isTauri) return;
  await invoke("phone_set_key", { key: getState().phone?.key ?? null });
  listen<{ id: number; body: string }>("phone:sync", ({ id, body }) => {
    let reply: unknown;
    try {
      const req = JSON.parse(body) as SyncRequest;
      if (!req || req.v !== 1) throw new Error("bad version");
      update((s) => mergeFromPhone(s, req));
      // A focus session started on the phone starts one here too, if none is running.
      const s = getState();
      const until = num(req.focusUntil);
      if (until && until > Date.now() + 60_000 && !s.timer.running) {
        startFocus("custom", undefined, Math.round((until - Date.now()) / 60000));
      }
      reply = replyFor(getState());
    } catch (e) {
      reply = { v: 1, error: String(e) };
    }
    void invoke("phone_reply", { id, body: JSON.stringify(reply) });
  });
}

