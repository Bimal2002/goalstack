// Applies the chosen backdrop (background colour setup) and accent colour
// to every window, and keeps them in step when they change.
import { ACCENTS, BACKDROPS } from "./model";
import { getState, subscribe } from "./store";

let last = "";

export function applyTheme() {
  const st = getState().settings;
  const key = `${st.backdrop}|${st.accent}`;
  if (key === last) return;
  last = key;
  const b = BACKDROPS.find((x) => x.id === st.backdrop) ?? BACKDROPS[0];
  const a = ACCENTS.find((x) => x.id === st.accent) ?? ACCENTS[0];
  const root = document.documentElement;
  root.dataset.backdrop = b.id;
  root.dataset.theme = b.light ? "light" : "dark";
  root.style.setProperty("--accent", a.color);
  root.style.setProperty("--accent2", a.color2);
}

export function startTheme() {
  applyTheme();
  subscribe(applyTheme);
}
