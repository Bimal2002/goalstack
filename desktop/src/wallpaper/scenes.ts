// Built-in animated scenes, drawn in code on a canvas so they stay tiny and light.
// Each scene gets the canvas size once and then a frame call with time in seconds.

import type { SceneId } from "../lib/model";
import { bokeh, contours, diya, fireflies, gradient, lotus, mandala, marigold, mountains, nebula, neon, silk, snow, zen } from "./scenesExtra";

export interface Scene {
  frame(ctx: CanvasRenderingContext2D, t: number, w: number, h: number, mouse: { x: number; y: number }): void;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function hsl(h: number, s: number, l: number, a = 1) {
  return `hsla(${h}, ${s}%, ${l}%, ${a})`;
}

function aurora(hue: number): Scene {
  return {
    frame(ctx, t, w, h) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, hsl(230 + hue, 50, 6));
      g.addColorStop(1, hsl(260 + hue, 45, 12));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (let b = 0; b < 4; b++) {
        const baseHue = 140 + hue + b * 40;
        ctx.beginPath();
        const y0 = h * (0.25 + b * 0.1);
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 20) {
          const y = y0 + Math.sin(x * 0.003 + t * 0.25 + b) * 60 + Math.sin(x * 0.007 - t * 0.15 + b * 2) * 30;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        const gg = ctx.createLinearGradient(0, y0 - 100, 0, y0 + 300);
        gg.addColorStop(0, hsl(baseHue, 80, 60, 0));
        gg.addColorStop(0.3, hsl(baseHue, 80, 55, 0.18));
        gg.addColorStop(1, hsl(baseHue, 80, 40, 0));
        ctx.fillStyle = gg;
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    },
  };
}

function particles(hue: number, w0: number, h0: number): Scene {
  const ps = Array.from({ length: 90 }, () => ({ x: rand(0, w0), y: rand(0, h0), r: rand(1, 3.5), vx: rand(-12, 12), vy: rand(-18, -4), p: rand(0, 6) }));
  let last = 0;
  return {
    frame(ctx, t, w, h, mouse) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      const g = ctx.createRadialGradient(w * 0.5, h * 0.6, 0, w * 0.5, h * 0.6, Math.max(w, h) * 0.8);
      g.addColorStop(0, hsl(250 + hue, 40, 16));
      g.addColorStop(1, hsl(225 + hue, 45, 5));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (const p of ps) {
        p.x += (p.vx + (mouse.x - 0.5) * 10) * dt;
        p.y += p.vy * dt;
        if (p.y < -10) { p.y = h + 10; p.x = rand(0, w); }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        const a = 0.35 + 0.35 * Math.sin(t * 1.5 + p.p);
        ctx.beginPath();
        ctx.fillStyle = hsl(190 + hue + p.r * 20, 90, 70, a);
        ctx.shadowColor = hsl(190 + hue, 90, 70, 0.8);
        ctx.shadowBlur = 8;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    },
  };
}

function starfield(hue: number, w0: number, h0: number): Scene {
  const stars = Array.from({ length: 400 }, () => ({ x: rand(-1, 1), y: rand(-1, 1), z: rand(0.05, 1) }));
  let last = 0;
  void w0; void h0;
  return {
    frame(ctx, t, w, h) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      ctx.fillStyle = hsl(235 + hue, 50, 4);
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      for (const s of stars) {
        s.z -= dt * 0.06;
        if (s.z <= 0.02) { s.x = rand(-1, 1); s.y = rand(-1, 1); s.z = 1; }
        const px = cx + (s.x / s.z) * cx * 0.6;
        const py = cy + (s.y / s.z) * cy * 0.6;
        if (px < 0 || px > w || py < 0 || py > h) continue;
        const r = (1 - s.z) * 2.2;
        ctx.fillStyle = hsl(220 + hue, 60, 85, 1 - s.z * 0.7);
        ctx.fillRect(px, py, r, r);
      }
    },
  };
}

