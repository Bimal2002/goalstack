import { useEffect, useRef, useState } from "react";
import { useAppState, useNow } from "../lib/store";
import { makeScene } from "./scenes";
import type { AppState, SceneId } from "../lib/model";
import { dayScore, dayTasks, goalsProgressForYear, yearElapsed } from "../lib/progress";
import { dayKey, daysBetween, fmtClock, parseDay } from "../lib/dates";
import { timerRemaining } from "../lib/actions";
import { desktopState } from "../lib/platform";
import { Check, Circle } from "lucide-react";
import { pickQuote } from "../lib/quotes";

export function activeScene(s: AppState, now = new Date()): { scene: SceneId; special: boolean } {
  const wp = s.wallpaper;
  if (wp.focusScene && s.timer.running && s.timer.phase === "focus") return { scene: "focus", special: true };
  if (wp.celebrate && now.getHours() >= 18 && dayScore(s).score >= s.settings.dayWonAt) return { scene: "celebrate", special: true };
  if (wp.byTimeOfDay) {
    const h = now.getHours();
    const slot = h >= 5 && h < 11 ? "morning" : h >= 11 && h < 17 ? "day" : h >= 17 && h < 21 ? "evening" : "night";
    return { scene: wp.timeScenes[slot], special: false };
  }
  return { scene: wp.scene, special: false };
}

export function Wallpaper({ preview, forceScene }: { preview?: boolean; forceScene?: SceneId }) {
  const s = useAppState();
  const wp = s.wallpaper;
  useNow(preview ? 2000 : 10000); // re-check time-of-day and special scenes
  const { scene, special } = forceScene ? { scene: forceScene, special: true } : activeScene(s);
  const showMedia = !special && wp.source !== "scene";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const mouse = useRef({ x: 0.5, y: 0.5 });
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  // Pause when a full-screen app is in front, or on battery.
  useEffect(() => {
    if (preview) return;
    const check = async () => {
      const d = await desktopState();
      setPaused((wp.pauseOnFullscreen && d.fullscreen) || (wp.pauseOnBattery && d.onBattery) || document.hidden);
    };
    check();
    const t = window.setInterval(check, 2000);
    return () => window.clearInterval(t);
  }, [preview, wp.pauseOnFullscreen, wp.pauseOnBattery]);

  useEffect(() => {
    const m = (e: MouseEvent) => (mouse.current = { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight });
    window.addEventListener("mousemove", m);
    return () => window.removeEventListener("mousemove", m);
  }, []);

  // Canvas scene loop.
  useEffect(() => {
    if (showMedia && wp.photoMotion !== "sparkle") return;
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = preview ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    const resize = () => {
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = w * dpr;
      c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const sc = showMedia ? makeScene("particles", wp.hue, w, h) : makeScene(scene, wp.hue, w, h);
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    const minGap = 1000 / Math.max(5, wp.fps);
    let last = 0;
    let t = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (pausedRef.current) {
        prev = now;
        return;
      }
      if (now - last < minGap) return;
      last = now;
      t += ((now - prev) / 1000) * wp.speed;
      prev = now;
      if (showMedia) {
        ctx.clearRect(0, 0, w, h);
        ctx.globalAlpha = 0.6;
      }
      sc.frame(ctx, t, w, h, mouse.current);
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [scene, wp.hue, wp.fps, wp.speed, preview, showMedia, wp.photoMotion]);

  return (
    <div className={`wallpaper ${preview ? "preview" : ""} ${paused ? "paused" : ""}`}>
      {showMedia && wp.source === "video" && wp.videoSrc && (
        /\.gif($|\?)/i.test(wp.videoSrc) ? <img className="wp-media" src={wp.videoSrc} /> : <video className="wp-media" src={wp.videoSrc} autoPlay loop muted playsInline ref={(v) => {
            if (v) void (paused ? v.pause() : v.play().catch(() => {}));
          }} />
      )}
      {showMedia && wp.source === "photo" && wp.photoSrc && (
        <div
          className={`wp-photo motion-${wp.photoMotion}`}
          style={{
            backgroundImage: `url("${wp.photoSrc}")`,
            transform: wp.photoMotion === "parallax" ? `scale(1.08) translate(${(0.5 - mouse.current.x) * 30}px, ${(0.5 - mouse.current.y) * 30}px)` : undefined,
            animationPlayState: paused ? "paused" : "running",
          }}
        />
      )}
      {(!showMedia || wp.photoMotion === "sparkle") && <canvas ref={canvasRef} className="wp-canvas" style={showMedia ? { mixBlendMode: "screen" } : undefined} />}
      <InfoLayer s={s} preview={preview} />
    </div>
  );
}

function InfoLayer({ s, preview }: { s: AppState; preview?: boolean }) {
  useNow(1000);
  const wp = s.wallpaper;
  const i = wp.info;
  const top = dayTasks(s, dayKey()).filter((t) => t.top3);
  const y = String(new Date().getFullYear());
  const nextCd = [...s.countdowns].filter((c) => c.date >= dayKey()).sort((a, b) => a.date.localeCompare(b.date))[0];
  const q = pickQuote(s.quoteSettings, s.quotes);
  const t = s.timer;
  const goal = s.goals.find((g) => g.id === t.goalId);
  if (!Object.values(i).some(Boolean)) return null;
  return (
    <div className={`wp-info pos-${wp.infoPos} ${preview ? "small" : ""}`} style={{ opacity: wp.infoOpacity }}>
      {i.timer && t.running && (
        <div className="wp-timer">
          <div className="wp-timer-time">{fmtClock(timerRemaining(t))}</div>
          <div>{t.phase === "focus" ? `Focus · ${goal?.title ?? ""}` : "Break"}</div>
        </div>
      )}
      {i.top3 && top.length > 0 && (
        <div className="wp-block">
          <div className="wp-label">Today</div>
          {top.map((x) => (
            <div key={x.id} className={x.done ? "done" : ""}>
              <span className="wp-dot">{x.done ? <Check size={14} strokeWidth={3} /> : <Circle size={12} />}</span> {x.title}
            </div>
          ))}
        </div>
      )}
      {i.year && (
        <div className="wp-block">
          <div className="wp-label">
            {y}: {Math.round(yearElapsed() * 100)}% gone · goals {Math.round(goalsProgressForYear(s, y) * 100)}%
          </div>
          <div className="wp-yearbar">
            <div style={{ width: `${yearElapsed() * 100}%` }} />
            <div className="g" style={{ width: `${goalsProgressForYear(s, y) * 100}%` }} />
          </div>
        </div>
      )}
      {i.countdown && nextCd && (
        <div className="wp-block">
          <b>{daysBetween(new Date(), parseDay(nextCd.date))}</b> days to {nextCd.title}
        </div>
      )}
      {i.quote && q && (
        <div className="wp-quote">
          “{q.t}”
          {s.quoteSettings.hindi && q.hi && <div className="wp-quote-hi">{q.hi}</div>}
          {q.a && q.a !== "GoalStack" && <div className="wp-quote-by">{q.a}</div>}
        </div>
      )}
    </div>
  );
}
