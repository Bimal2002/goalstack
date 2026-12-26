// Desktop widgets: each one is a small frameless, transparent window kept
// at the bottom of the window stack, so it sits on the desktop like the old
// Windows gadgets and stays clickable.

import { DesktopWidget, WidgetKind, uid } from "../lib/model";
import { getState, update } from "../lib/store";
import { closeWindow, isTauri, openWindow } from "../lib/platform";

export const WIDGET_SIZE: Record<DesktopWidget["size"], [number, number]> = {
  s: [230, 170],
  m: [300, 230],
  l: [380, 320],
};

export async function openWidget(w: DesktopWidget) {
  const [width, height] = WIDGET_SIZE[w.size];
  return openWindow(`widget-${w.id}`, {
    url: `index.html#/widget?id=${w.id}`,
    width,
    height,
    x: w.x,
    y: w.y,
    transparent: true,
    alwaysOnBottom: true,
    skipTaskbar: true,
    focus: false,
  });
}

export async function addDesktopWidget(kind: WidgetKind): Promise<boolean> {
  if (!isTauri) return false;
  const n = getState().widgets.length;
  const w: DesktopWidget = { id: uid(), kind, x: 40 + (n % 4) * 320, y: 40 + Math.floor(n / 4) * 250, size: "m", style: "glass" };
  update((s) => void s.widgets.push(w));
  await openWidget(w);
  return true;
}

export async function removeDesktopWidget(id: string) {
  update((s) => void (s.widgets = s.widgets.filter((w) => w.id !== id)));
  await closeWindow(`widget-${id}`);
}

export async function resizeDesktopWidget(id: string, size: DesktopWidget["size"]) {
  update((s) => {
    const w = s.widgets.find((x) => x.id === id);
    if (w) w.size = size;
  });
  if (!isTauri) return;
  const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
  const [width, height] = WIDGET_SIZE[size];
  await getCurrentWindow().setSize(new LogicalSize(width, height));
}
