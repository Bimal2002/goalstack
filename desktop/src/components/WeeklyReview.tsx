// The Sunday review: look back at the week, write two lines, and set up next week.
// It is offered on Sunday evening, and on Monday and Tuesday if it was skipped.
import { useState } from "react";
import { ArrowRight, Check, CornerDownRight } from "lucide-react";
import { useAppState, update } from "../lib/store";
import { AppState, uid } from "../lib/model";
import { addDays, dayKey, parseDay, periodRange, shiftPeriod, weekKey } from "../lib/dates";
import { activeHabits, dayTasks, firstDay, focusMinutesOn, progress, scoreFor } from "../lib/progress";
import { Modal } from "./ui";
import { AreaIcon } from "./Icon";

/** The week waiting for a review, or null. */
export function reviewDue(s: AppState, now = new Date()): string | null {
  const dow = now.getDay(); // 0 = Sunday
  let wk: string | null = null;
  if (dow === 0 && now.getHours() >= 17) wk = weekKey(now);
  else if (dow === 1 || dow === 2) wk = shiftPeriod("week", weekKey(now), -1);
  if (!wk) return null;
  if (s.lastReview?.week && s.lastReview.week >= wk) return null;
  // Nothing to review for a week before the app was used.
  if (dayKey(addDays(periodRange("week", wk)[1], -1)) < firstDay(s)) return null;
  return wk;
}

export function WeeklyReview({ week, onClose }: { week: string; onClose: () => void }) {
  const s = useAppState();
  const [step, setStep] = useState(0);
  const saved = s.reviews?.[week];
  const [well, setWell] = useState(saved?.well ?? "");
  const [change, setChange] = useState(saved?.change ?? "");
  const [carried, setCarried] = useState<string[]>([]);
  const [start, end] = periodRange("week", week);
  const next = shiftPeriod("week", week, 1);
  const from = firstDay(s);
  const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(start, i))).filter((k) => k <= dayKey() && k >= from);
  const scores = days.map((k) => ({ k, sc: scoreFor(s, k) }));
  const won = scores.filter((x) => x.sc >= s.settings.dayWonAt).length;
  const avg = days.length ? Math.round(scores.reduce((a, x) => a + x.sc, 0) / days.length) : 0;
  const best = scores.reduce<{ k: string; sc: number } | null>((b, x) => (!b || x.sc > b.sc ? x : b), null);
  const focus = days.reduce((a, k) => a + focusMinutesOn(s, k), 0);
  const tasks = days.flatMap((k) => dayTasks(s, k));
  const top = tasks.filter((t) => t.top3);
  const hab = activeHabits(s);
  const habitHits = hab.reduce((a, h) => a + days.filter((k) => h.log?.includes(k)).length, 0);
  const habitTarget = hab.reduce((a, h) => a + Math.min(days.length, h.perWeek ?? 7), 0);
  const priorities = s.goals.filter((g) => g.level === "week" && g.period === week);
  const open = priorities.filter((g) => progress(s, g) < 1);
  const nextHas = (title: string) => s.goals.some((g) => g.level === "week" && g.period === next && g.title === title);
  const label = `${start.getDate()} – ${addDays(end, -1).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}`;

  const carry = (id: string) => {
    const g = s.goals.find((x) => x.id === id);
    if (!g) return;
    update((d) => {
      d.goals.push({ ...JSON.parse(JSON.stringify(g)), id: uid(), period: next, done: false, createdAt: Date.now(), mod: undefined });
    });
    setCarried((c) => [...c, id]);
  };
  const finish = () => {
    update((d) => {
      d.reviews = { ...(d.reviews ?? {}), [week]: { well: well.trim(), change: change.trim(), at: Date.now() } };
      d.lastReview = { ...(d.lastReview ?? {}), week };
    });
    onClose();
  };

  return (
    <Modal title={`Weekly review · ${label}`} onClose={onClose} wide>
      <div className="rv-steps">
        {["Look back", "Reflect", "Next week"].map((t, i) => (
          <button key={t} className={`rv-step ${i === step ? "on" : ""} ${i < step ? "done" : ""}`} onClick={() => setStep(i)}>
            <span>{i < step ? <Check size={12} strokeWidth={3} /> : i + 1}</span> {t}
          </button>
        ))}
      </div>

      {step === 0 && (
        <div className="rv-body">
          <div className="rv-stats">
            <div><b>{won}<small>/{days.length}</small></b><span>days won</span></div>
            <div><b>{avg}</b><span>average score</span></div>
            <div><b>{(focus / 60).toFixed(1)}<small> h</small></b><span>focused</span></div>
            <div><b>{top.length ? `${top.filter((t) => t.done).length}/${top.length}` : "–"}</b><span>top-3 done</span></div>
            <div><b>{habitTarget ? `${habitHits}/${habitTarget}` : "–"}</b><span>habits hit</span></div>
          </div>
          {best && best.sc > 0 && (
            <p className="rv-line">Best day: <b>{parseDay(best.k).toLocaleDateString("en-IN", { weekday: "long" })}</b> with {best.sc} points.</p>
          )}
          <div className="rv-list">
            {priorities.length === 0 && <div className="muted small">No week priorities were set. Next week, pick 3 to 5.</div>}
            {priorities.map((g) => {
              const a = s.areas.find((x) => x.id === g.areaId);
              const p = progress(s, g);
              return (
                <div key={g.id} className="rv-item" style={{ ["--area" as string]: a?.color ?? "var(--accent)" }}>
                  <AreaIcon icon={a?.icon} size={15} color={a?.color} />
                  <span className="grow">{g.title}</span>
                  <div className="feed-bar rv-bar"><div style={{ width: `${p * 100}%` }} /></div>
                  <b className="rv-pct">{Math.round(p * 100)}%</b>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="rv-body form">
          <label>What went well this week?<textarea rows={3} value={well} onChange={(e) => setWell(e.target.value)} placeholder="Finished the Week view. Walked 5 days out of 7." /></label>
          <label>What will you do differently next week?<textarea rows={3} value={change} onChange={(e) => setChange(e.target.value)} placeholder="Start focus before checking messages." /></label>
        </div>
      )}

      {step === 2 && (
        <div className="rv-body">
          <p className="rv-line">{open.length ? "Carry unfinished priorities into next week, or let them go." : "Every priority is finished. Pick fresh ones for next week in the Week plan."}</p>
          <div className="rv-list">
            {open.map((g) => {
              const a = s.areas.find((x) => x.id === g.areaId);
              const done = carried.includes(g.id) || nextHas(g.title);
              return (
                <div key={g.id} className="rv-item" style={{ ["--area" as string]: a?.color ?? "var(--accent)" }}>
                  <AreaIcon icon={a?.icon} size={15} color={a?.color} />
                  <span className="grow">{g.title}</span>
                  <span className="muted small">{Math.round(progress(s, g) * 100)}%</span>
                  {done ? <span className="chip"><Check size={12} /> In next week</span> : <button className="btn ghost sm" onClick={() => carry(g.id)}><CornerDownRight size={13} /> Carry over</button>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose}>Later</button>
        {step < 2 ? (
          <button className="btn accent" onClick={() => setStep(step + 1)}>Next <ArrowRight size={14} /></button>
        ) : (
          <button className="btn accent" onClick={finish}><Check size={14} /> Finish review</button>
        )}
      </div>
    </Modal>
  );
}
