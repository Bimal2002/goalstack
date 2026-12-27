import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./styles.css";
import { getState, loadState } from "./lib/store";
import { startLanguage } from "./lib/i18n";
import { startTheme } from "./lib/theme";
import { App } from "./App";
import { WidgetWindow } from "./windows/WidgetWindow";
import { RingScreen } from "./windows/Ring";
import { GuardScreen } from "./windows/Guard";
import { QuickAddScreen } from "./windows/QuickAdd";
import { Wallpaper } from "./wallpaper/Wallpaper";

// One page, many windows: the hash says which screen this window shows.
//   #/            main window
//   #/widget?id=  a desktop widget
//   #/wallpaper   the animated wallpaper behind the desktop icons
//   #/ring?id=    a ringing alarm
//   #/guard?app=  the focus guard pause screen
//   #/quickadd    the quick-add box
function route() {
  const [path, query = ""] = location.hash.replace(/^#/, "").split("?");
  return { path: path || "/", q: new URLSearchParams(query) };
}

async function boot() {
  await loadState();
  startTheme();
  startLanguage(getState().settings.language);
  const { path, q } = route();
  document.body.dataset.window = path.slice(1) || "main";
  const root = createRoot(document.getElementById("root")!);
  switch (path) {
    case "/widget":
      root.render(<WidgetWindow id={q.get("id") ?? ""} />);
      break;
    case "/wallpaper":
      root.render(<Wallpaper />);
      break;
    case "/ring":
      root.render(<RingScreen alarmId={q.get("id") ?? ""} />);
      break;
    case "/guard":
      root.render(<GuardScreen app={q.get("app") ?? ""} site={q.get("site") ?? undefined} />);
      break;
    case "/quickadd":
      root.render(<QuickAddScreen />);
      break;
    default:
      root.render(<App />);
  }
}

boot();
