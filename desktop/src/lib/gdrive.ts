// Google Drive backup, using the person's own Drive.
//
// The app keeps its backups in Drive's hidden app folder ("appDataFolder"):
// only GoalStack can see those files, and the app cannot see anything
// else in the person's Drive (scope drive.appdata). There is no GoalStack server.
//
// Files in that folder:
//   focusup-desk-latest.json       always the newest copy
//   focusup-desk-YYYY-MM-DD.json   one copy per day, the last 14 kept

import { AppState, migrate } from "./model";
import { getState, replaceState, update } from "./store";
import { mergeFromPhone, replyFor, type SyncRequest } from "./phone";
import { invoke, isTauri } from "./platform";

const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const LATEST = "focusup-desk-latest.json";
const KEEP_DAILY = 14;
const AUTO_EVERY_MS = 10 * 60 * 1000;

// A build can carry its own Google client (set in .env, see README).
const BUILT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? "";
const BUILT_SECRET = (import.meta.env.VITE_GOOGLE_CLIENT_SECRET as string | undefined) ?? "";

export interface DriveInfo {
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  email?: string;
  auto?: boolean;
  lastBackup?: number;
  lastError?: string;
  /** Sync with the phone through Drive (default on once Drive is connected). */
  phoneSync?: boolean;
  /** modifiedTime of the last phone sync file merged here. */
  phoneMod?: string;
  lastPhoneSync?: number;
}
export interface DriveFile { id: string; name: string; modifiedTime: string; size?: string }

let info: DriveInfo = {};
let loaded = false;
let access: { token: string; until: number } | null = null;
let busy = false;
let lastHash = "";
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

export function onDriveChange(f: () => void) {
  subs.add(f);
  return () => void subs.delete(f);
}
export function driveInfo(): DriveInfo {
  return info;
}
export function hasBuiltClient() {
  return !!BUILT_ID;
}
function clientId() {
  return BUILT_ID || info.clientId || "";
}
function clientSecret() {
  return BUILT_SECRET || info.clientSecret || "";
}
export function driveReady() {
  return !!clientId();
}
export function driveConnected() {
  return !!info.refreshToken;
}

export async function loadDrive() {
  if (loaded || !isTauri) return;
  loaded = true;
  try {
    const raw = await invoke<string | null>("google_load");
    if (raw) info = JSON.parse(raw);
  } catch {
    info = {};
  }
  notify();
}

async function save(patch: Partial<DriveInfo>) {
  info = { ...info, ...patch };
  await invoke("google_save", { json: JSON.stringify(info) });
  notify();
}

export async function setClient(id: string, secret: string) {
  await save({ clientId: id.trim(), clientSecret: secret.trim() });
}

// ---------- Sign-in (OAuth 2.0 for desktop apps, with PKCE) ----------

