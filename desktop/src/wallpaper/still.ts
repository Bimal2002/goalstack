// A still picture of a scene, optionally with a quote, for the normal Windows wallpaper
// and for the phone's home and lock screen. Shared with the phone app (npm run phone:assets).

import type { SceneId } from "../lib/model";
import { makeScene } from "./scenes";

export interface StillQuote {
  t: string;
  a?: string;
  hi?: string;
}

export interface StillOptions {
  quote?: StillQuote | null;
  /** Where the quote sits. Phones keep the top clear for the clock. */
  quotePos?: "center" | "lower" | "right";
  /** Seconds of animation to run first, so particles and stars fill the screen. */
  warmup?: number;
}

/** Draw a still of a scene into a new canvas of w x h CSS pixels at the given pixel ratio. */
export async function renderStill(id: SceneId, hue: number, w: number, h: number, dpr = 1, opts: StillOptions = {}): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const ctx = c.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sc = makeScene(id, hue, w, h);
  const frames = Math.round((opts.warmup ?? 5) * 30);
  for (let i = 0; i <= frames; i++) {
    sc.frame(ctx, i / 30, w, h, { x: 0.5, y: 0.5 });
    if (i % 30 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  if (opts.quote) drawQuote(ctx, opts.quote, w, h, opts.quotePos ?? (h > w ? "lower" : "right"));
  return c;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawQuote(ctx: CanvasRenderingContext2D, q: StillQuote, w: number, h: number, pos: "center" | "lower" | "right") {
  const short = Math.min(w, h);
  const boxW = pos === "right" ? Math.min(w * 0.36, 620) : Math.min(w * 0.84, 760);
  const size = Math.max(18, Math.min(pos === "right" ? short * 0.034 : short * 0.06, 44));
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.font = `${size}px "Instrument Serif", "Playfair Display", Georgia, serif`;
  const lines = wrap(ctx, `“${q.t}”`, boxW);
  const hiSize = size * 0.62;
  const bySize = Math.max(12, size * 0.42);
  ctx.font = `${hiSize}px "Noto Sans Devanagari", "Nirmala UI", sans-serif`;
  const hiLines = q.hi ? wrap(ctx, q.hi, boxW) : [];
  const lh = size * 1.22;
  const blockH = lines.length * lh + hiLines.length * hiSize * 1.4 + (q.a && q.a !== "GoalStack" ? bySize * 2.4 : 0);
  const x0 = pos === "right" ? w - boxW - w * 0.06 : (w - boxW) / 2;
  const y0 = pos === "center" ? (h - blockH) / 2 : pos === "lower" ? h * 0.62 - blockH / 2 : h * 0.5 - blockH / 2;
  const align: CanvasTextAlign = pos === "right" ? "left" : "center";
  const tx = pos === "right" ? x0 : w / 2;
  // a soft dark band behind the text keeps it readable on bright scenes
  const pad = size * 0.9;
  const bx = pos === "right" ? x0 + boxW / 2 : w / 2, by = y0 + blockH / 2;
  const rx = boxW / 2 + pad * 2, ry = blockH / 2 + pad * 1.5;
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(1, ry / rx);
  const band = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  band.addColorStop(0, "rgba(0,0,0,0.38)");
  band.addColorStop(0.6, "rgba(0,0,0,0.2)");
  band.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = band;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
  ctx.textAlign = align;
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = size * 0.4;
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  ctx.font = `${size}px "Instrument Serif", "Playfair Display", Georgia, serif`;
  let y = y0 + size;
  for (const l of lines) {
    ctx.fillText(l, tx, y);
    y += lh;
  }
  if (hiLines.length) {
    ctx.font = `${hiSize}px "Noto Sans Devanagari", "Nirmala UI", sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    y += hiSize * 0.2;
    for (const l of hiLines) {
      ctx.fillText(l, tx, y);
      y += hiSize * 1.4;
    }
  }
  if (q.a && q.a !== "GoalStack") {
    ctx.font = `600 ${bySize}px "Inter", "Segoe UI", sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.fillText(`— ${q.a.toUpperCase()}`, tx, y + bySize * 0.9);
  }
  ctx.restore();
}
