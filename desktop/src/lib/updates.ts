// Auto-update: checks the latest GitHub release (latest.json, signed with the GoalStack update key).
// The app only installs files whose signature matches the public key built into it.
import { isStoreInstall, isTauri } from "./platform";

export interface UpdateInfo { version: string; notes?: string }
type Pending = { version: string; body?: string; downloadAndInstall: (cb?: (e: { event: string; data?: { contentLength?: number; chunkLength?: number } }) => void) => Promise<void> };

let pending: Pending | null = null;
const subs = new Set<() => void>();
export const onUpdate = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const availableUpdate = (): UpdateInfo | null => (pending ? { version: pending.version, notes: pending.body } : null);

export async function appVersion(): Promise<string> {
  if (!isTauri) return "preview";
  const { getVersion } = await import("@tauri-apps/api/app");
  return getVersion();
}

/** Look for a newer version. Returns it, or null when up to date. */
export async function checkForUpdate(): Promise<UpdateInfo | null> {
  if (!isTauri || (await isStoreInstall())) return null;
  const { check } = await import("@tauri-apps/plugin-updater");
  const u = (await check()) as unknown as Pending | null;
  pending = u;
  subs.forEach((f) => f());
  return availableUpdate();
}

/** Download, check the signature, install and restart. onProgress gets 0..1. */
export async function installUpdate(onProgress?: (p: number) => void): Promise<void> {
  if (!pending) return;
  let total = 0, got = 0;
  await pending.downloadAndInstall((e) => {
    if (e.event === "Started") total = e.data?.contentLength ?? 0;
    else if (e.event === "Progress") {
      got += e.data?.chunkLength ?? 0;
      if (total) onProgress?.(got / total);
    }
  });
  const { relaunch } = await import("@tauri-apps/plugin-process");
  await relaunch();
}

/** Main window: check a minute after start, then every 6 hours. Quietly ignores network errors. */
export async function startUpdateChecks(notify: (title: string, body: string) => void) {
  if (!isTauri || (await isStoreInstall())) return;
  let told = "";
  const run = () =>
    checkForUpdate()
      .then((u) => {
        if (u && told !== u.version) {
          told = u.version;
          notify("GoalStack update ready", `Version ${u.version} is available. Open Settings to install it.`);
        }
      })
      .catch(() => {});
  window.setTimeout(run, 60_000);
  window.setInterval(run, 6 * 3600_000);
}
