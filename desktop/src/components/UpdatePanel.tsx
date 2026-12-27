import { useEffect, useState } from "react";
import { appVersion, availableUpdate, checkForUpdate, installUpdate, onUpdate } from "../lib/updates";
import { isStoreInstall, isTauri } from "../lib/platform";

export function UpdatePanel() {
  const [ver, setVer] = useState("");
  const [upd, setUpd] = useState(availableUpdate());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [store, setStore] = useState(false);
  useEffect(() => {
    appVersion().then(setVer);
    isStoreInstall().then(setStore);
    return onUpdate(() => setUpd(availableUpdate()));
  }, []);
  if (!isTauri) return <div className="card form"><div className="muted small">Updates work in the installed Windows app.</div></div>;
  if (store) return <div className="card form"><div className="muted small">You have GoalStack {ver} from the Microsoft Store. The Store installs updates for you.</div></div>;
  return (
    <div className="card form">
      <div className="muted small">You have GoalStack {ver}. It checks for a new version every few hours and tells you when one is ready. Updates are signed, so only real GoalStack updates are installed.</div>
      {upd ? (
        <>
          <div><b>Version {upd.version} is ready.</b></div>
          {upd.notes && <div className="muted small" style={{ whiteSpace: "pre-wrap", maxHeight: 140, overflow: "auto" }}>{upd.notes}</div>}
          <div className="row-inline">
            <button className="btn accent" disabled={busy} onClick={async () => {
              setBusy(true); setMsg("");
              try { await installUpdate((p) => setPct(p)); } catch (e) { setMsg(`Could not install: ${String(e)}`); setBusy(false); setPct(null); }
            }}>{busy ? (pct != null ? `Downloading ${Math.round(pct * 100)}%` : "Installing…") : "Install and restart"}</button>
          </div>
        </>
      ) : (
        <div className="row-inline">
          <button className="btn" disabled={busy} onClick={async () => {
            setBusy(true); setMsg("");
            try { const u = await checkForUpdate(); if (!u) setMsg("You have the latest version."); } catch (e) { setMsg(`Could not check: ${String(e)}`); }
            setBusy(false);
          }}>{busy ? "Checking…" : "Check for updates"}</button>
        </div>
      )}
      {msg && <div className="muted small">{msg}</div>}
    </div>
  );
}
