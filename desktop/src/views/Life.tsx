import { useState } from "react";
import { useAppState, update } from "../lib/store";
import { Goal } from "../lib/model";
import { progress } from "../lib/progress";
import { GoalCard } from "../components/GoalCard";
import { GoalEditor, newGoal } from "../components/GoalEditor";
import { Ring, Section } from "../components/ui";
import { WidgetBody } from "../widgets/registry";
import { AreaIcon } from "../components/Icon";

export function Life() {
  const s = useAppState();
  const [edit, setEdit] = useState<{ g: Goal; isNew?: boolean } | null>(null);
  const life = s.goals.filter((g) => g.level === "life");
  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Life vision</h1>
          <div className="muted">A vision line and 1–3 long-term goals for each area of life. Review it once a year.</div>
        </div>
      </header>

      <div className="life-areas">
        {s.areas.map((a) => {
          const gs = life.filter((g) => g.areaId === a.id);
          const p = gs.length ? gs.reduce((x, g) => x + progress(s, g), 0) / gs.length : 0;
          return (
            <div key={a.id} className="card life-area" style={{ ["--area" as string]: a.color }}>
              <div className="life-area-head">
                <Ring value={p} size={48} stroke={5} color={a.color}>
                  <AreaIcon icon={a.icon} size={19} color={a.color} />
                </Ring>
                <div className="grow">
                  <b>{a.name}</b>
                  <input
                    className="vision"
                    value={a.vision}
                    placeholder="Who do you want to be in this area?"
                    onChange={(e) =>
                      update((d) => {
                        const x = d.areas.find((y) => y.id === a.id);
                        if (x) x.vision = e.target.value;
                      })
                    }
                  />
                </div>
              </div>
              <div className="goal-list">
                {gs.map((g) => (
                  <GoalCard key={g.id} goal={g} onEdit={(x) => setEdit({ g: x })} />
                ))}
              </div>
              <button className="link-btn" onClick={() => setEdit({ g: newGoal("life", "life", undefined, a.id), isNew: true })}>+ life goal</button>
            </div>
          );
        })}
      </div>

      <Section title="Your life in weeks">
        <div className="card">
          <WidgetBody kind="lifeweeks" size="l" />
          <div className="muted small">Set your birth date and expected years in Settings.</div>
        </div>
      </Section>

      {edit && <GoalEditor goal={edit.g} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}
