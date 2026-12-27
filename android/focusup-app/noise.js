// Focus sounds: background noise made on the fly with Web Audio (no sound files, works offline).
// It masks the noise around you; it is not noise cancellation, which needs headphones with microphones.


const FOCUS_SOUNDS = [
  { id: "brown", label: "Brown noise", desc: "Deep and soft, like a distant waterfall" },
  { id: "pink", label: "Pink noise", desc: "Balanced, like steady wind" },
  { id: "white", label: "White noise", desc: "Bright hiss that hides voices" },
  { id: "rain", label: "Rain", desc: "Steady rain with drops" },
  { id: "ocean", label: "Ocean waves", desc: "Slow waves rolling in" },
];

let ctx = null;
let out = null;
let nodes = [];
let current = null;
let manual = false;
/** True when the person pressed Play (it keeps playing after the session ends). */
const noiseManual = () => manual;
function setNoiseManual(on) {
  manual = on;
}
const subs = new Set();
const changed = () => subs.forEach((f) => f());

function onNoiseChange(f) {
  subs.add(f);
  return () => { subs.delete(f); };
}

function noiseBuffer(ac, kind, seconds = 6) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "white") d[i] = w * 0.35;
      else if (kind === "pink") {
        // Paul Kellet's pink filter.
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
    }
    // Blend the end into the start so the loop has no click.
    const f = Math.floor(ac.sampleRate * 0.05);
    for (let i = 0; i < f; i++) {
      const k = i / f;
      d[len - f + i] = d[len - f + i] * (1 - k) + d[i] * k;
    }
  }
  return buf;
}

/** A loop of random raindrops: short bright ticks that fade fast. */
function dropsBuffer(ac, seconds = 8) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const drops = Math.floor(seconds * 38);
    for (let n = 0; n < drops; n++) {
      const at = Math.floor(Math.random() * (len - 2000));
      const amp = 0.05 + Math.random() * 0.25;
      const decay = 300 + Math.random() * 900;
      for (let i = 0; i < 1800; i++) d[at + i] += (Math.random() * 2 - 1) * amp * Math.exp((-i / decay) * 4);
    }
  }
  return buf;
}

function loop(ac, buf) {
  const s = ac.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.start();
  return s;
}

function build(ac, kind, dest) {
  if (kind === "white" || kind === "pink" || kind === "brown") {
    const s = loop(ac, noiseBuffer(ac, kind));
    s.connect(dest);
    return [s];
  }
  if (kind === "rain") {
    const bed = loop(ac, noiseBuffer(ac, "pink"));
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 500;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 7000;
    const g = ac.createGain(); g.gain.value = 0.8;
    bed.connect(hp).connect(lp).connect(g).connect(dest);
    const drops = loop(ac, dropsBuffer(ac));
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2500; bp.Q.value = 0.7;
    drops.connect(bp).connect(dest);
    return [bed, hp, lp, g, drops, bp];
  }
  // Ocean: brown noise that swells and falls every ~9 seconds.
  const bed = loop(ac, noiseBuffer(ac, "brown"));
  const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1200;
  const g = ac.createGain(); g.gain.value = 0.55;
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.11;
  const depth = ac.createGain(); depth.gain.value = 0.45;
  const fdepth = ac.createGain(); fdepth.gain.value = 600;
  lfo.connect(depth).connect(g.gain);
  lfo.connect(fdepth).connect(lp.frequency);
  lfo.start();
  bed.connect(lp).connect(g).connect(dest);
  return [bed, lp, g, lfo, depth, fdepth];
}

function stopAll(list) {
  for (const n of list) {
    try {
      n.stop && n.stop();
    } catch {
      /* already stopped */
    }
    n.disconnect();
  }
}

function playingNoise() {
  return current;
}

/** Start (or switch to) a sound at a volume from 0 to 1. Fades in. */
function playNoise(kind, volume) {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
  }
  void ctx.resume();
  if (current !== kind) {
    stopAll(nodes);
    nodes = build(ctx, kind, out);
    current = kind;
    changed();
  }
  setNoiseVolume(volume);
}

