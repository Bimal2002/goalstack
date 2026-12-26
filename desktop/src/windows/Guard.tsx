import { useAppState, useNow } from "../lib/store";
import { stopTimer, timerRemaining } from "../lib/actions";
import { closeSelf, emit, invoke } from "../lib/platform";

export function GuardScreen({ app, site }: { app: string; site?: string }) {
  const s = useAppState();
  useNow(1000);
  const t = s.timer;
  const goal = s.goals.find((g) => g.id === t.goalId);
  const left = Math.ceil(timerRemaining(t) / 60);
  const back = async () => {
    await invoke("minimize_foreground", { exe: app }).catch(() => {});
    closeSelf();
  };
  return (
    <div className="ring-screen guard">
      <div className="ring-label">You're in focus{goal ? " on" : ""}</div>
      {goal && <div className="guard-goal">{goal.title}</div>}
      <div className="muted big">{t.durationSec ? `${left} minute${left === 1 ? "" : "s"} left` : "Stopwatch running"}</div>
      <div className="muted">{site ? site.replace(/^(https?:\/\/)?(www\.)?/, "") : app} can wait. Take a breath and get back to it.</div>
      <div className="ring-btns">
        <button className="btn primary lg" onClick={back}>Back to work</button>
        <button className="btn ghost lg" onClick={() => (emit("guard:snooze", app), closeSelf())}>Allow 1 minute</button>
        <button className="btn ghost lg" onClick={() => (stopTimer(), closeSelf())}>End session</button>
      </div>
    </div>
  );
}
