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
import { Welcome } from "./components/Welcome";
import { AlarmClock, CalendarDays, CalendarRange, ChartNoAxesCombined, Coffee, Image as ImageIcon, Pause, Settings as SettingsIcon, Sprout, Sun, Target, Timer } from "lucide-react";
import { Logo } from "./components/Icon";

const TABS = [
  { id: "today", label: "Today", icon: Sun },
  { id: "week", label: "Week", icon: CalendarDays },
  { id: "month", label: "Month", icon: CalendarRange },
  { id: "year", label: "Year", icon: Target },
  { id: "life", label: "Life", icon: Sprout },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "alarms", label: "Alarms", icon: AlarmClock },
  { id: "wallpaper", label: "Wallpaper", icon: ImageIcon },
  { id: "insights", label: "Insights", icon: ChartNoAxesCombined },
  { id: "settings", label: "Settings", icon: SettingsIcon },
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

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">
          <span className="logo" title="FocusUp Desk"><Logo size={32} /></span>
        </div>
        {TABS.map((t) => (
          <button key={t.id} className={`nav ${tab === t.id ? "on" : ""}`} onClick={() => setTab(t.id)} title={t.label} aria-label={t.label}>
            <span className="nav-icon"><t.icon size={20} strokeWidth={1.8} /></span>
            <span className="nav-label">{t.label}</span>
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
      {!s.settings.onboarded && <Welcome />}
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
      {t.paused ? <Pause size={14} /> : t.phase === "focus" ? <Timer size={14} /> : <Coffee size={14} />}
      <span>{fmtClock(timerRemaining(t))}</span>
    </button>
  );
}