function b64url(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function randomString(n = 48) {
  return b64url(crypto.getRandomValues(new Uint8Array(n)));
}

export async function connectDrive(): Promise<void> {
  if (!clientId()) throw new Error("Add your Google client ID first.");
  const verifier = randomString();
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const state = randomString(16);
  const port = await invoke<number>("oauth_start");
  const redirect = `http://127.0.0.1:${port}`;
  const url =
    `${AUTH_URL}?` +
    new URLSearchParams({
      client_id: clientId(),
      redirect_uri: redirect,
      response_type: "code",
      scope: SCOPE,
      code_challenge: challenge,
      code_challenge_method: "S256",
      state,
      access_type: "offline",
      prompt: "consent",
    }).toString();
  await invoke("open_google_signin", { url });
  const query = new URLSearchParams(await invoke<string>("oauth_wait"));
  if (query.get("error")) throw new Error(query.get("error") === "access_denied" ? "Sign-in was cancelled." : `Google said: ${query.get("error")}`);
  if (query.get("state") !== state) throw new Error("Sign-in answer did not match. Please try again.");
  const code = query.get("code");
  if (!code) throw new Error("Google did not send a sign-in code.");

  const body = new URLSearchParams({ client_id: clientId(), code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: redirect });
  if (clientSecret()) body.set("client_secret", clientSecret());
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const j = await r.json();
  if (!r.ok || !j.refresh_token) throw new Error(j.error_description || j.error || "Google did not give a sign-in token.");
  access = { token: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 };
  await save({ refreshToken: j.refresh_token, auto: true, lastError: undefined });
  try {
    const me = await api<{ user?: { emailAddress?: string } }>(`${API}/about?fields=user(emailAddress)`);
    if (me.user?.emailAddress) await save({ email: me.user.emailAddress });
  } catch {
    /* the email is only for display */
  }
  await backupNow();
}

export async function disconnectDrive() {
  const t = info.refreshToken;
  access = null;
  await save({ refreshToken: undefined, email: undefined, lastBackup: undefined, lastError: undefined });
  if (t) fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t)}`, { method: "POST" }).catch(() => {});
}

async function token(): Promise<string> {
  if (access && Date.now() < access.until) return access.token;
  if (!info.refreshToken) throw new Error("Google Drive is not connected.");
  const body = new URLSearchParams({ client_id: clientId(), refresh_token: info.refreshToken, grant_type: "refresh_token" });
  if (clientSecret()) body.set("client_secret", clientSecret());
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const j = await r.json();
  if (!r.ok) {
    if (j.error === "invalid_grant") {
      await save({ refreshToken: undefined, lastError: "Google sign-in expired. Connect again." });
    }
    throw new Error(j.error_description || j.error || "Could not refresh the Google sign-in.");
  }
  access = { token: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 };
  return access.token;
}

async function api<T>(url: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${await token()}` } });
  if (!r.ok) {
    let m = `Drive error ${r.status}`;
    try {
      m = (await r.json()).error?.message || m;
    } catch {
      /* not JSON */
    }
    throw new Error(m);
  }
  return (r.status === 204 ? undefined : r.headers.get("content-type")?.includes("json") ? r.json() : r.text()) as Promise<T>;
}

// ---------- Files ----------

export async function listBackups(): Promise<DriveFile[]> {
  const q = new URLSearchParams({ spaces: "appDataFolder", fields: "files(id,name,modifiedTime,size)", orderBy: "modifiedTime desc", pageSize: "100" });
  const r = await api<{ files: DriveFile[] }>(`${API}/files?${q}`);
  return r.files ?? [];
}