function rain(hue: number, w0: number, h0: number): Scene {
  const drops = Array.from({ length: 220 }, () => ({ x: rand(0, w0), y: rand(0, h0), l: rand(10, 28), v: rand(500, 900) }));
  const beads = Array.from({ length: 70 }, () => ({ x: rand(0, w0), y: rand(0, h0), r: rand(2, 7), v: rand(0, 25) }));
  let last = 0;
  return {
    frame(ctx, t, w, h) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, hsl(210 + hue, 25, 18));
      g.addColorStop(1, hsl(220 + hue, 30, 8));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // City lights blur
      for (let i = 0; i < 12; i++) {
        const x = ((i * 173) % w) + Math.sin(t * 0.1 + i) * 4;
        const y = h * 0.65 + ((i * 97) % 120);
        const rg = ctx.createRadialGradient(x, y, 0, x, y, 80);
        rg.addColorStop(0, hsl((30 + i * 40 + hue) % 360, 80, 60, 0.18));
        rg.addColorStop(1, "transparent");
        ctx.fillStyle = rg;
        ctx.fillRect(x - 80, y - 80, 160, 160);
      }
      ctx.strokeStyle = hsl(200 + hue, 30, 80, 0.25);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const d of drops) {
        d.y += d.v * dt;
        d.x += d.v * dt * 0.1;
        if (d.y > h) { d.y = -d.l; d.x = rand(-50, w); }
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.l * 0.1, d.y + d.l);
      }
      ctx.stroke();
      for (const b of beads) {
        b.y += b.v * dt * (b.r > 5 ? 1 : 0.2);
        if (b.y > h + 10) { b.y = -10; b.x = rand(0, w); }
        ctx.beginPath();
        ctx.fillStyle = hsl(200 + hue, 40, 85, 0.12);
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
}

function waves(hue: number): Scene {
  return {
    frame(ctx, t, w, h) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, hsl(25 + hue, 70, 55));
      g.addColorStop(0.45, hsl(330 + hue, 45, 35));
      g.addColorStop(1, hsl(230 + hue, 50, 12));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Sun
      const sx = w * 0.7;
      const sy = h * 0.42;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 160);
      sg.addColorStop(0, hsl(40 + hue, 100, 80, 0.95));
      sg.addColorStop(0.3, hsl(30 + hue, 100, 65, 0.5));
      sg.addColorStop(1, "transparent");
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 160, sy - 160, 320, 320);
      for (let i = 0; i < 6; i++) {
        const y0 = h * 0.5 + i * h * 0.09;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) {
          ctx.lineTo(x, y0 + Math.sin(x * (0.006 - i * 0.0006) + t * (0.6 + i * 0.12)) * (10 + i * 5));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = hsl(220 + hue - i * 4, 55, 22 - i * 2.5, 0.75);
        ctx.fill();
      }
    },
  };
}

/** Sky that follows the real time of day. */
function sunrise(hue: number): Scene {
  return {
    frame(ctx, t, w, h) {
      const now = new Date();
      const hr = now.getHours() + now.getMinutes() / 60;
      // 0 at midnight, 1 at noon
      const day = Math.max(0, Math.sin(((hr - 6) / 12) * Math.PI));
      const dusk = Math.exp(-Math.pow((hr - 6.5) / 1.2, 2)) + Math.exp(-Math.pow((hr - 18.5) / 1.2, 2));
      const top = hsl(215 + hue, 60, 6 + day * 45);
      const mid = hsl(25 + hue + (1 - dusk) * 180, 60 + dusk * 30, 10 + day * 45 + dusk * 15);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, top);
      g.addColorStop(0.75, mid);
      g.addColorStop(1, hsl(30 + hue, 40, 8 + day * 30));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Sun or moon across the sky
      const p = ((hr - 6 + 24) % 24) / 12; // 0..2
      const isSun = p <= 1;
      const k = isSun ? p : p - 1;
      const x = w * (0.1 + 0.8 * k);
      const y = h * (0.8 - Math.sin(k * Math.PI) * 0.6);
      const r = isSun ? 60 : 36;
      const sg = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
      sg.addColorStop(0, isSun ? "rgba(255,240,200,1)" : "rgba(230,235,255,0.95)");
      sg.addColorStop(0.25, isSun ? "rgba(255,200,120,0.5)" : "rgba(200,210,255,0.15)");
      sg.addColorStop(1, "transparent");
      ctx.fillStyle = sg;
      ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
      // Hills
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let xx = 0; xx <= w; xx += 16) ctx.lineTo(xx, h * (0.78 + i * 0.07) + Math.sin(xx * 0.004 + i * 2 + t * 0.02) * 30);
        ctx.lineTo(w, h);
        ctx.fillStyle = hsl(150 + hue, 20, 4 + day * 16 - i * 2);
        ctx.fill();
      }
    },
  };
}

/** Calm breathing gradient for focus sessions. */
function focus(hue: number): Scene {
  return {
    frame(ctx, t, w, h) {
      const b = 0.5 + 0.5 * Math.sin((t / 8) * Math.PI * 2); // 8 s breath
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * (0.5 + b * 0.15));
      g.addColorStop(0, hsl(200 + hue, 50, 18 + b * 6));
      g.addColorStop(1, hsl(225 + hue, 50, 4));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.strokeStyle = hsl(190 + hue, 70, 70, 0.18 + b * 0.15);
      ctx.lineWidth = 2;
      ctx.arc(w / 2, h / 2, 140 + b * 40, 0, Math.PI * 2);
      ctx.stroke();
    },
  };
}

