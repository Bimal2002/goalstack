// Settings > Phone: pair the GoalStack Android app with a QR code, then see when it last synced.

import { useEffect, useMemo, useState } from "react";
import { Smartphone, Wifi } from "lucide-react";
import { useAppState, useNow } from "../lib/store";
import { isTauri } from "../lib/platform";
import { PhoneInfo, pairingPayload, phoneInfo, startPairing, unpairPhone } from "../lib/phone";
import { dayKey } from "../lib/dates";

declare const qrcode: undefined | ((type: number, level: string) => {
  addData(s: string): void;
  make(): void;
  getModuleCount(): number;
  isDark(r: number, c: number): boolean;
});

function QrSvg({ text }: { text: string }) {
  const cells = useMemo(() => {
    if (typeof qrcode !== "function") return null;
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { n: n + 8, d };
  }, [text]);
  if (!cells) return <div className="muted small">QR code unavailable.</div>;
  return (
    <svg className="pair-qr" viewBox={`0 0 ${cells.n} ${cells.n}`} shapeRendering="crispEdges" role="img" aria-label="Pairing QR code">
      <rect width={cells.n} height={cells.n} fill="#fff" />
      <path d={cells.d} fill="#111" />
    </svg>
  );
}

const ago = (t: number, now: number) => {
  const m = Math.round((now - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

export function PhonePanel() {
  const s = useAppState();
  const now = useNow(15000);
  const [info, setInfo] = useState<PhoneInfo | null>(null);
  const phone = s.phone;
  const pairing = !!phone && !phone.pairedAt;

  useEffect(() => {
    if (!pairing && !phone) return;
    let alive = true;
    // The link may still be starting: ask again until it reports its port.
    const ask = (n: number) =>
      phoneInfo().then((i) => {
        if (!alive) return;
        if (i && !i.port && n < 10) window.setTimeout(() => ask(n + 1), 400);
        else setInfo(i);
      });
    ask(0);
    return () => {
      alive = false;
    };
  }, [pairing, phone?.key]);

  const today = s.phoneDays[dayKey()];

  if (!isTauri) {
    return (
      <div className="card">
        <div className="muted small">Pairing with the GoalStack phone app works in the installed desktop app.</div>
      </div>
    );
  }

  return (
    <div className="card phone-panel">
      {!phone && (
        <>
          <div className="phone-row">
            <Smartphone size={22} />
            <div>
              <b>Connect the GoalStack phone app</b>
              <div className="muted small">
                Your tasks, habits, morning alarm and reel count stay in step, and one focus session locks distractions on both screens.
                It syncs over your home Wi-Fi only: no account, nothing goes to the internet.
              </div>
            </div>
          </div>
          <button className="btn primary" onClick={() => startPairing()}>
            Pair a phone
          </button>
        </>
      )}

      {pairing && phone && (
        <div className="pair">
          {info ? <QrSvg text={pairingPayload(info, phone.key)} /> : <div className="muted small">Finding this PC's address…</div>}
          <div>
            <b>Scan this with the phone</b>
            <ol className="small">
              <li>Connect the phone to the same Wi-Fi as this PC.</li>
              <li>In GoalStack on the phone, open Settings, then Connect to PC, and scan this code.</li>
              <li>If Windows asks whether GoalStack may use the network, allow Private networks.</li>
            </ol>
            {info && (
              <div className="muted small">
                This PC: {info.ip}:{info.port}
              </div>
            )}
            <button className="btn" onClick={() => unpairPhone()}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {phone && phone.pairedAt > 0 && (
        <>
          <div className="phone-row">
            <Wifi size={22} />
            <div>
              <b>{phone.name || "Phone"} is connected</b>
              <div className="muted small">
                {phone.lastSeen ? `Last sync ${ago(phone.lastSeen, now)}.` : "Waiting for the first sync."} It syncs when you open GoalStack on the phone and every few minutes while it is on this Wi-Fi.
              </div>
            </div>
          </div>
          {today && (
            <div className="phone-today small">
              {today.alarm && <span className="pill">{today.alarm === "won" ? "Morning won" : "Alarm stopped early"}</span>}
              {today.reels != null && (
                <span className="pill">
                  {today.reels} short videos today{today.reelBudget ? ` of ${today.reelBudget}` : ""}
                </span>
              )}
            </div>
          )}
          <button className="btn" onClick={() => confirm("Disconnect this phone? It will stop syncing until you pair again.") && unpairPhone()}>
            Disconnect
          </button>
        </>
      )}
    </div>
  );
}
