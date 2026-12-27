// More built-in scenes. All are drawn in code (no image files), so they are our own artwork,
// stay tiny, and look sharp at any size: a 4K desktop, a laptop or a phone held upright.
// Positions are kept as fractions of the screen and sizes scale with the shorter side.

import type { Scene } from "./scenes";

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h}, ${s}%, ${l}%, ${a})`;
/** Size unit: 1 on a 900 px short side. */
const unit = (w: number, h: number) => Math.min(w, h) / 900;

/** A soft round glow drawn once and reused, much cheaper than shadowBlur. */
function glow(color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, color);
  rg.addColorStop(0.35, color.replace(/[\d.]+\)$/, "0.35)"));
  rg.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function sky(ctx: CanvasRenderingContext2D, w: number, h: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/** Smooth 1D "noise" from a few sines, stable for a given seed. */
function ridge(x: number, seed: number) {
  return Math.sin(x * 1.7 + seed) * 0.5 + Math.sin(x * 3.9 + seed * 2.3) * 0.25 + Math.sin(x * 9.1 + seed * 0.7) * 0.12 + Math.sin(x * 21 + seed * 5) * 0.05;
}

const stars = (n: number) => Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.4, 1.6), p: rand(0, TAU) }));
function drawStars(ctx: CanvasRenderingContext2D, list: ReturnType<typeof stars>, t: number, w: number, h: number, maxY = 1, color = "255,255,255") {
  const u = Math.max(0.7, unit(w, h));
  for (const s of list) {
    if (s.y > maxY) continue;
    const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.3 + s.p));
    ctx.fillStyle = `rgba(${color},${a})`;
    ctx.fillRect(s.x * w, s.y * h, s.r * u, s.r * u);
  }
}

// ---------- Nature ----------

/** Layered mountain ridges at dusk with stars, a moon and drifting mist. */
export function mountains(hue: number): Scene {
  const st = stars(260);
  return {
    frame(ctx, t, w, h) {
      sky(ctx, w, h, [[0, hsl(235 + hue, 45, 8)], [0.45, hsl(260 + hue, 35, 20)], [0.75, hsl(20 + hue, 55, 45)], [1, hsl(30 + hue, 60, 55)]]);
      drawStars(ctx, st, t, w, h, 0.5);
      const u = unit(w, h);
      const mx = w * 0.72, my = h * 0.24, mr = 38 * u;
      const mg = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 5);
      mg.addColorStop(0, "rgba(255,244,225,0.35)");
      mg.addColorStop(1, "rgba(255,244,225,0)");
      ctx.fillStyle = mg;
      ctx.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10);
      ctx.fillStyle = "rgba(255,246,230,0.95)";
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, TAU);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const base = h * (0.52 + i * 0.1);
        const amp = h * (0.14 - i * 0.018);
        const drift = t * 0.004 * (i + 1);
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, base - Math.abs(ridge(x / w * 3 + drift + i * 10, i * 3.1)) * amp);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = hsl(255 + hue - i * 8, 32 - i * 3, 24 - i * 4.5);
        ctx.fill();
        // mist between ridges
        const mist = ctx.createLinearGradient(0, base - amp * 0.4, 0, base + h * 0.06);
        mist.addColorStop(0, "rgba(255,220,200,0)");
        mist.addColorStop(1, `rgba(255,200,190,${0.035 + 0.02 * Math.sin(t * 0.2 + i)})`);
        ctx.fillStyle = mist;
        ctx.fillRect(0, base - amp * 0.4, w, amp * 0.4 + h * 0.06);
      }
    },
  };
}

/** Fireflies wandering among dark trees. */
export function fireflies(hue: number): Scene {
  const spr = glow(`hsla(${(70 + hue + 360) % 360}, 100%, 70%, 1)`);
  const flies = Array.from({ length: 70 }, () => ({ x: Math.random(), y: rand(0.35, 1), a: rand(0, TAU), s: rand(0.01, 0.03), p: rand(0, TAU), r: rand(10, 22) }));
  const trees = Array.from({ length: 14 }, (_, i) => ({ x: i / 13 + rand(-0.03, 0.03), hgt: rand(0.45, 0.85), wd: rand(0.06, 0.12), d: i % 3 }));
  let last = 0;
  return {
    frame(ctx, t, w, h) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      sky(ctx, w, h, [[0, hsl(215 + hue, 45, 7)], [0.7, hsl(190 + hue, 35, 13)], [1, hsl(160 + hue, 30, 9)]]);
      const u = unit(w, h);
      for (const layer of [2, 1, 0]) {
        ctx.fillStyle = hsl(170 + hue, 25, 6 + layer * 3);
        for (const tr of trees) {
          if (tr.d !== layer) continue;
          const x = tr.x * w, top = h * (1 - tr.hgt), half = tr.wd * w * 0.5;
          ctx.beginPath();
          ctx.moveTo(x, top);
          for (let k = 1; k <= 5; k++) {
            const y = top + (h - top) * (k / 5.5);
            ctx.lineTo(x + half * (k / 5) * 1.1, y);
            ctx.lineTo(x + half * (k / 5) * 0.5, y);
          }
          ctx.lineTo(x + half * 0.12, h);
          ctx.lineTo(x - half * 0.12, h);
          for (let k = 5; k >= 1; k--) {
            const y = top + (h - top) * (k / 5.5);
            ctx.lineTo(x - half * (k / 5) * 0.5, y);
            ctx.lineTo(x - half * (k / 5) * 1.1, y);
          }
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = "lighter";
      for (const f of flies) {
        f.a += rand(-1, 1) * dt * 2;
        f.x += Math.cos(f.a) * f.s * dt;
        f.y += Math.sin(f.a) * f.s * dt * 0.6;
        if (f.x < 0) f.x = 1; if (f.x > 1) f.x = 0;
        if (f.y < 0.3) f.a = Math.PI / 2; if (f.y > 1) f.a = -Math.PI / 2;
        const on = Math.max(0, Math.sin(t * 1.2 + f.p));
        if (on < 0.05) continue;
        const r = f.r * u * (0.6 + on * 0.6);
        ctx.globalAlpha = on;
        ctx.drawImage(spr, f.x * w - r, f.y * h - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    },
  };
}

/** Snow falling over quiet blue hills. */
export function snow(hue: number): Scene {
  const flakes = Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.8, 3.2), v: rand(0.02, 0.07), p: rand(0, TAU) }));
  let last = 0;
  return {
    frame(ctx, t, w, h) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      sky(ctx, w, h, [[0, hsl(220 + hue, 40, 12)], [0.7, hsl(215 + hue, 35, 28)], [1, hsl(210 + hue, 30, 40)]]);
      const u = unit(w, h);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 10; x += 10) ctx.lineTo(x, h * (0.72 + i * 0.08) - ridge(x / w * 2 + i * 5, i) * h * 0.05);
        ctx.lineTo(w, h);
        ctx.fillStyle = hsl(210 + hue, 25 - i * 5, 70 + i * 8, 0.9);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (const f of flakes) {
        f.y += f.v * dt * (0.6 + f.r / 3);
        f.x += Math.sin(t * 0.8 + f.p) * 0.0006;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        ctx.globalAlpha = 0.4 + f.r / 5;
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r * Math.max(0.8, u), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// ---------- Indian ----------

/** A slowly turning line mandala in gold on deep indigo. */
export function mandala(hue: number): Scene {
  return {
    frame(ctx, t, w, h) {
      const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.42;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.75);
      g.addColorStop(0, hsl(245 + hue, 45, 16));
      g.addColorStop(1, hsl(240 + hue, 50, 4));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.lineWidth = Math.max(1, R / 380);
      const rings = [
        { n: 8, r0: 0.12, r1: 0.3, sp: 0.02 },
        { n: 12, r0: 0.28, r1: 0.5, sp: -0.015 },
        { n: 16, r0: 0.48, r1: 0.72, sp: 0.01 },
        { n: 24, r0: 0.7, r1: 0.95, sp: -0.007 },
      ];
      rings.forEach((ring, k) => {
        ctx.save();
        ctx.rotate(t * ring.sp);
        ctx.strokeStyle = hsl(42 + hue + k * 4, 75, 62 - k * 4, 0.75 - k * 0.1);
        for (let i = 0; i < ring.n; i++) {
          ctx.rotate(TAU / ring.n);
          const a = R * ring.r0, b = R * ring.r1, sw = (TAU / ring.n) * 0.55;
          ctx.beginPath();
          ctx.moveTo(a, 0);
          ctx.quadraticCurveTo(((a + b) / 2) * Math.cos(sw), ((a + b) / 2) * Math.sin(sw), b, 0);
          ctx.quadraticCurveTo(((a + b) / 2) * Math.cos(-sw), ((a + b) / 2) * Math.sin(-sw), a, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b * 1.02, 0, R * 0.008, 0, TAU);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, R * ring.r1 * 1.05, 0, TAU);
        ctx.globalAlpha = 0.35;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.restore();
      });
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.8);
      const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.14);
      cg.addColorStop(0, hsl(45 + hue, 90, 75, 0.9));
      cg.addColorStop(1, hsl(40 + hue, 90, 55, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.1 + pulse * 0.02), 0, TAU);
      ctx.fill();
      ctx.restore();
    },
  };
}

/** A row of clay diyas with flickering flames and warm embers rising. */
export function diya(hue: number): Scene {
  const ember = glow("hsla(38, 100%, 65%, 1)");
  const embers = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), v: rand(0.015, 0.05), r: rand(4, 12), p: rand(0, TAU) }));
  let last = 0;
  return {
    frame(ctx, t, w, h) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      sky(ctx, w, h, [[0, hsl(330 + hue, 45, 6)], [0.7, hsl(350 + hue, 45, 12)], [1, hsl(15 + hue, 50, 16)]]);
      const u = unit(w, h);
      // rangoli dots along the floor
      ctx.fillStyle = hsl(40 + hue, 70, 60, 0.18);
      for (let i = 0; i < 60; i++) {
        const x = (i / 59) * w;
        ctx.beginPath();
        ctx.arc(x, h * 0.93 + Math.sin(i * 0.9) * 6 * u, 2.2 * u, 0, TAU);
        ctx.fill();
      }
      const n = h > w ? 3 : Math.max(3, Math.min(6, Math.round(w / h * 3)));
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * w, y = h * 0.86;
        const s = 78 * u;
        // halo
        const fl = 0.85 + 0.15 * Math.sin(t * 9 + i * 1.7) * Math.sin(t * 5.3 + i);
        const hg = ctx.createRadialGradient(x, y - s * 0.9, 0, x, y - s * 0.9, s * 4.5);
        hg.addColorStop(0, hsl(38 + hue, 100, 60, 0.35 * fl));
        hg.addColorStop(1, hsl(30 + hue, 100, 50, 0));
        ctx.fillStyle = hg;
        ctx.fillRect(x - s * 4.5, y - s * 5.4, s * 9, s * 9);
        // clay bowl
        ctx.fillStyle = hsl(20 + hue, 60, 42);
        ctx.beginPath();
        ctx.moveTo(x - s, y - s * 0.25);
        ctx.quadraticCurveTo(x, y + s * 0.75, x + s, y - s * 0.25);
        ctx.quadraticCurveTo(x + s * 0.55, y - s * 0.05, x + s * 0.2, y - s * 0.32);
        ctx.lineTo(x - s * 0.2, y - s * 0.32);
        ctx.quadraticCurveTo(x - s * 0.55, y - s * 0.05, x - s, y - s * 0.25);
        ctx.fill();
        ctx.strokeStyle = hsl(40 + hue, 70, 55, 0.6);
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath();
        ctx.moveTo(x - s * 0.7, y - s * 0.02);
        ctx.quadraticCurveTo(x, y + s * 0.3, x + s * 0.7, y - s * 0.02);
        ctx.stroke();
        // flame
        const fh = s * (0.95 + 0.12 * Math.sin(t * 11 + i));
        const sway = Math.sin(t * 3 + i) * s * 0.06;
        const fg = ctx.createLinearGradient(x, y - s * 0.3 - fh, x, y - s * 0.3);
        fg.addColorStop(0, hsl(50 + hue, 100, 85, 0.95));
        fg.addColorStop(0.6, hsl(35 + hue, 100, 60, 0.95));
        fg.addColorStop(1, hsl(15 + hue, 100, 45, 0.6));
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(x, y - s * 0.3);
        ctx.quadraticCurveTo(x - s * 0.28, y - s * 0.3 - fh * 0.45, x + sway, y - s * 0.3 - fh);
        ctx.quadraticCurveTo(x + s * 0.28, y - s * 0.3 - fh * 0.45, x, y - s * 0.3);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "lighter";
      for (const e of embers) {
        e.y -= e.v * dt;
        e.x += Math.sin(t + e.p) * 0.0004;
        if (e.y < -0.05) { e.y = 1; e.x = Math.random(); }
        const a = Math.min(1, e.y * 1.4) * (0.5 + 0.5 * Math.sin(t * 2 + e.p));
        const r = e.r * u;
        ctx.globalAlpha = Math.max(0, a) * 0.8;
        ctx.drawImage(ember, e.x * w - r, e.y * h - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    },
  };
}

/** Marigold petals drifting down over deep teal. */
export function marigold(hue: number): Scene {
  const petals = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), v: rand(0.03, 0.08), r: rand(12, 24), a: rand(0, TAU), spin: rand(-2, 2), c: rand(28, 48), p: rand(0, TAU) }));
  let last = 0;
  return {
    frame(ctx, t, w, h) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      const g = ctx.createRadialGradient(w * 0.5, h * 0.3, 0, w * 0.5, h * 0.3, Math.max(w, h));
      g.addColorStop(0, hsl(180 + hue, 40, 18));
      g.addColorStop(1, hsl(195 + hue, 50, 5));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const u = unit(w, h);
      for (const p of petals) {
        p.y += p.v * dt;
        p.x += Math.sin(t * 0.7 + p.p) * 0.0008;
        p.a += p.spin * dt;
        if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
        const r = p.r * u;
        ctx.save();
        ctx.translate(p.x * w, p.y * h);
        ctx.rotate(p.a);
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(t * 1.5 + p.p)));
        ctx.fillStyle = hsl(p.c + hue, 95, 55, 0.9);
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.6, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = hsl(p.c + hue - 10, 95, 42, 0.6);
        ctx.beginPath();
        ctx.ellipse(-r * 0.3, 0, r * 0.35, r * 0.25, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    },
  };
}

/** A moonlit pond with lotus flowers and slow ripples. */
export function lotus(hue: number): Scene {
  const flowers = [
    { x: 0.2, y: 0.78, s: 1 },
    { x: 0.62, y: 0.86, s: 1.25 },
    { x: 0.85, y: 0.72, s: 0.8 },
    { x: 0.42, y: 0.68, s: 0.7 },
  ];
  const pads = Array.from({ length: 9 }, () => ({ x: Math.random(), y: rand(0.62, 0.98), s: rand(0.6, 1.3), a: rand(0, TAU) }));
  const ripples = Array.from({ length: 6 }, (_, i) => ({ x: Math.random(), y: rand(0.6, 0.95), t0: i * 1.7 }));
  const st = stars(150);
  return {
    frame(ctx, t, w, h) {
      sky(ctx, w, h, [[0, hsl(230 + hue, 45, 8)], [0.55, hsl(245 + hue, 35, 20)], [0.56, hsl(220 + hue, 40, 14)], [1, hsl(210 + hue, 45, 7)]]);
      drawStars(ctx, st, t, w, h, 0.5);
      const u = unit(w, h);
      const mx = w * 0.3, mr = 32 * u;
      ctx.fillStyle = "rgba(255,248,232,0.95)";
      ctx.beginPath();
      ctx.arc(mx, h * 0.2, mr, 0, TAU);
      ctx.fill();
      // moon path on the water
      for (let i = 0; i < 26; i++) {
        const y = h * 0.57 + i * h * 0.016;
        const wd = (18 + i * 3) * u * (0.7 + 0.3 * Math.sin(t * 1.5 + i));
        ctx.fillStyle = `rgba(255,240,215,${0.22 - i * 0.007})`;
        ctx.fillRect(mx - wd / 2 + Math.sin(t + i) * 4 * u, y, wd, 2 * u);
      }
      ctx.lineWidth = 1.2 * u;
      for (const r of ripples) {
        const age = ((t - r.t0) % 10 + 10) % 10;
        const rr = age * 28 * u;
        ctx.strokeStyle = `rgba(200,220,255,${0.22 * (1 - age / 10)})`;
        ctx.beginPath();
        ctx.ellipse(r.x * w, r.y * h, rr, rr * 0.3, 0, 0, TAU);
        ctx.stroke();
      }
      for (const p of pads) {
        const r = 70 * u * p.s;
        ctx.fillStyle = hsl(150 + hue, 35, 22);
        ctx.beginPath();
        ctx.ellipse(p.x * w, p.y * h, r, r * 0.32, 0, p.a, p.a + TAU * 0.9);
        ctx.lineTo(p.x * w, p.y * h);
        ctx.fill();
      }
      for (const f of flowers) {
        const x = f.x * w, y = f.y * h + Math.sin(t * 0.6 + f.x * 9) * 3 * u, s = 64 * u * f.s;
        ctx.fillStyle = hsl(150 + hue, 35, 24);
        ctx.beginPath();
        ctx.ellipse(x, y + s * 0.15, s * 1.3, s * 0.4, 0, 0, TAU);
        ctx.fill();
        const petal = (ang: number, len: number, light: number) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          const pg = ctx.createLinearGradient(0, 0, 0, -len);
          pg.addColorStop(0, hsl(335 + hue, 60, light - 15));
          pg.addColorStop(1, hsl(345 + hue, 80, light + 12));
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(len * 0.42, -len * 0.55, 0, -len);
          ctx.quadraticCurveTo(-len * 0.42, -len * 0.55, 0, 0);
          ctx.fill();
          ctx.restore();
        };
        for (const a of [-1.25, 1.25, -0.8, 0.8]) petal(a, s * 0.95, 58);
        for (const a of [-0.4, 0.4]) petal(a, s * 1.05, 66);
        petal(0, s * 1.1, 74);
      }
    },
  };
}

// ---------- Classy ----------

/** Fine gold threads flowing on black, like silk. */
export function silk(hue: number): Scene {
  return {
    frame(ctx, t, w, h) {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, hsl(30 + hue, 15, 5));
      g.addColorStop(1, hsl(260 + hue, 15, 3));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const u = unit(w, h);
      ctx.lineWidth = Math.max(0.7, 0.9 * u);
      for (let k = 0; k < 46; k++) {
        const f = k / 45;
        ctx.strokeStyle = hsl(40 + hue + f * 12, 75, 50 + f * 22, 0.22 + 0.35 * Math.sin(f * Math.PI));
        ctx.beginPath();
        for (let x = -20; x <= w + 20; x += 10) {
          const nx = x / w;
          const y = h * (0.2 + f * 0.6) + Math.sin(nx * 3 + t * 0.15 + f * 1.4) * h * 0.18 + Math.sin(nx * 7 - t * 0.1 + f * 3) * h * 0.04;
          if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
  };
}

/** Big soft lights drifting out of focus. */
export function bokeh(hue: number): Scene {
  const lights = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), r: rand(30, 120), c: rand(15, 55), v: rand(-0.004, 0.004), p: rand(0, TAU), a: rand(0.08, 0.25) }));
  let last = 0;
  return {
    frame(ctx, t, w, h) {
      const dt = Math.min(0.1, t - last || 0.016);
      last = t;
      sky(ctx, w, h, [[0, hsl(240 + hue, 30, 7)], [1, hsl(280 + hue, 25, 10)]]);
      const u = unit(w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const l of lights) {
        l.x += l.v * dt;
        if (l.x < -0.15) l.x = 1.15; if (l.x > 1.15) l.x = -0.15;
        const r = l.r * u, x = l.x * w, y = (l.y + Math.sin(t * 0.1 + l.p) * 0.02) * h;
        const a = l.a * (0.7 + 0.3 * Math.sin(t * 0.5 + l.p));
        const rg = ctx.createRadialGradient(x, y, r * 0.75, x, y, r);
        rg.addColorStop(0, hsl(l.c + hue, 85, 62, a));
        rg.addColorStop(1, hsl(l.c + hue, 85, 62, 0));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    },
  };
}

/** Three soft colour clouds slowly moving: calm and minimal. */
export function gradient(hue: number): Scene {
  const blobs = [
    { c: 265, x: 0.25, y: 0.3, r: 0.75, sx: 0.07, sy: 0.05 },
    { c: 200, x: 0.75, y: 0.35, r: 0.7, sx: 0.05, sy: 0.08 },
    { c: 330, x: 0.5, y: 0.8, r: 0.8, sx: 0.06, sy: 0.04 },
  ];
  return {
    frame(ctx, t, w, h) {
      ctx.fillStyle = hsl(250 + hue, 30, 8);
      ctx.fillRect(0, 0, w, h);
      const M = Math.max(w, h);
      for (const b of blobs) {
        const x = (b.x + Math.sin(t * b.sx) * 0.15) * w, y = (b.y + Math.cos(t * b.sy) * 0.15) * h;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, b.r * M);
        rg.addColorStop(0, hsl(b.c + hue, 70, 50, 0.55));
        rg.addColorStop(1, hsl(b.c + hue, 70, 50, 0));
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }
    },
  };
}

/** Raked sand around stones, with a slow band of light passing over. */
export function zen(hue: number): Scene {
  const rocks = [
    { x: 0.3, y: 0.55, r: 0.07 },
    { x: 0.68, y: 0.4, r: 0.05 },
    { x: 0.75, y: 0.75, r: 0.035 },
  ];
  return {
    frame(ctx, t, w, h) {
      ctx.fillStyle = hsl(35 + hue, 18, 78);
      ctx.fillRect(0, 0, w, h);
      const M = Math.min(w, h);
      ctx.lineWidth = Math.max(1, M / 500);
      ctx.strokeStyle = hsl(30 + hue, 15, 62, 0.8);
      for (let y = 0; y < h; y += M / 45) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          let yy = y;
          for (const r of rocks) {
            const dx = x - r.x * w, dy = y - r.y * h, d = Math.hypot(dx, dy), R = r.r * M * 3;
            if (d < R) yy += (dy / (d || 1)) * (R - d) * 0.35;
          }
          if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      for (const r of rocks) {
        for (let k = 1; k <= 4; k++) {
          ctx.beginPath();
          ctx.arc(r.x * w, r.y * h, r.r * M * (1 + k * 0.45), 0, TAU);
          ctx.stroke();
        }
        const rg = ctx.createRadialGradient(r.x * w - r.r * M * 0.3, r.y * h - r.r * M * 0.4, 0, r.x * w, r.y * h, r.r * M * 1.1);
        rg.addColorStop(0, hsl(30 + hue, 6, 46));
        rg.addColorStop(1, hsl(30 + hue, 8, 20));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(r.x * w, r.y * h, r.r * M * 1.15, r.r * M * 0.85, 0.3, 0, TAU);
        ctx.fill();
      }
      // passing light
      const lx = ((t * 0.02) % 1.6 - 0.3) * w;
      const lg = ctx.createLinearGradient(lx - w * 0.25, 0, lx + w * 0.25, 0);
      lg.addColorStop(0, "rgba(255,250,235,0)");
      lg.addColorStop(0.5, "rgba(255,250,235,0.14)");
      lg.addColorStop(1, "rgba(255,250,235,0)");
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, w, h);
    },
  };
}

// ---------- Cool ----------

/** Retro neon horizon: a striped sun over a moving grid. */
export function neon(hue: number): Scene {
  const st = stars(120);
  return {
    frame(ctx, t, w, h) {
      const hz = h * 0.6;
      sky(ctx, w, h, [[0, hsl(260 + hue, 60, 6)], [0.6, hsl(300 + hue, 60, 22)], [0.6, hsl(265 + hue, 60, 6)], [1, hsl(250 + hue, 60, 3)]]);
      drawStars(ctx, st, t, w, h, 0.5);
      const R = Math.min(w, h) * 0.24, cx = w / 2, cy = hz - R * 0.25;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, hz);
      ctx.clip();
      const sg = ctx.createLinearGradient(0, cy - R, 0, cy + R);
      sg.addColorStop(0, hsl(45 + hue, 100, 62));
      sg.addColorStop(1, hsl(320 + hue, 100, 58));
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fill();
      ctx.fillStyle = hsl(265 + hue, 60, 10);
      for (let i = 0; i < 7; i++) {
        const y = cy + R * (0.1 + i * 0.14), th = R * (0.02 + i * 0.012);
        ctx.fillRect(cx - R, y, R * 2, th);
      }
      ctx.restore();
      ctx.strokeStyle = hsl(315 + hue, 100, 62, 0.75);
      ctx.lineWidth = Math.max(1, Math.min(w, h) / 600);
      const speed = (t * 0.25) % 1;
      for (let i = 0; i < 18; i++) {
        const k = (i + speed) / 18;
        const y = hz + (h - hz) * k * k;
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = -14; i <= 14; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * w * 0.012, hz);
        ctx.lineTo(cx + i * w * 0.16, h);
        ctx.stroke();
      }
    },
  };
}

/** A slowly turning nebula with twinkling stars. */
export function nebula(hue: number): Scene {
  const st = stars(380);
  const clouds = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU, d: rand(0.05, 0.3), r: rand(0.25, 0.5), c: [280, 200, 330, 230][i % 4] + rand(-15, 15) }));
  return {
    frame(ctx, t, w, h) {
      ctx.fillStyle = hsl(240 + hue, 50, 3);
      ctx.fillRect(0, 0, w, h);
      const M = Math.max(w, h), cx = w * 0.55, cy = h * 0.45;
      ctx.globalCompositeOperation = "lighter";
      for (const c of clouds) {
        const a = c.a + t * 0.01;
        const x = cx + Math.cos(a) * c.d * M, y = cy + Math.sin(a) * c.d * M * 0.6;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, c.r * M);
        rg.addColorStop(0, hsl(c.c + hue, 75, 45, 0.22));
        rg.addColorStop(1, hsl(c.c + hue, 75, 45, 0));
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.globalCompositeOperation = "source-over";
      drawStars(ctx, st, t, w, h, 1, "235,240,255");
    },
  };
}

/** Topographic contour lines that slowly shift. */
export function contours(hue: number): Scene {
  return {
    frame(ctx, t, w, h) {
      ctx.fillStyle = hsl(220 + hue, 25, 7);
      ctx.fillRect(0, 0, w, h);
      const M = Math.min(w, h);
      const field = (x: number, y: number) =>
        Math.sin(x * 2.1 + t * 0.05) * Math.cos(y * 1.7 - t * 0.04) + Math.sin((x + y) * 1.3 + 1.7) * 0.6 + Math.cos(x * 3.7 - y * 2.9 + t * 0.03) * 0.25;
      const step = Math.max(6, M / 90);
      const cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1;
      const v: number[] = new Array(cols * rows);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) v[j * cols + i] = field((i * step) / M * 2, (j * step) / M * 2);
      ctx.lineWidth = Math.max(1, M / 700);
      for (let lv = -1.6; lv <= 1.6; lv += 0.2) {
        const major = Math.abs(Math.round(lv * 5)) % 4 === 0;
        ctx.strokeStyle = hsl(170 + hue + lv * 20, 60, major ? 62 : 48, major ? 0.55 : 0.25);
        ctx.beginPath();
        for (let j = 0; j < rows - 1; j++) {
          for (let i = 0; i < cols - 1; i++) {
            const a = v[j * cols + i], b = v[j * cols + i + 1], c = v[(j + 1) * cols + i + 1], d = v[(j + 1) * cols + i];
            const pts: [number, number][] = [];
            const x = i * step, y = j * step;
            if ((a < lv) !== (b < lv)) pts.push([x + step * ((lv - a) / (b - a)), y]);
            if ((b < lv) !== (c < lv)) pts.push([x + step, y + step * ((lv - b) / (c - b))]);
            if ((d < lv) !== (c < lv)) pts.push([x + step * ((lv - d) / (c - d)), y + step]);
            if ((a < lv) !== (d < lv)) pts.push([x, y + step * ((lv - a) / (d - a))]);
            if (pts.length >= 2) {
              ctx.moveTo(pts[0][0], pts[0][1]);
              ctx.lineTo(pts[1][0], pts[1][1]);
              if (pts.length === 4) {
                ctx.moveTo(pts[2][0], pts[2][1]);
                ctx.lineTo(pts[3][0], pts[3][1]);
              }
            }
          }
        }
        ctx.stroke();
      }
    },
  };
}
