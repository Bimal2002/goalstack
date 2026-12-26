import { useState } from "react";
import { Goal, GoalType, uid } from "../lib/model";
import { useAppState } from "../lib/store";
import { deleteGoal, parentChoices, saveGoal } from "../lib/actions";
import { LEVEL_LABEL, Level, periodKey, periodLabel } from "../lib/dates";
import { Modal } from "./ui";
import { X } from "lucide-react";

const TYPE_LABEL: Record<GoalType, string> = {
  yesno: "Yes / no (rolls up linked goals)",
  number: "Number target",
  checklist: "Milestone checklist",
  habit: "Habit (times per week)",
};

export function newGoal(level: Level, period?: string, parentId?: string, areaId?: string): Goal {
  return {
    id: uid(),
    level,
    period: period ?? periodKey(level),
    title: "",
    areaId: areaId ?? "health",
    parentId,
    weight: 1,
    type: "yesno",
    createdAt: Date.now(),
  };
}

export function GoalEditor({ goal, onClose, isNew }: { goal: Goal; onClose: () => void; isNew?: boolean }) {
  const s = useAppState();
  const [g, setG] = useState<Goal>(() => structuredClone(goal));
  const set = (p: Partial<Goal>) => setG((x) => ({ ...x, ...p }));
  const parents = parentChoices(s, g.level);
  const parent = parents.find((p) => p.id === g.parentId);
  const [newStep, setNewStep] = useState("");

  const save = () => {
    if (!g.title.trim()) return;
    const out = { ...g, title: g.title.trim() };
    if (out.type === "habit") out.log = out.log ?? [];
    if (out.type === "checklist") out.steps = out.steps ?? [];
    saveGoal(out);
    onClose();
  };

  return (
    <Modal title={`${isNew ? "New" : "Edit"} ${LEVEL_LABEL[g.level].toLowerCase()} ${g.level === "day" ? "task" : "goal"}`} onClose={onClose}>
      <div className="form">
        <label>
          Title
          <input autoFocus value={g.title} onChange={(e) => set({ title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && save()} placeholder={g.level === "day" ? "What will you do?" : "What do you want to achieve?"} />
        </label>
        <div className="row2">
          <label>
            Life area
            <select value={g.areaId} onChange={(e) => set({ areaId: e.target.value })}>
              {s.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Type
            <select value={g.type} onChange={(e) => set({ type: e.target.value as GoalType })}>
              {(Object.keys(TYPE_LABEL) as GoalType[]).map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {g.level !== "life" && (
          <label>
            Moves which {g.level === "day" ? "week priority" : g.level === "week" ? "month milestone" : g.level === "month" ? "year goal" : "life goal"}?
            <select value={g.parentId ?? ""} onChange={(e) => set({ parentId: e.target.value || undefined })}>
              <option value="">Not linked</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} {p.level !== "life" ? `(${periodLabel(p.level, p.period)})` : ""}
                </option>
              ))}
            </select>
          </label>
        )}

        {g.type === "number" && (
          <div className="row3">
            <label>
              Now
              <input type="number" value={g.current ?? 0} onChange={(e) => set({ current: Number(e.target.value) })} />
            </label>
            <label>
              Target
              <input type="number" value={g.target ?? 10} onChange={(e) => set({ target: Number(e.target.value) })} />
            </label>
            <label>
              Unit
              <input value={g.unit ?? ""} onChange={(e) => set({ unit: e.target.value })} placeholder="books, km, ₹" />
            </label>
          </div>
        )}

        {g.type === "habit" && (
          <label>
            Times per week
            <input type="number" min={1} max={7} value={g.perWeek ?? 4} onChange={(e) => set({ perWeek: Number(e.target.value) })} />
          </label>
        )}

        {g.type === "checklist" && (
          <div className="steps-edit">
            {(g.steps ?? []).map((st, i) => (
              <div key={st.id} className="step-row">
                <input type="checkbox" checked={st.done} onChange={() => set({ steps: g.steps!.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })} />
                <input value={st.title} onChange={(e) => set({ steps: g.steps!.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                <button className="icon-btn" onClick={() => set({ steps: g.steps!.filter((_, j) => j !== i) })} aria-label="Remove step"><X size={15} /></button>
              </div>
            ))}
            <div className="step-row">
              <input
                value={newStep}
                placeholder="Add a step and press Enter"
                onChange={(e) => setNewStep(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newStep.trim()) {
                    set({ steps: [...(g.steps ?? []), { id: uid(), title: newStep.trim(), done: false }] });
                    setNewStep("");
                  }
                }}
              />
            </div>
          </div>
        )}

        {g.level === "day" && (
          <div className="row3">
            <label className="inline">
              <input type="checkbox" checked={!!g.top3} onChange={(e) => set({ top3: e.target.checked })} /> Top 3 today
            </label>
            <label>
              Remind at
              <input type="time" value={g.remindAt ?? ""} onChange={(e) => set({ remindAt: e.target.value || undefined, reminded: false })} />
            </label>
            {parent?.type === "number" && (
              <label>
                Adds to “{parent.title}”
                <input type="number" value={g.adds ?? 0} onChange={(e) => set({ adds: Number(e.target.value) || undefined })} />
              </label>
            )}
          </div>
        )}

        {g.level !== "day" && g.level !== "life" && (
          <label>
            Weight in its parent (default 1)
            <input type="number" min={0.5} step={0.5} value={g.weight} onChange={(e) => set({ weight: Number(e.target.value) || 1 })} />
          </label>
        )}

        <label>
          Notes
          <textarea rows={2} value={g.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} />
        </label>

        <div className="form-actions">
          {!isNew && (
            <button
              className="btn danger"
              onClick={() => {
                if (confirm(`Delete “${g.title}”? Linked goals below it are kept and move up a level.`)) {
                  deleteGoal(g.id);
                  onClose();
                }
              }}
            >
              Delete
            </button>
          )}
          <span className="grow" />
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={save} disabled={!g.title.trim()}>Save</button>
        </div>
      </div>
    </Modal>
  );
}
