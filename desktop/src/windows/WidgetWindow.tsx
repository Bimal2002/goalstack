// A desktop widget window: frameless, transparent, kept at the bottom.
import { useEffect, useState } from "react";
import { getState, update, useAppState } from "../lib/store";
import { WIDGET_INFO, WidgetBody } from "../widgets/registry";
import { removeDesktopWidget, resizeDesktopWidget } from "../widgets/desktop";
import { DesktopWidget } from "../lib/model";
import { MoreHorizontal } from "lucide-react";
import { invoke } from "../lib/platform";

export function WidgetWindow({ id }: { id: string }) {
  const s = useAppState();
  const w = s.widgets.find((x) => x.id === id);
  const [menu, setMenu] = useState(false);

  // Save the position after the widget is dragged, snapped to a 10 px grid.
  useEffect(() => {
    let off: (() => void) | undefined;
    let t: number | undefined;
    (async () => {
      const { getCurrentWindow, LogicalPosition } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      // Sit on the desktop layer: behind app windows, above the wallpaper.
      invoke("widget_to_desktop").catch(() => {});
      off = await win.onMoved(({ payload }) => {
        window.clearTimeout(t);
        t = window.setTimeout(async () => {
          const f = await win.scaleFactor();
          const x = Math.round(payload.x / f / 10) * 10;
          const y = Math.round(payload.y / f / 10) * 10;
          const cur = getState().widgets.find((q) => q.id === id);
          if (cur && (cur.x !== x || cur.y !== y)) {
            update((d) => {
              const q = d.widgets.find((z) => z.id === id);
              if (q) Object.assign(q, { x, y });
            });
            await win.setPosition(new LogicalPosition(x, y));
          }
        }, 400);
      });
    })();
    return () => off?.();
  }, [id]);

  if (!w) return null;
  const setStyle = (style: DesktopWidget["style"]) => update((d) => void (d.widgets.find((q) => q.id === id)!.style = style));

  return (
    <div className={`desk-widget style-${w.style} size-${w.size}`}>
      <div className="desk-head" data-tauri-drag-region>
        <span data-tauri-drag-region>{WIDGET_INFO[w.kind].title}</span>
        <button className="icon-btn" onClick={() => setMenu(!menu)} aria-label="Widget options"><MoreHorizontal size={16} /></button>
      </div>
      {menu && (
        <div className="desk-menu">
          <div className="seg">
            {(["s", "m", "l"] as const).map((z) => (
              <button key={z} className={w.size === z ? "on" : ""} onClick={() => resizeDesktopWidget(id, z)}>{z.toUpperCase()}</button>
            ))}
          </div>
          <div className="seg">
            {(["glass", "solid", "minimal"] as const).map((z) => (
              <button key={z} className={w.style === z ? "on" : ""} onClick={() => setStyle(z)}>{z}</button>
            ))}
          </div>
          <button className="btn danger sm" onClick={() => removeDesktopWidget(id)}>Remove from desktop</button>
        </div>
      )}
      {!menu && <WidgetBody kind={w.kind} size={w.size} />}
    </div>
  );
}