async function createFile(name: string, json: string) {
  const boundary = "fu" + randomString(12);
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name, parents: ["appDataFolder"], mimeType: "application/json" }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`;
  await api(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body });
}

async function updateFile(id: string, json: string) {
  await api(`${UPLOAD}/files/${id}?uploadType=media&fields=id`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: json });
}

/** What goes to Drive: everything except the phone pairing key. */
function backupJson(s: AppState) {
  const copy: AppState = JSON.parse(JSON.stringify(s));
  if (copy.phone) copy.phone = { ...copy.phone, key: "" };
  return JSON.stringify({ app: "focusup-desk", savedAt: Date.now(), state: copy });
}

export async function backupNow(): Promise<void> {
  if (busy || !driveConnected()) return;
  busy = true;
  try {
    const s = getState();
    const json = backupJson(s);
    const files = await listBackups();
    const latest = files.find((f) => f.name === LATEST);
    if (latest) await updateFile(latest.id, json);
    else await createFile(LATEST, json);

    const d = new Date();
    const day = `focusup-desk-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.json`;
    const today = files.find((f) => f.name === day);
    if (today) await updateFile(today.id, json);
    else await createFile(day, json);

    const daily = files.filter((f) => /^focusup-desk-\d{4}-\d{2}-\d{2}\.json$/.test(f.name) && f.name !== day).sort((a, b) => b.name.localeCompare(a.name));
    for (const old of daily.slice(KEEP_DAILY - 1)) await api(`${API}/files/${old.id}`, { method: "DELETE" }).catch(() => {});

    lastHash = JSON.stringify(s);
    await save({ lastBackup: Date.now(), lastError: undefined });
  } catch (e) {
    await save({ lastError: (e as Error).message });
    throw e;
  } finally {
    busy = false;
  }
}

/** Replace everything on this PC with a backup from Drive (phone pairing and desktop widgets stay). */
export async function restoreBackup(id: string): Promise<void> {
  const raw = await api<string | { state?: unknown }>(`${API}/files/${id}?alt=media`);
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  const incoming = migrate((parsed as { state?: unknown }).state ?? parsed);
  const cur = getState();
  incoming.phone = cur.phone;
  incoming.widgets = cur.widgets;
  replaceState(incoming);
  lastHash = JSON.stringify(getState());
}

export async function setAutoBackup(on: boolean) {
  await save({ auto: on });
}

// ---------- Phone sync through Drive ----------
// The phone writes goalstack-sync-phone.json (the same body it sends over Wi-Fi), and this app
// answers with goalstack-sync-pc.json (the same reply). Both live in the hidden app folder.
const PHONE_FILE = "goalstack-sync-phone.json";
const PC_FILE = "goalstack-sync-pc.json";
let phoneBusy = false;
let lastReplyJson = "";

async function readText(id: string): Promise<string> {
  return api<string>(`${API}/files/${id}?alt=media`);
}

export async function setPhoneSync(on: boolean) {
  await save({ phoneSync: on });
  if (on) void phoneSyncNow();
}

export async function phoneSyncNow(): Promise<void> {
  if (phoneBusy || !driveConnected() || info.phoneSync === false) return;
  phoneBusy = true;
  try {
    const q = new URLSearchParams({ spaces: "appDataFolder", q: `name='${PHONE_FILE}' or name='${PC_FILE}'`, fields: "files(id,name,modifiedTime)", pageSize: "10" });
    const files = (await api<{ files: DriveFile[] }>(`${API}/files?${q}`)).files ?? [];
    const phoneF = files.find((f) => f.name === PHONE_FILE);
    const pcF = files.find((f) => f.name === PC_FILE);
    let merged = false;
    if (phoneF && phoneF.modifiedTime !== info.phoneMod) {
      try {
        const req = JSON.parse(await readText(phoneF.id)) as SyncRequest;
        if (req && req.v === 1) {
          // A focus session from an old file must not start here.
          delete (req as { focusUntil?: number }).focusUntil;
          update((s) => mergeFromPhone(s, req));
          merged = true;
        }
      } catch {
        /* a half-written or foreign file: skip it */
      }
      await save({ phoneMod: phoneF.modifiedTime, ...(merged ? { lastPhoneSync: Date.now() } : {}) });
    }
    const json = JSON.stringify(replyFor(getState()));
    // Only write when something the phone sees changed (ignore the clock in "now").
    const cmp = json.replace(/"now":\d+,/, "");
    if (!pcF || cmp !== lastReplyJson || merged) {
      if (pcF) await updateFile(pcF.id, json);
      else await createFile(PC_FILE, json);
      lastReplyJson = cmp;
    }
  } finally {
    phoneBusy = false;
  }
}

/** Back up automatically every 10 minutes when something changed. Main window only. */
export async function startDriveSync() {
  if (!isTauri) return;
  await loadDrive();
  const tick = () => {
    if (!info.auto || !driveConnected() || !navigator.onLine) return;
    if (JSON.stringify(getState()) === lastHash) return;
    backupNow().catch(() => {});
  };
  window.setTimeout(tick, 60 * 1000);
  window.setInterval(tick, AUTO_EVERY_MS);
  // Phone sync through Drive: every 3 minutes while connected and online.
  const phoneTick = () => {
    if (!driveConnected() || info.phoneSync === false || !navigator.onLine) return;
    phoneSyncNow().catch(() => {});
  };
  window.setTimeout(phoneTick, 20 * 1000);
  window.setInterval(phoneTick, 3 * 60 * 1000);
}
