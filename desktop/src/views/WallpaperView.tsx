import { useState } from "react";
import { useAppState, update } from "../lib/store";
import { SceneId, WallpaperSettings } from "../lib/model";
import { SCENE_LABEL } from "../wallpaper/scenes";
import { Wallpaper } from "../wallpaper/Wallpaper";
import { Section } from "../components/ui";
import { convertFileSrc } from "@tauri-apps/api/core";
import { invoke, isTauri, pickImagePath, pickMedia, setWindowsWallpaper, setWindowsWallpaperImage } from "../lib/platform";
import { makeScene } from "../wallpaper/scenes";

const SCENES = Object.keys(SCENE_LABEL).filter((k) => k !== "focus" && k !== "celebrate") as SceneId[];

export function WallpaperView() {
  const s = useAppState();
  const wp = s.wallpaper;
  const [err, setErr] = useState("");
  const [winMsg, setWinMsg] = useState("");

  const chooseWindowsWallpaper = async () => {
    setWinMsg("");
    const path = await pickImagePath();
    if (!path) return;
    try {
      await setWindowsWallpaper(path);
      setWinMsg("Done. That picture is now your Windows wallpaper.");
    } catch (e) {
      setWinMsg(String(e));
    }
  };
  // A still of a built-in scene at the screen's full resolution, for the normal Windows wallpaper.
  const useSceneForWindows = async (id: SceneId) => {
    setWinMsg(`Making a still of ${SCENE_LABEL[id]}…`);
    try {
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(window.screen.width), h = Math.round(window.screen.height);
      const c = document.createElement("canvas");
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const ctx = c.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sc = makeScene(id, wp.hue, w, h);
      // Run the scene for a few seconds so particles, stars and rain fill the screen.
      for (let i = 0; i <= 150; i++) {
        sc.frame(ctx, i / 30, w + 40, h, { x: w / 2, y: h / 2 }); // a little wider, so no edge is left unpainted
        if (i % 30 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      await setWindowsWallpaperImage(c.toDataURL("image/jpeg", 0.95));
      setWinMsg(`Done. ${SCENE_LABEL[id]} is now your Windows wallpaper.`);
    } catch (e) {
      setWinMsg(String(e));
    }
  };
  const choosePhotoForAnimated = async () => {
    if (!isTauri) {
      const u = await pickMedia("image");
      if (u) set((w) => void (w.photoSrc = u));
      return;
    }
    const path = await pickImagePath();
    if (path) set((w) => void ((w.photoSrc = convertFileSrc(path)), (w.photoPath = path)));
  };
  const set = (fn: (w: WallpaperSettings) => void) => update((d) => fn(d.wallpaper));

  const toggle = async (on: boolean) => {
    setErr("");
    set((w) => void (w.enabled = on));
    if (!isTauri) {
      if (on) window.open(`${location.pathname}#/wallpaper`, "_blank");
      return;
    }
    try {
      await invoke("wallpaper_set", { enable: on });
    } catch (e) {
      setErr(String(e));
      set((w) => void (w.enabled = false));
    }
  };

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Animated wallpaper</h1>
          <div className="muted">Plays behind your desktop icons and carries your goals. It pauses when a full-screen app is in front.</div>
        </div>
        <label className="switch big-switch">
          <input type="checkbox" checked={wp.enabled} onChange={(e) => toggle(e.target.checked)} />
          <span />
          <b>{wp.enabled ? "On" : "Off"}</b>
        </label>
      </header>
      {err && <div className="banner warn">Could not attach the wallpaper: {err}</div>}
      {!isTauri && (
        <div className="banner">
          This is the browser preview, which can't change your desktop. Install GoalStack for Windows to set your wallpaper. Here, turning it on only opens the wallpaper in a new tab.
        </div>
      )}

      <Section title="Windows wallpaper">
        <div className="card form">
          <div className="muted small">
            Set a picture as your normal Windows desktop picture. It stays after GoalStack closes. The animated wallpaper below plays on top of it while GoalStack runs.
          </div>
          <div className="row-inline">
            <button className="btn accent" disabled={!isTauri} onClick={chooseWindowsWallpaper}>Choose a picture for Windows…</button>
            {wp.source === "photo" && wp.photoPath && (
              <button className="btn" disabled={!isTauri} onClick={async () => {
                setWinMsg("");
                try { await setWindowsWallpaper(wp.photoPath!); setWinMsg("Done. Your chosen photo is now your Windows wallpaper."); } catch (e) { setWinMsg(String(e)); }
              }}>Use my animated photo</button>
            )}
          </div>
          <div className="muted small">Or use a GoalStack scene as a still picture:</div>
          <div className="win-scenes">
            {SCENES.map((k) => (
              <button key={k} className="btn sm" disabled={!isTauri} onClick={() => useSceneForWindows(k)} title={`Set a still of ${SCENE_LABEL[k]} as the Windows wallpaper`}>
                {SCENE_LABEL[k]}
              </button>
            ))}
          </div>
          {winMsg && <div className="muted small">{winMsg}</div>}
        </div>
      </Section>

      <div className="wp-preview-wrap">
        <Wallpaper preview />
      </div>

      <div className="two-col">
        <Section title="Background">
          <div className="card form">
            <div className="seg">
              {(["scene", "video", "photo"] as const).map((k) => (
                <button key={k} className={wp.source === k ? "on" : ""} onClick={() => set((w) => void (w.source = k))}>
                  {k === "scene" ? "Animated scene" : k === "video" ? "My video / GIF" : "My photo + motion"}
                </button>
              ))}
            </div>
            {wp.source === "scene" && (
              <div className="scene-grid">
                {SCENES.map((k) => (
                  <button key={k} className={`scene-tile ${wp.scene === k && !wp.byTimeOfDay ? "on" : ""}`} onClick={() => set((w) => void ((w.scene = k), (w.byTimeOfDay = false)))}>
                    <div className="scene-thumb">
                      <Wallpaper preview forceScene={k} />
                    </div>
                    {SCENE_LABEL[k]}
                  </button>
                ))}
              </div>
            )}
            {wp.source === "video" && (
              <div className="row-inline">
                <button className="btn" onClick={async () => { const u = await pickMedia("video"); if (u) set((w) => void (w.videoSrc = u)); }}>Choose MP4, WebM or GIF…</button>
                <span className="muted small ellipsis">{wp.videoSrc ? "Selected" : "Nothing chosen"}</span>
              </div>
            )}
            {wp.source === "photo" && (
              <>
                <div className="row-inline">
                  <button className="btn" onClick={choosePhotoForAnimated}>Choose photo…</button>
                  <span className="muted small">{wp.photoSrc ? "Selected" : "Nothing chosen"}</span>
                </div>
                <label>
                  Motion
                  <select value={wp.photoMotion} onChange={(e) => set((w) => void (w.photoMotion = e.target.value as WallpaperSettings["photoMotion"]))}>
                    <option value="kenburns">Slow zoom and pan</option>
                    <option value="parallax">Parallax that follows the mouse</option>
                    <option value="sparkle">Light particles over it</option>
                  </select>
                </label>
              </>
            )}
            <label>
              Colour shift
              <input type="range" min={-180} max={180} value={wp.hue} onChange={(e) => set((w) => void (w.hue = Number(e.target.value)))} />
            </label>
            <label>
              Speed
              <input type="range" min={0.2} max={2} step={0.1} value={wp.speed} onChange={(e) => set((w) => void (w.speed = Number(e.target.value)))} />
            </label>
          </div>
        </Section>

        <Section title="Smart switching">
          <div className="card form">
            <label className="inline">
              <input type="checkbox" checked={wp.byTimeOfDay} onChange={(e) => set((w) => void (w.byTimeOfDay = e.target.checked))} /> Change scene by time of day
            </label>
            {wp.byTimeOfDay && (
              <div className="row2">
                {(["morning", "day", "evening", "night"] as const).map((slot) => (
                  <label key={slot}>
                    {slot[0].toUpperCase() + slot.slice(1)}
                    <select value={wp.timeScenes[slot]} onChange={(e) => set((w) => void (w.timeScenes[slot] = e.target.value as SceneId))}>
                      {SCENES.map((k) => (
                        <option key={k} value={k}>{SCENE_LABEL[k]}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}
            <label className="inline">
              <input type="checkbox" checked={wp.focusScene} onChange={(e) => set((w) => void (w.focusScene = e.target.checked))} /> Calm focus scene with the timer during focus
            </label>
            <label className="inline">
              <input type="checkbox" checked={wp.celebrate} onChange={(e) => set((w) => void (w.celebrate = e.target.checked))} /> Fireworks in the evening when I win the day
            </label>
            <label className="inline">
              <input type="checkbox" checked={wp.pauseOnFullscreen} onChange={(e) => set((w) => void (w.pauseOnFullscreen = e.target.checked))} /> Pause when a full-screen app or game is in front
            </label>
            <label className="inline">
              <input type="checkbox" checked={wp.pauseOnBattery} onChange={(e) => set((w) => void (w.pauseOnBattery = e.target.checked))} /> Pause on battery
            </label>
            <label>
              Frame rate cap: {wp.fps} fps
              <input type="range" min={10} max={60} step={5} value={wp.fps} onChange={(e) => set((w) => void (w.fps = Number(e.target.value)))} />
            </label>
          </div>
        </Section>
      </div>

      <Section title="Live info on the wallpaper">
        <div className="card form">
          <div className="chips">
            {(Object.keys(wp.info) as (keyof WallpaperSettings["info"])[]).map((k) => (
              <label key={k} className="inline chip-check">
                <input type="checkbox" checked={wp.info[k]} onChange={(e) => set((w) => void (w.info[k] = e.target.checked))} />
                {{ top3: "Today's top 3", year: "Year progress", countdown: "Countdown", quote: "Quote", timer: "Focus timer" }[k]}
              </label>
            ))}
          </div>
          <div className="row2">
            <label>
              Position
              <select value={wp.infoPos} onChange={(e) => set((w) => void (w.infoPos = e.target.value as WallpaperSettings["infoPos"]))}>
                <option value="tl">Top left</option>
                <option value="tr">Top right</option>
                <option value="bl">Bottom left</option>
                <option value="br">Bottom right</option>
                <option value="center">Centre</option>
              </select>
            </label>
            <label>
              Opacity
              <input type="range" min={0.2} max={1} step={0.05} value={wp.infoOpacity} onChange={(e) => set((w) => void (w.infoOpacity = Number(e.target.value)))} />
            </label>
          </div>
        </div>
      </Section>
    </div>
  );
}