function setNoiseVolume(volume) {
  if (!ctx || !out || !current) return;
  const v = Math.max(0, Math.min(1, volume));
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setTargetAtTime(v * v, ctx.currentTime, 0.3);
}

/** Fade out, then stop. */
function stopNoise() {
  manual = false;
  if (!ctx || !out || !current) return;
  current = null;
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  const old = nodes;
  nodes = [];
  window.setTimeout(() => stopAll(old), 1200);
  changed();
}

// ---------- Focus sounds sheet ----------
const NOISE_KEY = 'focusup.noise';
let noisePrefs = load(NOISE_KEY, null) || { kind: 'brown', volume: 0.5, auto: true };
function openNoiseSheet() {
  const body = openModal(`
    <h2>Focus sounds</h2>
    <p class="muted small">Steady background sound that covers voices and noise around you. Made by the app, so it works offline. Keep GoalStack open while it plays.</p>
    <div class="noise-grid">${FOCUS_SOUNDS.map(x => `<button class="noise-tile ${noisePrefs.kind === x.id ? 'on' : ''}" data-noise="${x.id}"><b>${x.label}</b><small class="muted">${x.desc}</small></button>`).join('')}</div>
    <label class="field"><span>Volume</span><input type="range" id="nz-vol" min="0" max="1" step="0.01" value="${noisePrefs.volume}"></label>
    <label class="field check"><input type="checkbox" id="nz-auto" ${noisePrefs.auto ? 'checked' : ''}><span>Play it when I start a focus here</span></label>
    <div class="edit-actions">
      <button class="btn" id="nz-close">Close</button>
      <button class="btn primary" id="nz-play">${playingNoise() ? 'Stop' : 'Play'}</button>
    </div>`);
  const q = s => body.querySelector(s);
  const savePrefs = () => save(NOISE_KEY, noisePrefs);
  body.querySelectorAll('[data-noise]').forEach(b => b.onclick = () => {
    noisePrefs.kind = b.dataset.noise; savePrefs();
    body.querySelectorAll('[data-noise]').forEach(x => x.classList.toggle('on', x === b));
    if (playingNoise()) playNoise(noisePrefs.kind, noisePrefs.volume);
  });
  q('#nz-vol').oninput = e => { noisePrefs.volume = +e.target.value; savePrefs(); setNoiseVolume(noisePrefs.volume); };
  q('#nz-auto').onchange = e => { noisePrefs.auto = e.target.checked; savePrefs(); };
  q('#nz-play').onclick = () => {
    if (playingNoise()) stopNoise(); else { setNoiseManual(true); playNoise(noisePrefs.kind, noisePrefs.volume); }
    q('#nz-play').textContent = playingNoise() ? 'Stop' : 'Play';
  };
  q('#nz-close').onclick = closeModal;
}

// Play with a focus started here, and stop when it ends (unless Play was pressed).
let noiseAuto = false;
function noiseFocusStarted() {
  if (!noisePrefs.auto || playingNoise()) return;
  noiseAuto = true;
  playNoise(noisePrefs.kind, noisePrefs.volume);
}
function noiseFocusEnded() {
  if (noiseAuto && !noiseManual()) stopNoise();
  noiseAuto = false;
}
setInterval(() => {
  if (!noiseAuto) return;
  const r = focusReport();
  if (!r || !(r.focusUntil > Date.now())) noiseFocusEnded();
}, 15000);

