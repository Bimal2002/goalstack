// First-run welcome: three quick steps (name, look, how to start). Shown once.
import { useState } from "react";
import { ArrowRight, LayoutTemplate, Sparkles } from "lucide-react";
import { getState, replaceState, update, useAppState } from "../lib/store";
import { ACCENTS, BACKDROPS, emptyState, sampleState } from "../lib/model";
import { Logo } from "./Icon";

export function Welcome() {
  const s = useAppState();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(s.settings.name);
  const st = s.settings;

  const finish = (example: boolean) => {
    const keep = getState().settings;
    const base = example ? sampleState() : emptyState();
    replaceState({ ...base, settings: { ...base.settings, ...keep, name: name.trim(), onboarded: true } });
  };

  return (
    <div className="welcome">
      <div className="welcome-card">
        <div className="welcome-dots">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={i === step ? "on" : i < step ? "done" : ""} />
          ))}
        </div>

        {step === 0 && (
          <div className="welcome-step">
            <Logo size={64} />
            <h1 className="welcome-title">Plan your life.<br />Live your day.</h1>
            <p className="muted">FocusUp Desk turns big life goals into today's three wins, keeps you in focus while you work, and puts your progress right on your desktop.</p>
            <button className="btn primary lg" onClick={() => setStep(1)}>
              Get started <ArrowRight size={16} />
            </button>
            <div className="muted small">Private by design. Everything stays on this PC.</div>
          </div>
        )}

        {step === 1 && (
          <div className="welcome-step">
            <h1 className="welcome-title">What should we call you?</h1>
            <input
              autoFocus
              className="welcome-input"
              value={name}
              placeholder="Your first name"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && setStep(2)}
            />
            <button className="btn primary lg" onClick={() => setStep(2)}>
              Continue <ArrowRight size={16} />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="welcome-step">
            <h1 className="welcome-title">Pick your vibe</h1>
            <p className="muted">You can change it any time in Settings.</p>
            <div className="backdrop-grid">
              {BACKDROPS.map((b) => (
                <button key={b.id} className={`backdrop-tile ${st.backdrop === b.id ? "on" : ""}`} onClick={() => update((d) => void ((d.settings.backdrop = b.id), (d.settings.theme = b.light ? "light" : "dark")))}>
                  <span className="backdrop-sw" style={{ background: `radial-gradient(120% 90% at 85% 0%, ${b.swatch[2]}55, transparent 60%), linear-gradient(160deg, ${b.swatch[1]}, ${b.swatch[0]})` }}>
                    <i />
                    <b style={{ background: ACCENTS.find((a) => a.id === st.accent)?.color }} />
                  </span>
                  {b.name}
                </button>
              ))}
            </div>
            <div className="accent-row">
              {ACCENTS.map((a) => (
                <button key={a.id} aria-label={a.name} title={a.name} className={`accent-dot ${st.accent === a.id ? "on" : ""}`} style={{ background: `linear-gradient(135deg, ${a.color2}, ${a.color})` }} onClick={() => update((d) => void (d.settings.accent = a.id))} />
              ))}
            </div>
            <button className="btn primary lg" onClick={() => setStep(3)}>
              Continue <ArrowRight size={16} />
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="welcome-step">
            <h1 className="welcome-title">How do you want to start{name.trim() ? `, ${name.trim()}` : ""}?</h1>
            <div className="start-choices">
              <button className="start-choice" onClick={() => finish(true)}>
                <LayoutTemplate size={26} />
                <b>Show me an example plan</b>
                <span className="muted small">A filled-in life, year, month, week and day plan you can edit or clear.</span>
              </button>
              <button className="start-choice" onClick={() => finish(false)}>
                <Sparkles size={26} />
                <b>Start with a blank slate</b>
                <span className="muted small">Begin with today's top 3 and add bigger goals when you're ready.</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
