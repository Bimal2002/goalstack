// The background loop. Runs only in the main window (which keeps running,
// hidden, while the app sits in the tray): focus timer phases, alarms,
// task reminders, focus guard, hotkeys, tray text and day-score history.

import { getState, update } from "./store";
import { reportFocusToPhone, startPhoneLink } from "./phone";
import { startDriveSync } from "./gdrive";
import { completePhase, quickAdd, startFocus, timerRemaining, toggleFocus } from "./actions";
import { addDays, dayKey, fmtClock, hhmm } from "./dates";
import { dayScore } from "./progress";
import { playSound } from "./sound";
import { startUpdateChecks } from "./updates";
import { noiseManual, playNoise, playingNoise, stopNoise } from "./focusSound";
import {
  foregroundApp, foregroundSite,
  invoke,
  isTauri,
  listen,
  notify,
  openWindow,
  registerHotkey,
  setAutostart,
  showMain,
  unregisterAllHotkeys,
} from "./platform";
import type { Alarm } from "./model";
import { openWidget } from "../widgets/desktop";

let started = false;
let guardSnoozeUntil = 0;
let lastTray = "";

export function openRing(alarmId: string) {
  openWindow("ring", {
    url: `index.html#/ring?id=${alarmId}`,
    width: 800,
    height: 600,
    fullscreen: true,
    alwaysOnTop: true,
    skipTaskbar: false,
    focus: true,
  }).then((ok) => {
    if (!ok) window.dispatchEvent(new CustomEvent("fu:ring", { detail: alarmId }));
  });
}

export function openQuickAdd() {
  openWindow("quickadd", {
    url: "index.html#/quickadd",
    width: 560,
    height: 150,
    center: true,
    alwaysOnTop: true,
    transparent: true,
    focus: true,
  }).then((ok) => {
    if (!ok) {
      const t = window.prompt("Quick add (try: call bank tomorrow 10:30 #money !)");
      if (t) quickAdd(t);
    }
  });
}

function openGuard(app: string, site?: string) {
  openWindow("guard", {
    url: `index.html#/guard?app=${encodeURIComponent(app)}${site ? `&site=${encodeURIComponent(site)}` : ""}`,
    width: 800,
    height: 600,
    fullscreen: true,
    alwaysOnTop: true,
    focus: true,
  });
}

/** Start a focus session on today's first unfinished top-3 task. */
export function focusOnTopTask(minutes: number) {
  const s = getState();
  const t = s.goals.find((g) => g.level === "day" && g.period === dayKey() && g.top3 && !g.done);
  startFocus("custom", t?.id, minutes);
}

function alarmDue(a: Alarm, now: Date): boolean {
  if (!a.enabled) return false;
  if (a.snoozedUntil && now.getTime() >= a.snoozedUntil) return true;
  if (a.time !== hhmm(now)) return false;
  if (a.days.length && !a.days.includes(now.getDay())) return false;
  return a.lastFired !== `${dayKey(now)} ${a.time}`;
}

function fireAlarm(a: Alarm, now: Date) {
  update((s) => {
    const x = s.alarms.find((y) => y.id === a.id);
    if (!x) return;
    x.lastFired = `${dayKey(now)} ${x.time}`;
    x.snoozedUntil = undefined;
    if (!x.days.length) x.enabled = false; // one-off alarm
  });
  if (a.kind === "ring") {
    openRing(a.id);
  } else {
    playSound(a.sound);
    notify(a.label || "Reminder", `It's ${a.time}`);
    if (a.startFocusMin) focusOnTopTask(a.startFocusMin);
  }
}