// ---------- Focus with a friend (no server: the code holds the start time and length) ----------
const FRIEND_KEY = 'focusup.friend';
let friend = load(FRIEND_KEY, null);
const makeInvite = (start, min) => `GS-${Math.floor(start / 60000).toString(36).toUpperCase()}-${min}`;
function parseInvite(text) {
  const m = /GS-([0-9A-Z]{4,9})-(\d{1,3})/i.exec(String(text || '').trim());
  if (!m) return null;
  const start = parseInt(m[1], 36) * 60000, min = Number(m[2]);
  if (!Number.isFinite(start) || min < 5 || min > 180) return null;
  if (start > Date.now() + 24 * 3600000 || start + min * 60000 < Date.now()) return null;
  return { start, min };
}
function inviteText(start, min) {
  return `Focus with me on GoalStack: ${min} minutes starting at ${hhmm(new Date(start))} (my time). In GoalStack, open Focus with a friend and paste this code: ${makeInvite(start, min)}`;
}
function friendTick() {
  if (!friend) return;
  const left = friend.start + friend.min * 60000 - Date.now();
  if (left <= 0) { friend = null; save(FRIEND_KEY, null); return; }
  if (Date.now() >= friend.start) {
    nativeCall('focusFor', Math.max(1, Math.round(left / 60000)));
    friend = null; save(FRIEND_KEY, null);
    toast('Your shared focus has started. Short videos are locked until it ends.');
    if (typeof renderFocusCard === 'function') renderFocusCard();
    noiseFocusStarted();
  }
}
setInterval(friendTick, 5000);
function openFriendSheet() {
  const body = openModal(friend ? `
    <h2>Focus with a friend</h2>
    <p><b>${friend.min} minutes at ${hhmm(new Date(friend.start))}</b></p>
    <p class="muted small">Code ${makeInvite(friend.start, friend.min)}. It starts by itself if GoalStack is open. Otherwise open it at that time.</p>
    <div class="edit-actions"><button class="btn danger" id="fr-cancel">Cancel session</button><button class="btn primary" id="fr-share">Share invite</button></div>
    <button class="btn ghost" id="fr-close">Close</button>` : `
    <h2>Focus with a friend</h2>
    <p class="muted small">Pick a time and send the invite. Both phones (or a phone and a PC) start the same focus at the same moment. No account and no server.</p>
    <label class="field"><span>Length</span><select id="fr-min">${[25, 30, 45, 50, 60, 90].map(m => `<option value="${m}" ${m === 50 ? 'selected' : ''}>${m} min</option>`).join('')}</select></label>
    <label class="field"><span>Start in</span><select id="fr-in">${[2, 5, 10, 15, 30, 60].map(m => `<option value="${m}" ${m === 5 ? 'selected' : ''}>${m} min</option>`).join('')}</select></label>
    <button class="btn primary" id="fr-create" style="width:100%">Create and share invite</button>
    <label class="field"><span>Or join with a code</span><input type="text" id="fr-code" placeholder="GS-1ABC23-50" autocapitalize="characters"></label>
    <div class="edit-actions"><button class="btn" id="fr-close">Close</button><button class="btn primary" id="fr-join">Join</button></div>`);
  const q = s => body.querySelector(s);
  q('#fr-close').onclick = closeModal;
  const share = async text => {
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch { /* cancelled */ }
    try { await navigator.clipboard.writeText(text); toast('Invite copied.'); } catch { toast(text); }
  };
  if (friend) {
    q('#fr-cancel').onclick = () => { friend = null; save(FRIEND_KEY, null); closeModal(); };
    q('#fr-share').onclick = () => share(inviteText(friend.start, friend.min));
    return;
  }
  q('#fr-create').onclick = () => {
    const min = +q('#fr-min').value, start = Math.ceil((Date.now() + +q('#fr-in').value * 60000) / 60000) * 60000;
    friend = { start, min }; save(FRIEND_KEY, friend); closeModal();
    share(inviteText(start, min));
  };
  q('#fr-join').onclick = () => {
    const f = parseInvite(q('#fr-code').value);
    if (!f) { toast("That code isn't valid, or the session is over."); return; }
    friend = f; save(FRIEND_KEY, friend); closeModal();
    toast(f.start <= Date.now() ? 'Joined. Starting now.' : `Joined. Focus starts at ${hhmm(new Date(f.start))}.`);
    friendTick();
  };
}
