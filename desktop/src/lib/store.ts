// One shared state for every window. Each window keeps a copy; changes are
// broadcast to the others. Only the main window writes the data file.

import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState, migrate, sampleState } from "./model";
import { isTauri, invoke, emit, listen, windowLabel } from "./platform";

const LS_KEY = "focusup-desk-state";
const me = windowLabel();
const isMain = me === "main";

let state: AppState = sampleState();
let loaded = false;
const subs = new Set<() => void>();
let saveTimer: number | undefined;
const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("focusup-desk") : null;

function notifySubs() {
  subs.forEach((f) => f());
}

function persist() {
  if (!isMain) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    const json = JSON.stringify(state);
    if (isTauri) {
      try {
        await invoke("save_data", { json });
      } catch (e) {
        console.error("save failed", e);
      }
    } else {
      localStorage.setItem(LS_KEY, json);
    }
  }, 400);
}

export async function loadState(): Promise<void> {
  if (loaded) return;
  try {
    if (isTauri) {
      const json = await invoke<string | null>("load_data");
      if (json) state = migrate(JSON.parse(json));
    } else {
      const json = localStorage.getItem(LS_KEY);
      if (json) state = migrate(JSON.parse(json));
    }
  } catch (e) {
    console.error("load failed, starting fresh", e);
  }
  loaded = true;

  // Hear changes made in other windows.
  listen<{ from: string; state: AppState }>("fu:state", (p) => {
    if (p.from === me) return;
    state = p.state;
    notifySubs();
    persist();
  });
  bc?.addEventListener("message", (e) => {
    if (e.data?.from === me) return;
    state = migrate(e.data.state);
    notifySubs();
  });
  if (!isMain && isTauri) {
    // Ask main for the freshest copy (it may not be saved yet).
    emit("fu:hello", me);
  }
  if (isMain) {
    listen<string>("fu:hello", () => emit("fu:state", { from: me, state }));
  }
  notifySubs();
}

export function getState(): AppState {
  return state;
}

/** Apply a change. The updater may mutate the draft copy it is given. */
export function update(fn: (draft: AppState) => void | AppState) {
  const draft: AppState = structuredClone(state);
  const out = fn(draft);
  const next = out ?? draft;
  stampGoalChanges(state, next);
  state = next;
  notifySubs();
  persist();
  emit("fu:state", { from: me, state });
  bc?.postMessage({ from: me, state });
}

/**
 * Give every added or changed goal a fresh `mod` time and remember deleted ones,
 * so the phone sync can tell which copy is newer. An updater that sets `mod`
 * itself (the phone merge) keeps its own value.
 */
function stampGoalChanges(prev: AppState, next: AppState) {
  const now = Date.now();
  const before = new Map(prev.goals.map((g) => [g.id, g]));
  const strip = (g: object) => JSON.stringify({ ...g, mod: 0 });
  for (const g of next.goals) {
    const old = before.get(g.id);
    if (!old) {
      if (!g.mod) g.mod = now;
    } else {
      before.delete(g.id);
      if (g.mod === old.mod && strip(g) !== strip(old)) g.mod = now;
    }
  }
  if (before.size) {
    next.deletedGoals = { ...(next.deletedGoals ?? {}) };
    for (const id of before.keys()) next.deletedGoals[id] = next.deletedGoals[id] ?? now;
  }
  // Forget deletions older than 60 days.
  for (const [id, t] of Object.entries(next.deletedGoals ?? {})) if (now - t > 60 * 864e5) delete next.deletedGoals[id];
}

export function replaceState(next: AppState) {
  update(() => migrate(next));
}

export function subscribe(f: () => void) {
  subs.add(f);
  return () => subs.delete(f);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** Re-render every `ms` (for clocks and timers). */
export function useNow(ms = 1000): number {
  const [n, setN] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setN(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return n;
}
