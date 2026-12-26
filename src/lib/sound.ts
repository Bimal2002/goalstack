// Alarm and timer sounds, made with Web Audio so the app ships no audio files.
// "custom" plays the user's own file (stored as a data URL).

import type { SoundId } from "./model";
import { getState } from "./store";

let ctx: AudioContext | null = null;
function ac(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.3) {
  const c = ac();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime + start);
  g.gain.linearRampToValueAtTime(vol, c.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

const PATTERNS: Record<Exclude<SoundId, "custom">, () => number> = {
  chime: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.18, 1.2, "sine", 0.25));
    return 1800;
  },
  bell: () => {
    tone(880, 0, 2.2, "triangle", 0.3);
    tone(1760, 0, 1.2, "sine", 0.08);
    tone(660, 0.6, 2.0, "triangle", 0.25);
    return 2600;
  },
  digital: () => {
    for (let i = 0; i < 4; i++) tone(1200, i * 0.25, 0.12, "square", 0.12);
    return 1400;
  },
  birds: () => {
    const c = ac();
    for (let i = 0; i < 5; i++) {
      const o = c.createOscillator();
      const g = c.createGain();
      const t = c.currentTime + i * 0.32;
      o.frequency.setValueAtTime(2400 + Math.random() * 800, t);
      o.frequency.exponentialRampToValueAtTime(3800 + Math.random() * 600, t + 0.08);
      o.frequency.exponentialRampToValueAtTime(2200, t + 0.16);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.25);
    }
    return 2000;
  },
};

let audioEl: HTMLAudioElement | null = null;

/** Play once. Returns roughly how long it lasts in ms. */
export function playSound(id: SoundId): number {
  try {
    if (id === "custom") {
      const src = getState().customSound;
      if (src) {
        audioEl?.pause();
        audioEl = new Audio(src);
        audioEl.play().catch(() => {});
        return 4000;
      }
      id = "chime";
    }
    return PATTERNS[id]();
  } catch (e) {
    console.warn("sound failed", e);
    return 1000;
  }
}

/** Repeat until the returned stop function is called. */
export function loopSound(id: SoundId): () => void {
  let stopped = false;
  let t: number | undefined;
  const run = () => {
    if (stopped) return;
    const ms = playSound(id);
    t = window.setTimeout(run, ms + 600);
  };
  run();
  return () => {
    stopped = true;
    window.clearTimeout(t);
    audioEl?.pause();
  };
}

export const SOUND_LABEL: Record<SoundId, string> = {
  chime: "Chime",
  bell: "Temple bell",
  digital: "Digital beep",
  birds: "Morning birds",
  custom: "My own sound",
};