let autoNoise = false;
function tick() {
  const s = getState();
  const now = new Date();
  const today = dayKey(now);
  reportFocusToPhone(s);

  // Focus timer phase end.
  const t = s.timer;
  if (t.running && !t.paused && t.durationSec > 0 && timerRemaining(t) <= 0) {
    const finished = completePhase();
    playSound(finished === "focus" ? "chime" : "bell");
    const after = getState().timer;
    if (finished === "focus") {
      notify("Focus session done", after.running ? `Break for ${Math.round(after.durationSec / 60)} minutes.` : "Time for a break.");
    } else {
      notify("Break over", "Ready for the next focus session?");
    }
  }

  // Focus with a friend: start the shared session at its start time.
  const ff = getState().friendFocus;
  if (ff) {
    const left = ff.start + ff.min * 60000 - Date.now();
    if (left <= 0) update((d) => void delete d.friendFocus);
    else if (Date.now() >= ff.start && !getState().timer.running) {
      startFocus("custom", undefined, Math.max(1, Math.round(left / 60000)));
      update((d) => void delete d.friendFocus);
      notify("Focus with a friend", "Your shared focus session has started.");
    }
  }

  // Focus sound: plays by itself during focus sessions, stops for breaks.
  const fs = getState().settings.focusSound;
  const tt = getState().timer;
  const inFocus = tt.running && !tt.paused && tt.phase === "focus";
  if (fs?.auto && inFocus) {
    if (playingNoise() !== fs.kind) playNoise(fs.kind, fs.volume);
    autoNoise = true;
  } else if (autoNoise) {
    autoNoise = false;
    if (!noiseManual()) stopNoise();
  }

  // Alarms.
  for (const a of s.alarms) if (alarmDue(a, now)) fireAlarm(a, now);

  // Task reminders.
  const hm = hhmm(now);
  const due = s.goals.filter((g) => g.level === "day" && g.period === today && g.remindAt && !g.done && !g.reminded && g.remindAt <= hm);
  if (due.length) {
    update((d) => {
      d.goals.forEach((g) => {
        if (due.some((x) => x.id === g.id)) g.reminded = true;
      });
    });
    due.forEach((g) => notify("Task reminder", g.title));
    playSound("digital");
  }

  // Freeze yesterday's score for the heatmap.
  const y = dayKey(addDays(now, -1));
  if (s.scoreHistory[y] === undefined) {
    update((d) => {
      d.scoreHistory[y] = dayScore(d, y).score;
    });
  }

  // Day won.
  const sc = dayScore(s, today).score;
  const key = `fu-won-${today}`;
  if (sc >= s.settings.dayWonAt && !localStorage.getItem(key)) {
    localStorage.setItem(key, "1");
    notify("Day won", `Score ${sc}. Keep the streak going.`);
  }

  // Tray tooltip.
  if (isTauri) {
    const label = t.running
      ? `${t.phase === "focus" ? "Focus" : "Break"} ${fmtClock(timerRemaining(t))}${t.paused ? " (paused)" : ""}`
      : `GoalStack · today ${sc}`;
    if (label !== lastTray && now.getSeconds() % 5 === 0) {
      lastTray = label;
      invoke("set_tray_text", { text: label }).catch(() => {});
    }
  }
}

async function guardTick() {
  const s = getState();
  if (!s.settings.guardEnabled || !s.timer.running || s.timer.paused || s.timer.phase !== "focus") return;
  if (Date.now() < guardSnoozeUntil) return;
  const app = (await foregroundApp()).toLowerCase();
  if (!app) return;
  const hit = s.settings.distracting.some((d) => {
    const name = d.split(":")[0].trim().toLowerCase();
    return name && app === name;
  });
  if (hit) {
    guardSnoozeUntil = Date.now() + 8000;
    openGuard(app);
    return;
  }
  const sites = (s.settings.blockedSites ?? []).map((x) => x.trim()).filter(Boolean);
  const site = await foregroundSite(sites);
  if (site) {
    guardSnoozeUntil = Date.now() + 8000;
    openGuard(site[0], site[1]);
  }
}

export async function registerHotkeys() {
  const s = getState();
  await unregisterAllHotkeys();
  await registerHotkey(s.settings.quickAddHotkey, openQuickAdd);
  await registerHotkey(s.settings.focusHotkey, () => {
    toggleFocus();
    const t = getState().timer;
    notify("GoalStack", t.running ? (t.paused ? "Focus paused" : "Focus started") : "Focus stopped");
  });
}

export function startEngine() {
  if (started) return;
  started = true;
  window.setInterval(tick, 1000);
  window.setInterval(guardTick, 2000);
  tick();
  registerHotkeys();
  startPhoneLink().catch(() => {});
  startDriveSync().catch(() => {});
  void startUpdateChecks(notify);
  setAutostart(getState().settings.startWithWindows).catch(() => {});
  listen("tray:focus", () => toggleFocus());
  listen("tray:quickadd", () => openQuickAdd());
  listen("tray:open", () => showMain());
  listen<string>("guard:snooze", () => (guardSnoozeUntil = Date.now() + 60000));
  listen<number>("ring:focus", (min) => focusOnTopTask(min));
  // Re-open desktop widgets and the wallpaper from last time.
  restoreDesktop();
}

export async function restoreDesktop() {
  if (!isTauri) return;
  const s = getState();
  for (const w of s.widgets) await openWidget(w);
  if (s.wallpaper.enabled) invoke("wallpaper_set", { enable: true }).catch((e) => console.warn(e));
}
