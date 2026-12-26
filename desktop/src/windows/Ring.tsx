// Full-screen alarm ring. Opens as its own always-on-top window in the app,
// or as an overlay in the browser preview.
import { useEffect, useMemo } from "react";
import { getState, update, useAppState, useNow } from "../lib/store";
import { loopSound } from "../lib/sound";
import { closeSelf, emit, isTauri } from "../lib/platform";
import { dayKey, hhmm } from "../lib/dates";
import { dayTasks } from "../lib/progress";
import { focusOnTopTask } from "../lib/engine";
import { Check, Circle } from "lucide-react";

export function RingScreen({ alarmId, onDone }: { alarmId: string; onDone?: () => void }) {
  const s = useAppState();
  const now = new Date(useNow(1000));
  const alarm = useMemo(() => getState().alarms.find((a) => a.id === alarmId), [alarmId]);
  const top = dayTasks(s, dayKey()).filter((t) => t.top3);

  useEffect(() => {
    if (!alarm) return;
    const stop = loopSound(alarm.sound);
    // Stop ringing after 5 minutes on its own.
    const t = window.setTimeout(() => finish(), 5 * 60 * 1000);
    return () => {
      stop();
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alarm]);

  const finish = () => {
    if (onDone) onDone();
    else closeSelf();
  };

  const snooze = () => {
    update((d) => {
      const a = d.alarms.find((x) => x.id === alarmId);
      if (a) {
        a.snoozedUntil = Date.now() + a.snoozeMin * 60000;
        a.enabled = true;
      }
    });
    finish();
  };

  const focus = () => {
    if (!alarm?.startFocusMin) return;
    if (isTauri) emit("ring:focus", alarm.startFocusMin);
    else focusOnTopTask(alarm.startFocusMin);
    finish();
  };

  return (
    <div className="ring-screen">
      <div className="ring-time">{hhmm(now)}</div>
      <div className="ring-label">{alarm?.label || "Alarm"}</div>
      {top.length > 0 && (
        <div className="ring-top">
          <div className="muted">Today's top 3</div>
          {top.map((t) => (
            <div key={t.id} className={t.done ? "done" : ""}>
              {t.done ? <Check size={16} strokeWidth={3} /> : <Circle size={14} />} {t.title}
            </div>
          ))}
        </div>
      )}
      <div className="ring-btns">
        {alarm?.startFocusMin ? (
          <button className="btn primary lg" onClick={focus}>
            Start {alarm.startFocusMin}-min focus
          </button>
        ) : null}
        <button className={`btn lg ${alarm?.startFocusMin ? "" : "primary"}`} onClick={finish}>
          Dismiss
        </button>
        <button className="btn ghost lg" onClick={snooze}>
          Snooze {alarm?.snoozeMin ?? 5} min
        </button>
      </div>
    </div>
  );
}
