// "Share my day": draws a good-looking card of today's score, streak and top 3,
// ready to post on Instagram stories, WhatsApp status or X. Made on a canvas,
// saved as a PNG or copied to the clipboard. Nothing is uploaded anywhere.
import { useEffect, useRef, useState } from "react";
import { Copy, Download } from "lucide-react";
import { useAppState } from "../lib/store";
import { dayKey, periodLabel } from "../lib/dates";
import { dayScore, dayTasks, streak, yearElapsed, goalsProgressForYear } from "../lib/progress";
import { Modal } from "./ui";

const W = 1080;
const H = 1350;

function cssVar(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function ShareCard({ onClose }: { onClose: () => void }) {
  const s = useAppState();
  const ref = useRef<HTMLCanvasElement>(null);
  const [note, setNote] = useState("");
  const d = dayScore(s);
  const st = streak(s);
  const won = d.score >= s.settings.dayWonAt;
  const tasks = dayTasks(s, dayKey());
  const top = (tasks.filter((t) => t.top3).length ? tasks.filter((t) => t.top3) : tasks).slice(0, 3);
  const year = String(new Date().getFullYear());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.all([document.fonts.load('400 120px "Instrument Serif"'), document.fonts.load('500 40px "Inter Variable"')]).catch(() => {});
      if (cancelled || !ref.current) return;
      const ctx = ref.current.getContext("2d")!;
      const sky1 = cssVar("--sky1", "#141a2e");
      const sky2 = cssVar("--sky2", "#2a2d52");
      const sky3 = cssVar("--sky3", "#4a4775");
      const accent = cssVar("--accent", "#e8a95a");
      const accent2 = cssVar("--accent2", "#f4c265");
      const mint = "#74c7b8";
      const serif = '"Instrument Serif", Georgia, serif';
      const sans = '"Inter Variable", "Segoe UI", sans-serif';

      // Background
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, sky1);
      g.addColorStop(0.65, sky2);
      g.addColorStop(1, sky3);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(W * 0.8, 160, 0, W * 0.8, 160, 520);
      glow.addColorStop(0, accent + "55");
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      let seed = 42;
      const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      for (let i = 0; i < 120; i++) {
        ctx.globalAlpha = 0.25 + rnd() * 0.6;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(rnd() * W, rnd() * H * 0.7, 0.6 + rnd() * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Header: mark + wordmark + date
      const mark = (x: number, y: number, r: number) => {
        ctx.lineWidth = r * 0.22;
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = r * 0.18;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.57, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = accent2;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.23, 0, Math.PI * 2);
        ctx.fill();
      };
      mark(110, 120, 30);
      ctx.fillStyle = "#fbf6ec";
      ctx.font = `500 34px ${sans}`;
      ctx.textBaseline = "middle";
      ctx.fillText("FocusUp", 160, 121);
      ctx.fillStyle = "rgba(251,246,236,0.65)";
      ctx.font = `400 30px ${sans}`;
      ctx.textAlign = "right";
      ctx.fillText(periodLabel("day", dayKey()), W - 80, 121);
      ctx.textAlign = "left";

      // Headline
      ctx.fillStyle = "#fbf6ec";
      ctx.font = `400 128px ${serif}`;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(won ? "Day won." : "Showing up.", 80, 330);
      ctx.font = `400 40px ${sans}`;
      ctx.fillStyle = "rgba(251,246,236,0.75)";
      ctx.fillText(st > 0 ? `${st}-day streak and counting` : "Every day counts. Today did.", 84, 400);

      // Score ring
      const cx = W - 250;
      const cy = 640;
      const r = 150;
      ctx.lineCap = "round";
      ctx.lineWidth = 26;
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      const rg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      rg.addColorStop(0, accent2);
      rg.addColorStop(1, won ? mint : accent);
      ctx.strokeStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * d.score) / 100);
      ctx.stroke();
      ctx.fillStyle = "#fbf6ec";
      ctx.textAlign = "center";
      ctx.font = `400 120px ${serif}`;
      ctx.fillText(String(d.score), cx, cy + 30);
      ctx.font = `500 26px ${sans}`;
      ctx.fillStyle = "rgba(251,246,236,0.6)";
      ctx.fillText("DAY SCORE", cx, cy + 80);
      ctx.textAlign = "left";

      // Top 3
      ctx.font = `500 26px ${sans}`;
      ctx.fillStyle = "rgba(251,246,236,0.6)";
      ctx.fillText("TODAY'S TOP 3", 84, 520);
      top.forEach((t, i) => {
        const y = 580 + i * 92;
        ctx.lineWidth = 4;
        ctx.strokeStyle = t.done ? mint : "rgba(255,255,255,0.4)";
        ctx.fillStyle = t.done ? mint : "transparent";
        ctx.beginPath();
        ctx.arc(104, y, 20, 0, Math.PI * 2);
        if (t.done) ctx.fill();
        ctx.stroke();
        if (t.done) {
          ctx.strokeStyle = "#0b1a17";
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(94, y);
          ctx.lineTo(101, y + 8);
          ctx.lineTo(115, y - 8);
          ctx.stroke();
        }
        ctx.fillStyle = t.done ? "#fbf6ec" : "rgba(251,246,236,0.75)";
        ctx.font = `500 38px ${sans}`;
        let title = t.title;
        while (ctx.measureText(title).width > 480 && title.length > 4) title = title.slice(0, -2);
        if (title !== t.title) title = title.trimEnd() + "…";
        ctx.fillText(title, 146, y + 13);
      });
      if (!top.length) {
        ctx.font = `400 36px ${sans}`;
        ctx.fillStyle = "rgba(251,246,236,0.7)";
        ctx.fillText("Planning tomorrow's wins.", 84, 590);
      }

      // Stats tiles
      const stats: [string, string][] = [
        [`${d.focusMin}`, "focus minutes"],
        [`${d.habitsDone}/${d.habitsTotal || 0}`, "habits done"],
        [`${Math.round(goalsProgressForYear(s, year) * 100)}%`, `of ${year} goals`],
      ];
      const tw = (W - 160 - 40) / 3;
      stats.forEach(([v, l], i) => {
        const x = 80 + i * (tw + 20);
        const y = 950;
        roundRect(ctx, x, y, tw, 170, 32);
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.14)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#fbf6ec";
        ctx.font = `400 76px ${serif}`;
        ctx.fillText(v, x + 30, y + 98);
        ctx.fillStyle = "rgba(251,246,236,0.6)";
        ctx.font = `400 26px ${sans}`;
        ctx.fillText(l, x + 32, y + 140);
      });

      // Year line
      const el = yearElapsed();
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      roundRect(ctx, 80, 1180, W - 160, 10, 5);
      ctx.fill();
      ctx.fillStyle = accent2;
      roundRect(ctx, 80, 1180, (W - 160) * el, 10, 5);
      ctx.fill();
      ctx.font = `400 26px ${sans}`;
      ctx.fillStyle = "rgba(251,246,236,0.6)";
      ctx.fillText(`${Math.round(el * 100)}% of ${year} gone. Make it count.`, 80, 1235);

      // Footer
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(251,246,236,0.85)";
      ctx.font = `400 34px ${serif}`;
      ctx.fillText("Plan your life. Live your day.", W - 80, 1290);
      ctx.textAlign = "left";
      mark(98, 1281, 14);
      ctx.font = `500 24px ${sans}`;
      ctx.fillStyle = "rgba(251,246,236,0.7)";
      ctx.fillText("FocusUp Desk", 124, 1290);
    })();
    return () => {
      cancelled = true;
    };
  }, [s, d.score, st, won, top, year, d.focusMin, d.habitsDone, d.habitsTotal]);

  const download = () => {
    const a = document.createElement("a");
    a.href = ref.current!.toDataURL("image/png");
    a.download = `focusup-${dayKey()}.png`;
    a.click();
  };
  const copy = async () => {
    try {
      const blob: Blob = await new Promise((res) => ref.current!.toBlob((b) => res(b!), "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setNote("Copied. Paste it into your story, status or post.");
    } catch {
      setNote("Copying isn't allowed here. Use Download instead.");
    }
  };

  return (
    <Modal title="Share your day" onClose={onClose}>
      <div className="share">
        <canvas ref={ref} width={W} height={H} className="share-canvas" />
        <div className="share-side">
          <p className="muted">A card of today's score, streak and top 3, sized for stories and status updates. It's made on your PC and only goes where you post it.</p>
          <button className="btn primary" onClick={download}>
            <Download size={15} /> Download PNG
          </button>
          <button className="btn" onClick={copy}>
            <Copy size={15} /> Copy image
          </button>
          {note && <div className="muted small">{note}</div>}
        </div>
      </div>
    </Modal>
  );
}
