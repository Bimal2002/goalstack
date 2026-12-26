// Settings > Google Drive: back up to the person's own Drive, and restore.
import { useEffect, useState } from "react";
import { Cloud, CloudOff, RotateCcw } from "lucide-react";
import { useNow } from "../lib/store";
import { isTauri } from "../lib/platform";
import {
  DriveFile, backupNow, connectDrive, disconnectDrive, driveConnected, driveInfo, driveReady, hasBuiltClient,
  listBackups, loadDrive, onDriveChange, restoreBackup, setAutoBackup, setClient, setPhoneSync, phoneSyncNow,
} from "../lib/gdrive";

function ago(t?: number) {
  if (!t) return "never";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function DrivePanel() {
  const [, force] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [files, setFiles] = useState<DriveFile[] | null>(null);
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");
  useNow(30000);
  useEffect(() => {
    loadDrive();
    return onDriveChange(() => force((n) => n + 1));
  }, []);

  if (!isTauri) return <div className="card muted small">Google Drive backup works in the installed app.</div>;
  const info = driveInfo();
  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label);
    setErr("");
    try {
      await f();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!driveReady()) {
    return (
      <div className="card form drive-panel">
        <div className="drive-head"><CloudOff size={20} /><b>Not set up yet</b></div>
        <p className="muted small">
          GoalStack backs up to a hidden app folder in your own Google Drive. It cannot see your other files, and there is no
          GoalStack server. To switch it on, create a free Google sign-in client for the app once (the README has the steps), then paste it here.
        </p>
        <label>Client ID<input value={id} onChange={(e) => setId(e.target.value)} placeholder="1234-abc.apps.googleusercontent.com" /></label>
        <label>Client secret<input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="GOCSPX-…" /></label>
        <button className="btn" disabled={!id.trim().endsWith(".apps.googleusercontent.com")} onClick={() => run("save", () => setClient(id, secret))}>Save</button>
        {err && <div className="warn-text small">{err}</div>}
      </div>
    );
  }

  if (!driveConnected()) {
    return (
      <div className="card form drive-panel">
        <div className="drive-head"><Cloud size={20} /><b>Back up to Google Drive</b></div>
        <p className="muted small">Your plan is copied to a hidden GoalStack folder in your Drive every 10 minutes when something changes. Only this app can see it.</p>
        {info.lastError && <div className="warn-text small">{info.lastError}</div>}
        <div className="row-inline">
          <button className="btn accent" disabled={!!busy} onClick={() => run("connect", connectDrive)}>{busy === "connect" ? "Finish signing in in your browser…" : "Connect Google Drive"}</button>
          {!hasBuiltClient() && <button className="btn ghost sm" onClick={() => run("reset", () => setClient("", ""))}>Change client</button>}
        </div>
        {err && <div className="warn-text small">{err}</div>}
      </div>
    );
  }

  return (
    <div className="card form drive-panel">
      <div className="drive-head">
        <Cloud size={20} />
        <div>
          <b>Google Drive is connected</b>
          <div className="muted small">{info.email ?? "Your Google account"} · last backup {ago(info.lastBackup)}</div>
        </div>
      </div>
      {info.lastError && <div className="warn-text small">Last backup failed: {info.lastError}</div>}
      <label className="row-inline">
        <input type="checkbox" checked={info.auto !== false} onChange={(e) => setAutoBackup(e.target.checked)} />
        Back up automatically (every 10 minutes when something changed)
      </label>
      <label className="row-inline">
        <input type="checkbox" checked={info.phoneSync !== false} onChange={(e) => setPhoneSync(e.target.checked)} />
        Sync with my phone through Drive too, when it is not on the same Wi-Fi (every 3 minutes)
      </label>
      {info.phoneSync !== false && (
        <div className="muted small">
          {info.lastPhoneSync ? `Last change from the phone through Drive: ${ago(info.lastPhoneSync)}.` : "On the phone, open Settings, then Sync through Google Drive, and sign in with the same Google account."}
        </div>
      )}
      <div className="row-inline wrap">
        <button className="btn" disabled={!!busy} onClick={() => run("backup", backupNow)}>{busy === "backup" ? "Backing up…" : "Back up now"}</button>
        {info.phoneSync !== false && <button className="btn" disabled={!!busy} onClick={() => run("phone", phoneSyncNow)}>{busy === "phone" ? "Syncing…" : "Sync phone now"}</button>}
        <button className="btn" disabled={!!busy} onClick={() => run("list", async () => setFiles(await listBackups()))}>{busy === "list" ? "Loading…" : "Restore from Drive…"}</button>
        <button className="btn ghost" disabled={!!busy} onClick={() => confirm("Disconnect Google Drive? Your backups stay in your Drive.") && run("off", disconnectDrive)}>Disconnect</button>
      </div>
      {files && (
        <div className="drive-files">
          {files.length === 0 && <div className="muted small">No backups in Drive yet.</div>}
          {files.map((f) => (
            <div key={f.id} className="drive-file">
              <div>
                <div>{f.name === "focusup-desk-latest.json" ? "Latest backup" : f.name.replace("focusup-desk-", "Daily copy ").replace(".json", "")}</div>
                <div className="muted small">Saved {new Date(f.modifiedTime).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{f.size ? ` · ${Math.max(1, Math.round(Number(f.size) / 1024))} KB` : ""}</div>
              </div>
              <button
                className="btn ghost sm"
                disabled={!!busy}
                onClick={() => confirm("Replace everything on this PC with this backup? Your phone pairing and desktop widgets stay.") && run("restore", async () => { await restoreBackup(f.id); setFiles(null); })}
              >
                <RotateCcw size={13} /> Restore
              </button>
            </div>
          ))}
        </div>
      )}
      {err && <div className="warn-text small">{err}</div>}
    </div>
  );
}
