import { useState } from "react";
import { useAppState, update } from "../lib/store";
import { Alarm, SoundId, uid } from "../lib/model";
import { SOUND_LABEL, playSound } from "../lib/sound";
import { Empty, Modal, Section } from "../components/ui";
import { openRing } from "../lib/engine";
import { Volume2 } from "lucide-react";

const DAY = ["S", "M", "T", "W", "T", "F", "S"];

function blank(): Alarm {
  return { id: uid(), time: "09:00", days: [1, 2, 3, 4, 5], label: "", sound: "chime", snoozeMin: 5, enabled: true, kind: "ring" };
}

export function Alarms() {
  const s = useAppState();
  const [edit, setEdit] = useState<{ a: Alarm; isNew?: boolean } | null>(null);
  const list = [...s.alarms].sort((a, b) => a.time.localeCompare(b.time));
  const presets: [string, string, number[]][] = [
    ["Start work", "09:00", [1, 2, 3, 4, 5]],
    ["Drink water", "11:00", [0, 1, 2, 3, 4, 5, 6]],
    ["Stretch break", "15:30", [1, 2, 3, 4, 5]],
    ["End the work day", "18:30", [1, 2, 3, 4, 5]],
    ["Plan tomorrow", "21:30", [0, 1, 2, 3, 4, 5, 6]],
  ];
  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Alarms</h1>
          <div className="muted">Alarms ring while your PC is on. Morning wake-up is best left to your phone.</div>
        </div>
        <button className="btn primary" onClick={() => setEdit({ a: blank(), isNew: true })}>+ Alarm</button>
      </header>

      <Section title="Your alarms">
        {list.length === 0 && <Empty>No alarms yet.</Empty>}
        <div className="alarm-list">
          {list.map((a) => (
            <div key={a.id} className={`card alarm ${a.enabled ? "" : "off"}`} onClick={() => setEdit({ a })}>
              <div className="alarm-time">{a.time}</div>
              <div className="grow">
                <b>{a.label || "Alarm"}</b>
                <div className="muted small">
                  {a.days.length === 0 ? "Once" : a.days.length === 7 ? "Every day" : a.days.length === 5 && !a.days.includes(0) && !a.days.includes(6) ? "Weekdays" : a.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")}
                  {" · "}
                  {a.kind === "ring" ? "Full-screen ring" : "Quiet notification"} · {SOUND_LABEL[a.sound]}
                  {a.startFocusMin ? ` · starts ${a.startFocusMin}-min focus` : ""}
                  {a.snoozedUntil ? ` · snoozed to ${new Date(a.snoozedUntil).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}
                </div>
              </div>
              <label className="switch" onClick={(e) => e.stopPropagation()}>
                <input type="checkbox" checked={a.enabled} onChange={(e) => update((d) => void (d.alarms.find((x) => x.id === a.id)!.enabled = e.target.checked))} />
                <span />
              </label>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Quick presets">
        <div className="chips">
          {presets.map(([label, time, days]) => (
            <button key={label} className="btn ghost sm" onClick={() => update((d) => void d.alarms.push({ ...blank(), label, time, days, kind: label === "Drink water" || label === "Stretch break" ? "notify" : "ring" }))}>
              + {label} · {time}
            </button>
          ))}
        </div>
      </Section>

      {edit && <AlarmEditor alarm={edit.a} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}

function AlarmEditor({ alarm, isNew, onClose }: { alarm: Alarm; isNew?: boolean; onClose: () => void }) {
  const s = useAppState();
  const [a, setA] = useState<Alarm>(structuredClone(alarm));
  const set = (p: Partial<Alarm>) => setA((x) => ({ ...x, ...p }));
  const save = () => {
    update((d) => {
      const i = d.alarms.findIndex((x) => x.id === a.id);
      const out = { ...a, lastFired: undefined };
      if (i >= 0) d.alarms[i] = out;
      else d.alarms.push(out);
    });
    onClose();
  };
  return (
    <Modal title={isNew ? "New alarm" : "Edit alarm"} onClose={onClose}>
      <div className="form">
        <div className="row2">
          <label>
            Time
            <input type="time" value={a.time} onChange={(e) => set({ time: e.target.value })} />
          </label>
          <label>
            Label
            <input value={a.label} placeholder="Start work" onChange={(e) => set({ label: e.target.value })} />
          </label>
        </div>
        <div>
          <div className="lbl">Repeat (none selected = once)</div>
          <div className="day-pick">
            {DAY.map((d, i) => (
              <button key={i} className={a.days.includes(i) ? "on" : ""} onClick={() => set({ days: a.days.includes(i) ? a.days.filter((x) => x !== i) : [...a.days, i].sort() })}>
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="row2">
          <label>
            How it alerts
            <select value={a.kind} onChange={(e) => set({ kind: e.target.value as Alarm["kind"] })}>
              <option value="ring">Full-screen ring over everything</option>
              <option value="notify">Quiet Windows notification</option>
            </select>
          </label>
          <label>
            Sound
            <div className="row-inline">
              <select value={a.sound} onChange={(e) => set({ sound: e.target.value as SoundId })}>
                {(Object.keys(SOUND_LABEL) as SoundId[]).map((k) => (
                  <option key={k} value={k} disabled={k === "custom" && !s.customSound}>
                    {SOUND_LABEL[k]}
                    {k === "custom" && !s.customSound ? " (add in Settings)" : ""}
                  </option>
                ))}
              </select>
              <button className="btn ghost sm" onClick={() => playSound(a.sound)} aria-label="Preview sound"><Volume2 size={15} /></button>
            </div>
          </label>
        </div>
        <div className="row2">
          <label>
            Snooze minutes
            <input type="number" min={1} max={60} value={a.snoozeMin} onChange={(e) => set({ snoozeMin: Number(e.target.value) || 5 })} />
          </label>
          <label>
            Then start a focus session (minutes, 0 = no)
            <input type="number" min={0} max={240} value={a.startFocusMin ?? 0} onChange={(e) => set({ startFocusMin: Number(e.target.value) || undefined })} />
          </label>
        </div>
        <div className="form-actions">
          {!isNew && (
            <button className="btn danger" onClick={() => (update((d) => void (d.alarms = d.alarms.filter((x) => x.id !== a.id))), onClose())}>
              Delete
            </button>
          )}
          {!isNew && <button className="btn ghost" onClick={() => openRing(a.id)}>Test ring</button>}
          <span className="grow" />
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={save}>Save</button>
        </div>
      </div>
    </Modal>
  );
}