function celebrate(hue: number, w0: number): Scene {
  type P = { x: number; y: number; vx: number; vy: number; c: string; life: number };
  let ps: P[] = [];
  let lastBurst = -10;
  let last = 0;
  void w0;
  return {
    frame(ctx, t, w, h) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      ctx.fillStyle = hsl(250 + hue, 45, 6, 0.25);
      ctx.fillRect(0, 0, w, h);
      if (t - lastBurst > 1.2) {
        lastBurst = t;
        const cx = rand(w * 0.2, w * 0.8);
        const cy = rand(h * 0.15, h * 0.5);
        const base = rand(0, 360);
        for (let i = 0; i < 90; i++) {
          const a = rand(0, Math.PI * 2);
          const v = rand(80, 320);
          ps.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: hsl(base + rand(-30, 30), 90, 65), life: rand(1.2, 2.2) });
        }
      }
      ps = ps.filter((p) => (p.life -= dt) > 0);
      for (const p of ps) {
        p.vy += 120 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = Math.min(1, p.life);
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, 2.5, 2.5);
      }
      ctx.globalAlpha = 1;
    },
  };
}

export function makeScene(id: SceneId, hue: number, w: number, h: number): Scene {
  switch (id) {
    case "aurora":
      return aurora(hue);
    case "particles":
      return particles(hue, w, h);
    case "starfield":
      return starfield(hue, w, h);
    case "rain":
      return rain(hue, w, h);
    case "waves":
      return waves(hue);
    case "sunrise":
      return sunrise(hue);
    case "focus":
      return focus(hue);
    case "celebrate":
      return celebrate(hue, w);
    case "mountains": return mountains(hue);
    case "fireflies": return fireflies(hue);
    case "snow": return snow(hue);
    case "mandala": return mandala(hue);
    case "diya": return diya(hue);
    case "marigold": return marigold(hue);
    case "lotus": return lotus(hue);
    case "silk": return silk(hue);
    case "bokeh": return bokeh(hue);
    case "gradient": return gradient(hue);
    case "zen": return zen(hue);
    case "neon": return neon(hue);
    case "nebula": return nebula(hue);
    case "contours": return contours(hue);
    default: return aurora(hue);
  }
}

export const SCENE_LABEL: Record<SceneId, string> = {
  aurora: "Aurora",
  particles: "Drifting particles",
  starfield: "Starfield",
  rain: "Rain on glass",
  waves: "Ocean sunset",
  sunrise: "Live sky (follows the time)",
  focus: "Focus breathing",
  celebrate: "Day won fireworks",
  mountains: "Mountain dusk",
  fireflies: "Fireflies",
  snow: "Snowfall",
  mandala: "Golden mandala",
  diya: "Diya lights",
  marigold: "Marigold petals",
  lotus: "Lotus pond",
  silk: "Gold silk",
  bokeh: "Soft lights",
  gradient: "Colour clouds",
  zen: "Zen garden",
  neon: "Neon horizon",
  nebula: "Nebula",
  contours: "Contour lines",
};

export type SceneCat = "classy" | "cool" | "calm" | "nature" | "indian" | "space";
export const SCENE_CATS: { id: SceneCat; name: string }[] = [
  { id: "classy", name: "Classy" },
  { id: "cool", name: "Cool" },
  { id: "calm", name: "Calm" },
  { id: "nature", name: "Nature" },
  { id: "indian", name: "Indian" },
  { id: "space", name: "Space" },
];
/** Which groups each scene shows under. The special focus and fireworks scenes are not listed. */
export const SCENE_TAGS: Partial<Record<SceneId, SceneCat[]>> = {
  silk: ["classy"],
  mandala: ["classy", "indian"],
  bokeh: ["classy", "calm"],
  gradient: ["classy", "calm"],
  neon: ["cool"],
  contours: ["cool", "classy"],
  particles: ["cool", "space"],
  nebula: ["cool", "space"],
  starfield: ["space", "cool"],
  aurora: ["calm", "space"],
  zen: ["calm", "classy"],
  rain: ["calm", "nature"],
  waves: ["nature", "calm"],
  sunrise: ["nature"],
  mountains: ["nature", "calm"],
  fireflies: ["nature"],
  snow: ["nature", "calm"],
  diya: ["indian"],
  marigold: ["indian"],
  lotus: ["indian", "nature"],
};
/** Every scene a person can pick, newest first. */
export const PICKABLE_SCENES = Object.keys(SCENE_TAGS) as SceneId[];
