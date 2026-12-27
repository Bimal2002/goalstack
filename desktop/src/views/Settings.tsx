import { useEffect, useRef, useState } from "react";
import { useAppState, update, replaceState, getState } from "../lib/store";
import { ACCENTS, BACKDROPS, DEFAULT_AREAS, emptyState, sampleState, uid } from "../lib/model";
import { AREA_ICONS, AreaIcon } from "../components/Icon";
import { Section } from "../components/ui";
import { WIDGET_INFO } from "../widgets/registry";
import { removeDesktopWidget } from "../widgets/desktop";
import { isStoreInstall, isTauri, setAutostart } from "../lib/platform";
import { registerHotkeys } from "../lib/engine";
import { playSound } from "../lib/sound";
import { Volume2, X } from "lucide-react";
import { PhonePanel } from "../components/PhonePanel";
import { DrivePanel } from "../components/DrivePanel";
import { driveReady } from "../lib/gdrive";
import { UpdatePanel } from "../components/UpdatePanel";
import { QUOTE_CATS, QUOTES, pickQuote, type QuoteSettings } from "../lib/quotes";

export function Settings() {
  const s = useAppState();
  const st = s.settings;
  const [store, setStore] = useState(false);
  useEffect(() => void isStoreInstall().then(setStore), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const soundRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const set = (fn: (x: typeof st) => void) => update((d) => fn(d.settings));

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `focusup-desk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Settings</h1>
          <div className="muted">Everything stays on this PC unless you sign in with Google for Drive backup. No GoalStack account, no server, no tracking.</div>
        </div>
      </header>
      {msg && <div className="banner">{msg}</div>}

      <Section title="Appearance">
        <div className="card form">
          <div className="lbl">Background</div>
          <div className="backdrop-grid">
            {BACKDROPS.map((b) => (
              <button key={b.id} className={`backdrop-tile ${st.backdrop === b.id ? "on" : ""}`} onClick={() => set((x) => void ((x.backdrop = b.id), (x.theme = b.light ? "light" : "dark")))}>
                <span className="backdrop-sw" style={{ background: `radial-gradient(120% 90% at 85% 0%, ${b.swatch[2]}55, transparent 60%), linear-gradient(160deg, ${b.swatch[1]}, ${b.swatch[0]})` }}>
                  <i />
                  <b style={{ background: ACCENTS.find((a) => a.id === st.accent)?.color }} />
                </span>
                {b.name}
              </button>
            ))}
          </div>
          <div className="lbl">Accent colour</div>
          <div className="accent-row">
            {ACCENTS.map((a) => (
              <button key={a.id} title={a.name} aria-label={a.name} className={`accent-dot ${st.accent === a.id ? "on" : ""}`} style={{ background: `linear-gradient(135deg, ${a.color2}, ${a.color})` }} onClick={() => set((x) => void (x.accent = a.id))} />
            ))}
          </div>
          <label data-no-translate>
            Language / भाषा
            <select value={st.language ?? "en"} onChange={(e) => {
              const v = e.target.value as "en" | "hi";
              set((x) => void (x.language = v));
              // Reload so every label switches; desktop widgets switch the next time they open.
              window.setTimeout(() => location.reload(), 1500);
            }}>
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </label>
        </div>
      </Section>

      <div className="two-col">
        <Section title="You">
          <div className="card form">
            <label>
              Your name
              <input value={st.name} onChange={(e) => set((x) => void (x.name = e.target.value))} />
            </label>
            <div className="row2">
              <label>
                Birth date (for life in weeks)
                <input type="date" value={st.birthDate} onChange={(e) => set((x) => void (x.birthDate = e.target.value))} />
              </label>
              <label>
                Expected years
                <input type="number" min={40} max={120} value={st.lifeYears} onChange={(e) => set((x) => void (x.lifeYears = Number(e.target.value) || 80))} />
              </label>
            </div>
            <div className="row2">
              <label>
                Daily focus target (minutes)
                <input type="number" min={0} step={15} value={st.focusTargetMin} onChange={(e) => set((x) => void (x.focusTargetMin = Number(e.target.value)))} />
              </label>
              <label>
                Score that wins the day
                <input type="number" min={10} max={100} value={st.dayWonAt} onChange={(e) => set((x) => void (x.dayWonAt = Number(e.target.value) || 70))} />
              </label>
            </div>
            <label>
              Currency symbol
              <input value={st.currency} onChange={(e) => set((x) => void (x.currency = e.target.value))} />
            </label>
          </div>
        </Section>

        <Section title="Focus timer">
          <div className="card form">
            <div className="row2">
              <label>
                Pomodoro focus
                <input type="number" value={st.pomodoro.focus} onChange={(e) => set((x) => void (x.pomodoro.focus = Number(e.target.value) || 25))} />
              </label>
              <label>
                Short break
                <input type="number" value={st.pomodoro.short} onChange={(e) => set((x) => void (x.pomodoro.short = Number(e.target.value) || 5))} />
              </label>
              <label>
                Long break
                <input type="number" value={st.pomodoro.long} onChange={(e) => set((x) => void (x.pomodoro.long = Number(e.target.value) || 15))} />
              </label>
              <label>
                Long break every
                <input type="number" value={st.pomodoro.every} onChange={(e) => set((x) => void (x.pomodoro.every = Number(e.target.value) || 4))} />
              </label>
            </div>
            <label className="inline">
              <input type="checkbox" checked={st.autoStartBreaks} onChange={(e) => set((x) => void (x.autoStartBreaks = e.target.checked))} /> Start breaks automatically
            </label>
            <div className="lbl">Your own alarm sound</div>
            <div className="row-inline">
              <button className="btn" onClick={() => soundRef.current?.click()}>Choose MP3…</button>
              {s.customSound && <button className="btn ghost" onClick={() => playSound("custom")}><Volume2 size={14} /> Play</button>}
              {s.customSound && <button className="btn ghost" onClick={() => update((d) => void (d.customSound = undefined))}>Remove</button>}
              <input
                ref={soundRef}
                type="file"
                accept="audio/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > 3_000_000) return setMsg("Please pick a sound under 3 MB.");
                  const r = new FileReader();
                  r.onload = () => update((d) => void (d.customSound = String(r.result)));
                  r.readAsDataURL(f);
                }}
              />
            </div>
          </div>
        </Section>
      </div>

      <Section title="Phone">
        <PhonePanel />
      </Section>

      <div className="two-col">
        <Section title="Windows">
          <div className="card form">
            {store ? (
              <div className="muted small">To start GoalStack with Windows, turn it on in Windows Settings, then Apps, then Startup.</div>
            ) : (
            <label className="inline">
              <input
                type="checkbox"
                checked={st.startWithWindows}
                onChange={(e) => {
                  set((x) => void (x.startWithWindows = e.target.checked));
                  setAutostart(e.target.checked);
                }}
              />
              Start with Windows, minimised to the tray
            </label>
            )}
            <label>
              Quick-add hotkey
              <input value={st.quickAddHotkey} onChange={(e) => set((x) => void (x.quickAddHotkey = e.target.value))} onBlur={() => registerHotkeys()} />
            </label>
            <label>
              Focus start/pause hotkey
              <input value={st.focusHotkey} onChange={(e) => set((x) => void (x.focusHotkey = e.target.value))} onBlur={() => registerHotkeys()} />
            </label>
            <div className="muted small">Format: CommandOrControl+Alt+Space (CommandOrControl means Ctrl on Windows).</div>
            {!isTauri && <div className="muted small">Hotkeys and start-with-Windows work in the installed app.</div>}
          </div>
        </Section>

        <Section title="Desktop widgets">
          <div className="card">
            {s.widgets.length === 0 && <div className="muted">None yet. Use the pin button on any dashboard widget to pin it to your desktop.</div>}
            {s.widgets.map((w) => (
              <div key={w.id} className="session-row">
                <span className="grow">{WIDGET_INFO[w.kind].title}</span>
                <span className="muted small">
                  {w.size.toUpperCase()} · {w.style}
                </span>
                <button className="btn ghost sm" onClick={() => removeDesktopWidget(w.id)}>Remove</button>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <div className="two-col">
        <Section title="Life areas">
          <div className="card form">
            {s.areas.map((a, i) => (
              <div key={a.id}>
                <div className="area-row">
                  <button className="area-chip" style={{ ["--c" as string]: a.color, border: "none", cursor: "pointer" }} title="Change icon" onClick={() => setPick(pick === a.id ? null : a.id)}>
                    <AreaIcon icon={a.icon} size={17} color={a.color} />
                  </button>
                  <input value={a.name} onChange={(e) => update((d) => void (d.areas[i].name = e.target.value))} />
                  <input type="color" value={a.color} onChange={(e) => update((d) => void (d.areas[i].color = e.target.value))} />
                  <button
                    className="icon-btn"
                    title="Remove area"
                    onClick={() => {
                      if (s.goals.some((g) => g.areaId === a.id)) return setMsg(`“${a.name}” still has goals. Move them to another area first.`);
                      update((d) => void (d.areas = d.areas.filter((x) => x.id !== a.id)));
                    }}
                  >
                    <X size={15} />
                  </button>
                </div>
                {pick === a.id && (
                  <div className="icon-pick">
                    {Object.keys(AREA_ICONS).map((k) => (
                      <button key={k} className={a.icon === k ? "on" : ""} title={k} onClick={() => (update((d) => void (d.areas[i].icon = k)), setPick(null))}>
                        <AreaIcon icon={k} size={16} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div className="row-inline">
              <button className="btn ghost sm" onClick={() => update((d) => void d.areas.push({ id: uid(), name: "New area", color: "#94a3b8", icon: "star", vision: "" }))}>+ Area</button>
              <button className="btn ghost sm" onClick={() => update((d) => void (d.areas = [...DEFAULT_AREAS.filter((x) => !d.areas.some((y) => y.id === x.id)), ...d.areas]))}>Restore default areas</button>
            </div>
          </div>
        </Section>

        <Section title="Quotes and affirmations">
          <QuoteSettingsCard />
        </Section>
      </div>

      {isTauri && driveReady() && (
        <Section title="Google Drive backup and sync">
          <DrivePanel />
        </Section>
      )}

      <Section title="Updates">
        <UpdatePanel />
      </Section>

      <Section title="Your data">
        <div className="card row-inline wrap">
          <button className="btn" onClick={exportJson}>Export backup (JSON)</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import backup…</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              f.text().then((t) => {
                try {
                  replaceState(JSON.parse(t));
                  setMsg("Backup imported.");
                } catch {
                  setMsg("That file is not a GoalStack backup.");
                }
              });
            }}
          />
          <button className="btn ghost" onClick={() => confirm("Load the example plan? This replaces everything you have entered.") && replaceState(sampleState())}>Load example plan</button>
          <button className="btn danger" onClick={() => confirm("Start empty? This deletes all goals, tasks, alarms and history. Export a backup first if unsure.") && replaceState(emptyState())}>Start empty</button>
          <span className="muted small">{isTauri ? "Saved automatically in your user folder, with a daily backup for the last 14 days." : "Browser preview: saved in this browser only."}</span>
        </div>
      </Section>
    </div>
  );
}

function QuoteSettingsCard() {
  const s = useAppState();
  const qs = s.quoteSettings;
  const [peek, setPeek] = useState(0);
  const setQ = (fn: (q: QuoteSettings) => void) => update((d) => fn(d.quoteSettings));
  const q = pickQuote(qs, s.quotes, Date.now(), peek);
  return (
    <div className="card form">
      {q ? (
        <div className="quote-preview">
          “{q.t}”
          {qs.hindi && q.hi && <div className="w-quote-hi">{q.hi}</div>}
          {q.a && q.a !== "GoalStack" && <div className="w-quote-by">{q.a}</div>}
        </div>
      ) : (
        <div className="muted small">No quotes chosen. Turn on the built-in quotes or add your own lines.</div>
      )}
      <div className="row-inline">
        <button className="btn ghost sm" onClick={() => setPeek((p) => p + 1)}>Show another</button>
        <span className="muted small">{peek ? "Preview only. The wallpaper keeps today's quote." : "Today's quote"}</span>
      </div>
      <label className="inline">
        <input type="checkbox" checked={qs.builtIn} onChange={(e) => setQ((x) => void (x.builtIn = e.target.checked))} /> Built-in quotes ({QUOTES.length})
      </label>
      {qs.builtIn && (
        <div className="quote-cats">
          {QUOTE_CATS.map((c) => (
            <label key={c.id} className="inline chip-check">
              <input
                type="checkbox"
                checked={qs.cats.includes(c.id)}
                onChange={(e) => setQ((x) => void (x.cats = e.target.checked ? [...x.cats, c.id] : x.cats.filter((k) => k !== c.id)))}
              />
              {c.name} ({QUOTES.filter((x) => x.cat === c.id).length})
            </label>
          ))}
        </div>
      )}
      <label className="inline">
        <input type="checkbox" checked={qs.hindi} onChange={(e) => setQ((x) => void (x.hindi = e.target.checked))} /> Also show the Hindi or Sanskrit line when there is one
      </label>
      <label>
        Change the quote
        <select value={qs.rotate} onChange={(e) => setQ((x) => void (x.rotate = e.target.value as QuoteSettings["rotate"]))}>
          <option value="daily">Every day</option>
          <option value="hourly">Every hour</option>
          <option value="15min">Every 15 minutes</option>
        </select>
      </label>
      <label className="inline">
        <input type="checkbox" checked={qs.own} onChange={(e) => setQ((x) => void (x.own = e.target.checked))} /> My own lines
      </label>
      {qs.own && (
        <>
          <textarea rows={5} value={s.quotes.join("\n")} onChange={(e) => update((d) => void (d.quotes = e.target.value.split("\n").filter((x, i, arr) => x.trim() || i === arr.length - 1)))} />
          <div className="muted small">One per line. They mix in with the built-in quotes.</div>
        </>
      )}
    </div>
  );
}
