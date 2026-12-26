import { useAppState, useNow, update } from "../lib/store";
import { TimerMode } from "../lib/model";
import { addDays, dayKey, fmtClock, periodKey } from "../lib/dates";
import { focusMinutesOn } from "../lib/progress";
import { pauseTimer, phaseLength, resumeTimer, startFocus, stopTimer, timerRemaining } from "../lib/actions";
import { Ring, Section } from "../components/ui";
import { useEffect, useState } from "react";
import { FOCUS_SOUNDS, FocusSoundKind, onNoiseChange, playNoise, playingNoise, setNoiseManual, setNoiseVolume, stopNoise } from "../lib/focusSound";

const MODES: { id: TimerMode; label: string; sub: string }[] = [
  { id: "pomodoro", label: "Pomodoro", sub: "25 / 5, long break every 4" },
  { id: "deep50", label: "Deep work", sub: "50 / 10" },
  { id: "deep90", label: "Deep work+", sub: "90 / 15" },
  { id: "custom", label: "Custom", sub: "your length" },
  { id: "stopwatch", label: "Stopwatch", sub: "open-ended" },
];

export function Focus() {
  const s = useAppState();
  useNow(500);
  const t = s.timer;
  const rem = timerRemaining(t);
  const frac = t.durationSec ? 1 - rem / t.durationSec : (rem % 3600) / 3600;
  const goal = s.goals.find((g) => g.id === t.goalId);
  const choices = s.goals.filter((g) => !g.done && ((g.level === "day" && g.period === dayKey()) || (g.level !== "day" && (g.level === "life" || g.period === periodKey(g.level)))));
  const today = focusMinutesOn(s, dayKey());
  const week = Array.from({ length: 7 }, (_, i) => focusMinutesOn(s, dayKey(addDays(new Date(), i - 6))));
  const maxW = Math.max(60, ...week);
  const recent = [...s.sessions].sort((a, b) => b.start - a.start).slice(0, 8);
  const color = t.phase === "focus" ? "var(--accent)" : "var(--good)";

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Focus</h1>
          <div className="muted">Every session is started on a goal, so its minutes count toward that goal.</div>
        </div>
      </header>

      <div className="focus-main card">
        <Ring value={t.running ? frac : 0} size={260} stroke={14} color={color}>
          <div className="focus-time">{t.running ? fmtClock(rem) : fmtClock(t.mode === "stopwatch" ? 0 : phaseLength(s, t.mode, "focus"))}</div>
          <div className="muted">{t.running ? (t.phase === "focus" ? (t.paused ? "Paused" : "Focus") : t.phase === "long" ? "Long break" : "Break") : "Ready"}</div>
          {t.mode === "pomodoro" && <div className="muted small">Round {(t.cycle % s.settings.pomodoro.every) + 1} of {s.settings.pomodoro.every}</div>}
        </Ring>
        <div className="focus-controls">
          <div className="modes">
            {MODES.map((m) => (
              <button
                key={m.id}
                className={`mode ${t.mode === m.id ? "on" : ""}`}
                disabled={t.running}
                onClick={() => update((d) => void ((d.timer.mode = m.id), (d.timer.durationSec = m.id === "stopwatch" ? 0 : phaseLength(d, m.id, "focus")), (d.timer.cycle = 0)))}
              >
                <b>{m.label}</b>
                <span className="small muted">{m.id === "custom" ? `${s.settings.customMin} min` : m.sub}</span>
              </button>
            ))}
          </div>
          {t.mode === "custom" && !t.running && (
            <label className="inline">
              Minutes
              <input type="number" min={1} max={240} value={s.settings.customMin} onChange={(e) => update((d) => void ((d.settings.customMin = Number(e.target.value) || 25), (d.timer.durationSec = d.settings.customMin * 60)))} />
            </label>
          )}
          <label>
            Working on
            <select value={t.goalId ?? ""} onChange={(e) => update((d) => void (d.timer.goalId = e.target.value || undefined))}>
              <option value="">Pick a task or goal</option>
              {choices.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.level === "day" ? "Today · " : `${g.level[0].toUpperCase()}${g.level.slice(1)} · `}
                  {g.title}
                </option>
              ))}
            </select>
          </label>
          {goal && <div className="muted small">Minutes go to “{goal.title}” and everything it links up to.</div>}
          <div className="focus-btns">
            {!t.running && <button className="btn primary lg" onClick={() => startFocus(t.mode, t.goalId)}>Start focus</button>}
            {t.running && !t.paused && <button className="btn lg" onClick={pauseTimer}>Pause</button>}
            {t.running && t.paused && <button className="btn primary lg" onClick={resumeTimer}>Resume</button>}
            {t.running && <button className="btn ghost lg" onClick={stopTimer}>Stop</button>}
          </div>
          <div className="muted small">Hotkey: {s.settings.focusHotkey.replace("CommandOrControl", "Ctrl")} starts or pauses focus from anywhere.</div>
        </div>
      </div>

      <div className="two-col">
        <Section title="This week">
          <div className="card">
            <div className="big">
              {today} <span className="muted small">/ {s.settings.focusTargetMin} min today</span>
            </div>
            <div className="week-bars">
              {week.map((m, i) => {
                const d = addDays(new Date(), i - 6);
                return (
                  <div key={i} className="wb">
                    <div className="wb-bar" style={{ height: `${(m / maxW) * 100}%`, background: m >= s.settings.focusTargetMin ? "var(--good)" : "var(--accent)" }} title={`${m} min`} />
                    <span className="small muted">{d.toLocaleDateString("en-IN", { weekday: "narrow" })}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Section>
        <Section title="Recent sessions">
          <div className="card">
            {recent.length === 0 && <div className="muted">No sessions yet.</div>}
            {recent.map((x) => {
              const g = s.goals.find((y) => y.id === x.goalId);
              return (
                <div key={x.id} className="session-row">
                  <span>{new Date(x.start).toLocaleString("en-IN", { weekday: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  <span className="grow ellipsis">{g?.title ?? "No goal"}</span>
                  <b>{x.minutes} min</b>
                </div>
              );
            })}
          </div>
        </Section>
      </div>

      <FocusSounds />

      <Section title="Focus guard">
        <div className="card form">
          <label className="inline">
            <input type="checkbox" checked={s.settings.guardEnabled} onChange={(e) => update((d) => void (d.settings.guardEnabled = e.target.checked))} />
            During focus, show a calm pause screen when I open a distracting app
          </label>
          <label>
            Distracting apps (one program name per line, as in Task Manager, for example <code>steam.exe</code>)
            <textarea
              rows={4}
              value={s.settings.distracting.join("\n")}
              onChange={(e) => update((d) => void (d.settings.distracting = e.target.value.split("\n")))}
            />
          </label>
          <label>
            Distracting websites (one per line, for example <code>youtube.com</code>)
            <textarea
              rows={4}
              value={(s.settings.blockedSites ?? []).join("\n")}
              onChange={(e) => update((d) => void (d.settings.blockedSites = e.target.value.split("\n")))}
            />
          </label>
          <div className="muted small">
            The app reads the name of the program in front. For browsers (Chrome, Edge, Firefox, Brave, Opera, Vivaldi) it also checks the page title
            for these site names, on this PC only. It never looks at what is on screen and nothing is saved or sent.
          </div>
        </div>
      </Section>
    </div>
  );
}

function FocusSounds() {
  const s = useAppState();
  const fs = s.settings.focusSound ?? { kind: "brown" as FocusSoundKind, volume: 0.5, auto: false };
  const [playing, setPlaying] = useState(playingNoise());
  useEffect(() => onNoiseChange(() => setPlaying(playingNoise())), []);
  const save = (patch: Partial<typeof fs>) => update((d) => void (d.settings.focusSound = { ...fs, ...patch }));
  const pick = (kind: FocusSoundKind) => {
    save({ kind });
    if (playing) playNoise(kind, fs.volume);
  };
  return (
    <Section title="Focus sounds">
      <div className="card form">
        <div className="muted small">Steady background sound that covers voices, traffic and other noise around you. Made by the app, so it works offline.</div>
        <div className="sound-grid">
          {FOCUS_SOUNDS.map((x) => (
            <button key={x.id} className={`sound-tile ${fs.kind === x.id ? "on" : ""}`} onClick={() => pick(x.id)}>
              <b>{x.label}</b>
              <span className="muted small">{x.desc}</span>
            </button>
          ))}
        </div>
        <div className="row-inline">
          <button
            className={`btn ${playing ? "" : "accent"}`}
            onClick={() => {
              if (playing) stopNoise();
              else {
                setNoiseManual(true);
                playNoise(fs.kind, fs.volume);
              }
            }}
          >
            {playing ? "Stop" : "Play"}
          </button>
          <label className="grow">
            Volume
            <input type="range" min={0} max={1} step={0.01} value={fs.volume} onChange={(e) => { const v = Number(e.target.value); save({ volume: v }); setNoiseVolume(v); }} />
          </label>
        </div>
        <label className="inline">
          <input type="checkbox" checked={fs.auto} onChange={(e) => save({ auto: e.target.checked })} />
          Play it by itself during focus sessions, and pause it for breaks
        </label>
      </div>
    </Section>
  );
}
