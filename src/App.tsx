import { useEffect, useState } from "react";
import { useAppState, useNow } from "./lib/store";
import { startEngine } from "./lib/engine";
import { fmtClock } from "./lib/dates";
import { timerRemaining } from "./lib/actions";
import { Today } from "./views/Today";
import { Plan } from "./views/Plan";
import { Life } from "./views/Life";
import { Focus } from "./views/Focus";
import { Alarms } from "./views/Alarms";
import { WallpaperView } from "./views/WallpaperView";
import { Insights } from "./views/Insights";
import { Settings } from "./views/Settings";
import { RingScreen } from "./windows/Ring";

const TABS = [
  { id: "today", label: "Today", icon: "☀️" },
  { id: "week", label: "Week", icon: "🗓️" },
  { id: "month", label: "Month", icon: "📅" },
  { id: "year", label: "Year", icon: "🎯" },
  { id: "life", label: "Life", icon: "🌱" },
  { id: "focus", label: "Focus", icon: "⏱️" },
  { id: "alarms", label: "Alarms", icon: "⏰" },
  { id: "wallpaper", label: "Wallpaper", icon: "🖼️" },
  { id: "insights", label: "Insights", icon: "📈" },
  { id: "settings", label: "Settings", icon: "⚙️" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function App() {
  const s = useAppState();
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem("fu-tab") as Tab) || "today");
  const [ringing, setRinging] = useState<string | null>(null);

  useEffect(() => {
    startEngine();
    const r = (e: Event) => setRinging((e as CustomEvent<string>).detail);
    window.addEventListener("fu:ring", r);
    return () => window.removeEventListener("fu:ring", r);
  }, []);
  useEffect(() => localStorage.setItem("fu-tab", tab), [tab]);
  useEffect(() => {
    document.documentElement.dataset.theme = s.settings.theme;
  }, [s.settings.theme]);

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">
          <span className="logo">◎</span> FocusUp <span className="brand-sub">Desk</span>
        </div>
        {TABS.map((t) => (
          <button key={t.id} className={`nav ${tab === t.id ? "on" : ""}`} onClick={() => setTab(t.id)}>
            <span className="nav-icon">{t.icon}</span>
            {t.label}
          </button>
        ))}
        <div className="grow" />
        <TimerPill onClick={() => setTab("focus")} />
      </nav>
      <main className="content">
        {tab === "today" && <Today />}
        {tab === "week" && <Plan key="week" level="week" />}
        {tab === "month" && <Plan key="month" level="month" />}
        {tab === "year" && <Plan key="year" level="year" />}
        {tab === "life" && <Life />}
        {tab === "focus" && <Focus />}
        {tab === "alarms" && <Alarms />}
        {tab === "wallpaper" && <WallpaperView />}
        {tab === "insights" && <Insights />}
        {tab === "settings" && <Settings />}
      </main>
      {ringing && (
        <div className="overlay-ring">
          <RingScreen alarmId={ringing} onDone={() => setRinging(null)} />
        </div>
      )}
    </div>
  );
}

function TimerPill({ onClick }: { onClick: () => void }) {
  const s = useAppState();
  useNow(1000);
  const t = s.timer;
  if (!t.running) return null;
  return (
    <button className={`timer-pill ${t.phase}`} onClick={onClick}>
      {t.phase === "focus" ? "● Focus" : "☕ Break"} {fmtClock(timerRemaining(t))}
      {t.paused ? " ⏸" : ""}
    </button>
  );
}
