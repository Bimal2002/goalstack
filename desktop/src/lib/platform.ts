// Thin wrappers over Tauri so the same screens also run in a normal browser
// (npm run dev) for quick design work. In the browser, desktop-only parts
// (widgets on the desktop, wallpaper behind icons, focus guard) are previewed instead.

import type { WebviewWindow as WebviewWindowT } from "@tauri-apps/api/webviewWindow";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

/** The label of this window: main, widget-xxx, ring, guard, quickadd, wallpaper-N. */
export function windowLabel(): string {
  if (!isTauri) return "main";
  // @ts-expect-error internal metadata injected by Tauri
  return window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? "main";
}

export async function emit(event: string, payload: unknown) {
  if (!isTauri) return;
  const { emit } = await import("@tauri-apps/api/event");
  await emit(event, payload);
}

export async function listen<T>(event: string, cb: (payload: T) => void): Promise<() => void> {
  if (!isTauri) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<T>(event, (e) => cb(e.payload));
}

export interface WinOpts {
  url: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  center?: boolean;
  decorations?: boolean;
  transparent?: boolean;
  alwaysOnTop?: boolean;
  alwaysOnBottom?: boolean;
  skipTaskbar?: boolean;
  resizable?: boolean;
  fullscreen?: boolean;
  focus?: boolean;
  shadow?: boolean;
  title?: string;
}

/** Open (or bring forward) a window by label. Returns false in the browser. */
export async function openWindow(label: string, o: WinOpts): Promise<boolean> {
  if (!isTauri) return false;
  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const existing = await WebviewWindow.getByLabel(label);
  if (existing) {
    await existing.show();
    if (o.focus !== false) await existing.setFocus();
    return true;
  }
  const w: WebviewWindowT = new WebviewWindow(label, {
    url: o.url,
    title: o.title ?? "GoalStack",
    width: o.width,
    height: o.height,
    x: o.x,
    y: o.y,
    center: o.center,
    decorations: o.decorations ?? false,
    transparent: o.transparent ?? false,
    alwaysOnTop: o.alwaysOnTop ?? false,
    alwaysOnBottom: o.alwaysOnBottom ?? false,
    skipTaskbar: o.skipTaskbar ?? true,
    resizable: o.resizable ?? false,
    fullscreen: o.fullscreen ?? false,
    focus: o.focus ?? true,
    shadow: o.shadow ?? false,
  });
  return new Promise((res) => {
    w.once("tauri://created", () => res(true));
    w.once("tauri://error", (e) => {
      console.error("window error", e);
      res(false);
    });
  });
}

export async function closeWindow(label: string) {
  if (!isTauri) return;
  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const w = await WebviewWindow.getByLabel(label);
  await w?.close();
}

export async function closeSelf() {
  if (!isTauri) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().close();
}

export async function showMain() {
  if (!isTauri) return;
  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const w = await WebviewWindow.getByLabel("main");
  await w?.show();
  await w?.unminimize();
  await w?.setFocus();
}

export async function notify(title: string, body: string) {
  try {
    if (isTauri) {
      const n = await import("@tauri-apps/plugin-notification");
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === "granted";
      if (ok) n.sendNotification({ title, body });
      return;
    }
    if (!("Notification" in window)) return;
    if (Notification.permission === "default") await Notification.requestPermission();
    if (Notification.permission === "granted") new Notification(title, { body });
  } catch (e) {
    console.warn("notify failed", e);
  }
}

/** Ask for a local file (video or photo). Returns a URL the webview can load. */
export async function pickMedia(kind: "video" | "image"): Promise<string | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { convertFileSrc } = await import("@tauri-apps/api/core");
    const path = await open({
      multiple: false,
      filters: [
        kind === "video"
          ? { name: "Video", extensions: ["mp4", "webm", "gif"] }
          : { name: "Image", extensions: ["jpg", "jpeg", "png", "webp", "gif"] },
      ],
    });
    if (!path || Array.isArray(path)) return null;
    return convertFileSrc(path);
  }
  // Browser preview: object URLs work until the tab closes.
  return new Promise((res) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = kind === "video" ? "video/mp4,video/webm,image/gif" : "image/*";
    inp.onchange = () => res(inp.files?.[0] ? URL.createObjectURL(inp.files[0]) : null);
    inp.click();
  });
}

/** Ask for a picture and return its path on disk (Windows app only). */
export async function pickImagePath(): Promise<string | null> {
  if (!isTauri) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ multiple: false, filters: [{ name: "Picture", extensions: ["jpg", "jpeg", "png", "bmp", "webp"] }] });
  return !path || Array.isArray(path) ? null : path;
}

/** Make a picture the real Windows desktop wallpaper (it stays after the app closes). */
export async function setWindowsWallpaper(path: string): Promise<void> {
  await invoke("set_windows_wallpaper", { path });
}

/** Make a still picture made in the app (a data: URL) the Windows wallpaper. */
export async function setWindowsWallpaperImage(dataUrl: string): Promise<void> {
  const m = /^data:image\/(png|jpeg);base64,(.*)$/.exec(dataUrl);
  if (!m) throw new Error("Could not make the picture.");
  await invoke("set_windows_wallpaper_image", { data: m[2], ext: m[1] === "png" ? "png" : "jpg" });
}

let storeCache: boolean | null = null;
/** True in the Microsoft Store (MSIX) build: the Store does updates, Windows Settings does start-up. */
export async function isStoreInstall(): Promise<boolean> {
  if (!isTauri) return false;
  if (storeCache === null) storeCache = await invoke<boolean>("is_store_install").catch(() => false);
  return storeCache;
}

export async function setAutostart(on: boolean) {
  if (!isTauri) return;
  const a = await import("@tauri-apps/plugin-autostart");
  if (on && !(await a.isEnabled())) await a.enable();
  if (!on && (await a.isEnabled())) await a.disable();
}

export async function registerHotkey(accel: string, cb: () => void): Promise<boolean> {
  if (!isTauri) return false;
  try {
    const gs = await import("@tauri-apps/plugin-global-shortcut");
    if (await gs.isRegistered(accel)) await gs.unregister(accel);
    await gs.register(accel, (e) => {
      if (e.state === "Pressed") cb();
    });
    return true;
  } catch (e) {
    console.warn("hotkey failed", accel, e);
    return false;
  }
}

export async function unregisterAllHotkeys() {
  if (!isTauri) return;
  const gs = await import("@tauri-apps/plugin-global-shortcut");
  await gs.unregisterAll();
}

export interface DesktopState {
  fullscreen: boolean;
  onBattery: boolean;
}

export async function desktopState(): Promise<DesktopState> {
  if (!isTauri) return { fullscreen: false, onBattery: false };
  try {
    return await invoke<DesktopState>("desktop_state");
  } catch {
    return { fullscreen: false, onBattery: false };
  }
}

export async function foregroundSite(sites: string[]): Promise<[string, string] | null> {
  if (!isTauri || !sites.length) return null;
  try {
    return await invoke<[string, string] | null>("foreground_site", { sites });
  } catch {
    return null;
  }
}

export async function foregroundApp(): Promise<string> {
  if (!isTauri) return "";
  try {
    return await invoke<string>("foreground_app");
  } catch {
    return "";
  }
}
