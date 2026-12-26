/* GoalStack phone <-> PC sync over the home Wi-Fi. No account, no cloud.
 *
 * Pairing: Settings > Connect to PC scans the QR code that GoalStack on your PC shows.
 * It holds the PC's address on the home network and a random key.
 * Sync: the Android side (ProofBridge.pcSync) sends one HTTP request to that
 * address only; the page itself still cannot reach the network.
 * What is sent: tasks and habits changed on the phone, today's alarm result and
 * short-video count. What comes back: today's tasks and habits from the PC,
 * focus minutes, and whether a focus session is running there.
 * Loaded after plan.js.
 */
'use strict';

const PC_KEY = 'focusup.pc';
let pc = load(PC_KEY, null); // { host, port, key, name, device, lastSync, lastOk, error }
let syncing = false;
let syncCbs = {};

function savePc() {
  save(PC_KEY, pc);
  nativeCall('pcConfig', pc?.host || '', pc?.port || 0, pc?.key || '');
}

function deviceId() {
  if (!pc.device) { pc.device = newId(); savePc(); }
  return pc.device;
}

function syncStatusLine() {
  if (!pc) return '';
  const when = pc.lastOk ? agoText(pc.lastOk) : 'not yet';
  return `${icon(pc.error ? 'wifi' : 'monitor')} ${pc.error ? `Can't reach ${esc(pc.name || 'your PC')}. Same Wi-Fi?` : `Synced with ${esc(pc.name || 'your PC')} ${when}.`}`;
}

/** Called from Java with the HTTP result. */
window.onPcSync = (id, status, text) => {
  const cb = syncCbs[id];
  delete syncCbs[id];
  if (cb) cb(status, text);
};

function pcRequest(body) {
  return new Promise(resolve => {
    if (!NATIVE || typeof NATIVE.pcSync !== 'function') { resolve({ status: 0, text: 'Syncing works in the Android app.' }); return; }
    const id = newId();
    syncCbs[id] = (status, text) => resolve({ status, text });
    setTimeout(() => { if (syncCbs[id]) { delete syncCbs[id]; resolve({ status: 0, text: 'timeout' }); } }, 12000);
    nativeCall('pcSync', pc.host, pc.port, pc.key, JSON.stringify(body), id);
  });
}

function phoneDaysForSync() {
  const out = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = dateKey(d);
    const p = phoneToday(k);
    // Only today has a live reel count; older days send the alarm result.
    if (i > 0) { delete p.reels; delete p.reelMinutes; }
    if (p.alarm || p.reels != null) out[k] = p;
  }
  return out;
}

async function syncNow(manual = false) {
  if (!pc || !pc.key || syncing) return false;
  syncing = true;
  const since = pc.lastSync || 0;
  const r = focusReport();
  const body = {
    v: 1,
    device: { id: deviceId(), name: nativeCall('deviceName') || 'Phone' },
    goals: plan.goals.filter(g => !since || g.mod > since - 5 * 60000),
    deleted: Object.fromEntries(Object.entries(plan.deleted).filter(([, t]) => !since || t > since - 5 * 60000)),
    phoneDays: phoneDaysForSync(),
    focusUntil: r?.focusUntil && r.focusUntil > Date.now() ? r.focusUntil : undefined,
  };
  const res = await pcRequest(body);
  syncing = false;
  if (res.status !== 200) {
    pc.error = res.status === 401 ? 'unpaired' : 'unreachable';
    savePc(); renderToday();
    if (manual) toast(res.status === 401 ? 'The PC no longer knows this phone. Pair again.' : `Can't reach ${pc.name || 'your PC'}. Check both are on the same Wi-Fi.`);
    return false;
  }
  let reply;
  try { reply = JSON.parse(res.text); } catch { return false; }
  if (!reply || reply.v !== 1 || reply.error) return false;
  applyReply(reply);
  pc.lastSync = Date.now();
  pc.lastOk = Date.now();
  pc.error = '';
  savePc(); savePlan(); renderToday();
  if (manual) toast('Synced with ' + (pc.name || 'your PC') + '.');
  return true;
}

function applyReply(reply) {
  const today = todayKey();
  for (const g of Array.isArray(reply.goals) ? reply.goals : []) {
    const clean = cleanPlan({ goals: [g] }).goals[0];
    if (!clean) continue;
    if ((plan.deleted[clean.id] || 0) >= clean.mod) continue;
    const mine = plan.goals.find(x => x.id === clean.id);
    if (!mine) plan.goals.push(clean);
    else if (clean.mod >= mine.mod) Object.assign(mine, clean);
  }
  for (const [id, t] of Object.entries(reply.deleted || {})) {
    const mine = plan.goals.find(x => x.id === id);
    if (mine && mine.mod <= t) plan.goals = plan.goals.filter(x => x.id !== id);
  }
  // Day tasks of past days are kept on the PC; the phone only needs today's.
  plan.goals = plan.goals.filter(g => g.level !== 'day' || g.period >= today);
  if (reply.focus && typeof reply.focus === 'object') {
    plan.focus = reply.focus;
    // Earn-it-back: focus done on the PC gives reels back on the phone.
    for (const [day, f] of Object.entries(reply.focus)) if (f && Number.isFinite(f.min)) nativeCall('pcFocusMinutes', day, Math.floor(f.min));
  }
  // One focus session, both screens: a focus running on the PC locks short videos here too.
  if (Number.isFinite(reply.focusUntil) && reply.focusUntil > 0) {
    const skew = Number.isFinite(reply.now) ? Date.now() - reply.now : 0;
    const mins = Math.round((reply.focusUntil + skew - Date.now()) / 60000);
    const r = focusReport();
    const mineUntil = r?.focusUntil || 0;
    if (mins >= 1 && Math.abs(mineUntil - (reply.focusUntil + skew)) > 90000) (NATIVE && typeof NATIVE.focusForPc === 'function' ? nativeCall('focusForPc', Math.min(240, mins)) : nativeCall('focusFor', Math.min(240, mins)));
  }
}

/** Settings > Connect to PC: scan the QR code shown in GoalStack on your PC. */
function openPcSheet() {
  const paired = pc && pc.key;
  const body = openModal(`
    <h2>${paired ? 'Connected to ' + esc(pc.name || 'your PC') : 'Connect to your PC'}</h2>
    ${paired ? `<p class="muted small">${syncStatusLine()}</p>
      <div class="edit-actions" style="margin-top:0">
        <button class="btn danger" id="pc-forget">Disconnect</button>
        <button class="btn primary" id="pc-sync">Sync now</button>
      </div>` : `<p class="muted small">Open GoalStack on your PC, go to Settings, Phone, and press Pair a phone. Then scan the code it shows. Both need to be on the same Wi-Fi. Everything stays on your home network.</p>
      <div id="pc-area"><div class="cam"><video></video><div class="frame"></div></div><p class="hint muted center" id="pc-hint">Point the camera at the code on your PC screen.</p></div>`}
    <button class="btn ghost" id="pc-close">Close</button>`);
  body.querySelector('#pc-close').onclick = closeModal;
  if (paired) {
    body.querySelector('#pc-sync').onclick = async () => { await syncNow(true); closeModal(); };
    body.querySelector('#pc-forget').onclick = () => { pc = null; savePc(); closeModal(); renderToday(); renderPcRow(); toast('Disconnected from the PC.'); };
    return;
  }
  const video = body.querySelector('video');
  startCamera(video).then(() => {
    const loop = async () => {
      if (!camStream || $('#modal').hidden) return;
      const text = await scanFrame(video);
      if (text) {
        let p = null;
        try { p = JSON.parse(text); } catch { /* not ours */ }
        if (p && p.t === 'focusup-pair' && /^(10|127|172|192)\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(p.h) && Number.isInteger(p.p) && typeof p.k === 'string' && p.k.length >= 16) {
          pc = { host: p.h, port: p.p, key: p.k, name: String(p.n || 'PC').slice(0, 40), device: pc?.device, lastSync: 0 };
          savePc(); stopCamera();
          $('#pc-hint').textContent = 'Connecting…';
          const ok = await syncNow(false);
          closeModal(); renderPcRow();
          toast(ok ? `Connected to ${pc.name}.` : `Saved, but can't reach ${pc.name} yet. Check the Wi-Fi and the Windows firewall prompt.`);
          return;
        }
        $('#pc-hint').textContent = 'That is not a GoalStack pairing code.';
      }
      setTimeout(loop, 250);
    };
    loop();
  }).catch(err => { $('#pc-hint').textContent = cameraError(err); });
}

function renderPcRow() {
  const b = $('#btn-pc');
  if (b) b.innerHTML = `${icon('monitor')}${pc && pc.key ? 'Connected to ' + esc(pc.name || 'your PC') : 'Connect to PC'}`;
}

$('#btn-pc')?.addEventListener('click', openPcSheet);
renderPcRow();
if (pc) nativeCall('pcConfig', pc.host, pc.port, pc.key);

// Sync when the app opens or comes back, and every 3 minutes while it is open.
const proofNativeResumeBefore = window.proofNativeResume;
window.proofNativeResume = () => { if (proofNativeResumeBefore) proofNativeResumeBefore(); syncNow(false); };
setInterval(() => { if (document.visibilityState === 'visible') syncNow(false); }, 180000);
syncNow(false);
