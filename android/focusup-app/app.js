/* GoalStack: the RiseProof alarm (only stops after verified routine steps) plus a short-video
 * counter and blocker. Everything runs and is stored on this phone. No server, no tracking.
 */
'use strict';

// ---------- Storage ----------
const KEY = { alarms: 'proof.alarms', settings: 'proof.settings', history: 'proof.history', fired: 'proof.fired', pending: 'proof.pending', focus: 'focus.rules' };
function load(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (key === KEY.alarms || key === KEY.pending) syncNative();
    return true;
  }
  catch { toast('Could not save. Storage may be full (try fewer photo steps).'); return false; }
}

const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_LONG = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STEP_INFO = {
  qr: { ico: 'qr-code', name: 'Scan a code' },
  photo: { ico: 'camera', name: 'Photo of a place' },
  walk: { ico: 'footprints', name: 'Walk steps' },
  math: { ico: 'calculator', name: 'Math' },
  blink: { ico: 'eye', name: 'Blink' },
  smile: { ico: 'smile', name: 'Smile' },
  gesture: { ico: 'hand', name: 'Hand gestures' },
  fingers: { ico: 'hand-metal', name: 'Show fingers' },
  shake: { ico: 'vibrate', name: 'Shake phone' },
  type: { ico: 'keyboard', name: 'Type a sentence' },
};
const GESTURES = {
  Thumb_Up: { emoji: '👍', name: 'Thumbs up' },
  Thumb_Down: { emoji: '👎', name: 'Thumbs down' },
  Victory: { emoji: '✌️', name: 'Peace sign' },
  Open_Palm: { emoji: '✋', name: 'Open palm' },
  Closed_Fist: { emoji: '✊', name: 'Fist' },
  Pointing_Up: { emoji: '☝️', name: 'Point up' },
  ILoveYou: { emoji: '🤟', name: 'Rock on' },
};
const PHRASES = [
  'I am awake and I am getting up now',
  'Today I will win the morning',
  'My bed is not my friend right now',
  'Small steps every morning add up',
  'I choose to start my day with energy',
];
const BUILTIN_SOUNDS = { rising: 'Rising tones', siren: 'Siren', beep: 'Beep', gentle: 'Gentle chime' };
const DEFAULT_SOUND = { kind: 'builtin', id: 'rising', name: 'Rising tones' };

// ---------- Validation (data from storage or an imported backup is untrusted) ----------
const clampInt = (v, min, max, dflt) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : dflt; };
const cleanText = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, max);
const isTime = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
function cleanSound(x) {
  if (!x || typeof x !== 'object') return { ...DEFAULT_SOUND };
  if (x.kind === 'builtin' && BUILTIN_SOUNDS[x.id]) return { kind: 'builtin', id: x.id, name: BUILTIN_SOUNDS[x.id] };
  if ((x.kind === 'system' || x.kind === 'file') && /^content:\/\/[\w.\-/%:?=&+,~@!$*'()]+$/.test(String(x.uri || '')))
    return { kind: x.kind, uri: String(x.uri).slice(0, 1000), name: cleanText(x.name || 'Custom sound', 80) };
  if (x.kind === 'local' && /^[a-z0-9]{6,32}$/.test(String(x.key || ''))) return { kind: 'local', key: x.key, name: cleanText(x.name || 'Custom sound', 80) };
  return { ...DEFAULT_SOUND };
}
function cleanStep(st) {
  if (!st || typeof st !== 'object' || !STEP_INFO[st.type]) return null;
  switch (st.type) {
    case 'qr': return typeof st.code === 'string' && st.code ? { type: 'qr', code: st.code.slice(0, 500), label: cleanText(st.label || 'Code', 40) } : null;
    case 'photo': {
      const f = st.feat, okArr = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
      if (!f || !okArr(f.g, 1024) || !okArr(f.e, 1024) || !okArr(f.h, 28)) return null;
      const thumb = typeof st.thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(st.thumb) ? st.thumb : '';
      return { type: 'photo', label: cleanText(st.label || 'Place', 40), feat: { g: f.g, e: f.e, h: f.h }, thumb };
    }
    case 'walk': return { type: 'walk', count: clampInt(st.count, 10, 500, 40) };
    case 'math': return { type: 'math', count: clampInt(st.count, 1, 10, 3), level: ['easy', 'medium', 'hard'].includes(st.level) ? st.level : 'medium' };
    case 'blink': return { type: 'blink', count: clampInt(st.count, 2, 30, 5) };
    case 'smile': return { type: 'smile', secs: clampInt(st.secs, 1, 15, 3) };
    case 'gesture': {
      const pool = Array.isArray(st.pool) ? [...new Set(st.pool.filter(g => GESTURES[g]))] : [];
      return pool.length >= 2 ? { type: 'gesture', count: clampInt(st.count, 1, 10, 3), pool } : null;
    }
    case 'fingers': return { type: 'fingers', count: clampInt(st.count, 1, 10, 3) };
    case 'shake': return { type: 'shake', count: clampInt(st.count, 10, 200, 30) };
    case 'type': return { type: 'type', phrase: cleanText(st.phrase, 120) };
  }
  return null;
}
function cleanAlarm(a) {
  if (!a || typeof a !== 'object') return null;
  const id = /^[a-z0-9]{6,32}$/.test(String(a.id || '')) ? a.id : uid();
  const days = Array.isArray(a.days) ? [...new Set(a.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))] : [];
  const steps = (Array.isArray(a.steps) ? a.steps : []).map(cleanStep).filter(Boolean).slice(0, 12);
  if (!steps.length) return null;
  return { id, time: isTime(a.time) ? a.time : '07:00', label: cleanText(a.label, 40), days, enabled: a.enabled !== false, backup: !!a.backup, sound: cleanSound(a.sound), steps };
}
function cleanHistory(h) {
  if (!Array.isArray(h)) return [];
  return h.filter(x => x && Number.isFinite(x.ts) && ['won', 'emergency', 'test'].includes(x.result))
    .map(x => ({ ts: x.ts, label: cleanText(x.label || 'Alarm', 40), result: x.result, secs: clampInt(x.secs, 0, 86400, 0) })).slice(0, 365);
}
function cleanSettings(x) {
  const strict = Number(x?.strict);
  return { strict: Number.isFinite(strict) ? Math.max(0.45, Math.min(0.85, strict)) : 0.62 };
}

let alarms = (Array.isArray(load(KEY.alarms, [])) ? load(KEY.alarms, []) : []).map(cleanAlarm).filter(Boolean);
let settings = cleanSettings(load(KEY.settings, {}));
let history = cleanHistory(load(KEY.history, []));
let fired = load(KEY.fired, {});
if (!fired || typeof fired !== 'object' || Array.isArray(fired)) fired = {};
let pending = (Array.isArray(load(KEY.pending, [])) ? load(KEY.pending, []) : []).filter(p => p && Number.isFinite(p.at) && typeof p.alarmId === 'string');

// ---------- Native Android bridge (absent in a normal browser) ----------
const NATIVE = window.ProofNative || null;
let nativeStatus = null; // what Android reports: permissions + next scheduled alarm
function nativeCall(fn, ...args) {
  if (!NATIVE || typeof NATIVE[fn] !== 'function') return undefined;
  try { return NATIVE[fn](...args); } catch (e) { console.warn('native ' + fn, e); return undefined; }
}
function syncNative() {
  if (!NATIVE) return;
  const res = nativeCall('schedule', JSON.stringify({
    alarms: alarms.filter(a => a.enabled).map(a => ({ id: a.id, time: a.time, days: a.days, label: a.label || 'Alarm', sound: a.sound })),
    backups: pending,
  }));
  try { nativeStatus = res ? JSON.parse(res) : null; } catch { nativeStatus = null; }
}
function refreshNativeStatus() {
  if (!NATIVE) return;
  try { nativeStatus = JSON.parse(nativeCall('status') || 'null'); } catch { nativeStatus = null; }
}
// Native alarms only take over once Android has confirmed it can schedule them.
const nativeScheduling = () => !!(nativeStatus && nativeStatus.ok);

// ---------- Helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function uid() {
  const b = new Uint8Array(8);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => (b[i] = Math.random() * 256));
  return Array.from(b, x => x.toString(36).padStart(2, '0')).join('').slice(0, 12);
}
const pad = n => String(n).padStart(2, '0');
const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function show(id) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + id));
  window.scrollTo(0, 0);
}
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2800);
}
function openModal(html) { $('#modal-body').innerHTML = html; $('#modal').hidden = false; return $('#modal-body'); }
function closeModal() { stopCamera(); soundPreview.stop(); $('#modal').hidden = true; $('#modal-body').innerHTML = ''; }

// ---------- Custom sounds in the browser (IndexedDB; the Android app uses the phone's files instead) ----------
const soundDB = {
  db: null,
  open() {
    if (this.db) return this.db;
    this.db = new Promise((res, rej) => {
      const r = indexedDB.open('proof-alarm', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('sounds');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return this.db;
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => { const t = db.transaction('sounds', mode); const req = fn(t.objectStore('sounds')); t.oncomplete = () => res(req?.result); t.onerror = () => rej(t.error); });
  },
  put(key, rec) { return this.tx('readwrite', s => s.put(rec, key)); },
  get(key) { return this.tx('readonly', s => s.get(key)); },
  list() { return this.tx('readonly', s => s.getAll()).then(v => v || []); },
  del(key) { return this.tx('readwrite', s => s.delete(key)); },
};
async function soundUrl(sound) {
  if (sound.kind === 'builtin') return `sounds/${sound.id}.wav`;
  if (sound.kind === 'local') { try { const r = await soundDB.get(sound.key); if (r?.blob) return URL.createObjectURL(r.blob); } catch {} }
  return `sounds/${DEFAULT_SOUND.id}.wav`;
}

// ---------- Audio ----------
// Browser: loops an <audio> element (with a synth beep fallback). Android: the phone plays the sound itself.
const audio = {
  el: null, url: null, ctx: null, beepTimer: null,
  async start(sound) {
    this.stop();
    if (NATIVE) return; // native RingService is already playing
    this.el = new Audio(); this.el.loop = true;
    this.url = await soundUrl(sound || DEFAULT_SOUND);
    this.el.src = this.url;
    try { await this.el.play(); } catch { this.beepFallback(); }
  },
  beepFallback() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = this.ctx || new AC(); this.ctx.resume?.();
    const beep = () => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime;
      o.type = 'square'; o.frequency.value = 1000; g.gain.setValueAtTime(0.4 * this.vol, t); g.gain.setValueAtTime(0, t + 0.15);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + 0.2);
    };
    beep(); this.beepTimer = setInterval(beep, 400);
  },
  vol: 1,
  setVolume(v) {
    this.vol = v;
    if (NATIVE) nativeCall('setVolume', v);
    else if (this.el) this.el.volume = v;
  },
  stop() {
    clearInterval(this.beepTimer); this.beepTimer = null;
    if (this.el) { this.el.pause(); this.el.removeAttribute('src'); this.el = null; }
    if (this.url?.startsWith('blob:')) URL.revokeObjectURL(this.url);
    this.url = null; this.vol = 1;
  },
};
// Short preview in the sound picker.
const soundPreview = {
  el: null, timer: null,
  async play(sound) {
    this.stop();
    if (NATIVE) { nativeCall('preview', JSON.stringify(sound)); this.timer = setTimeout(() => this.stop(), 4000); return; }
    this.el = new Audio(await soundUrl(sound));
    this.el.play().catch(() => {});
    this.timer = setTimeout(() => this.stop(), 4000);
  },
  stop() {
    clearTimeout(this.timer);
    if (NATIVE) nativeCall('stopPreview');
    if (this.el) { this.el.pause(); if (this.el.src.startsWith('blob:')) URL.revokeObjectURL(this.el.src); this.el = null; }
  },
};

let vibeTimer;
function vibrate(on) {
  clearInterval(vibeTimer);
  if (!navigator.vibrate) return;
  if (on) { navigator.vibrate([600, 300]); vibeTimer = setInterval(() => navigator.vibrate([600, 300]), 1000); }
  else navigator.vibrate(0);
}

// ---------- Wake lock ----------
let wakeLock = null, wantWake = false;
async function keepAwake(on) {
  wantWake = on;
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => (wakeLock = null));
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* not allowed right now */ }
  const el = $('#armed-wakelock');
  if (el) el.textContent = 'wakeLock' in navigator ? (wakeLock ? 'Screen will stay on.' : 'Could not keep the screen on. Set screen timeout to "never" while charging.') : 'This browser cannot keep the screen on. Set screen timeout to "never" while charging.';
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wantWake) keepAwake(true); });

// ---------- Camera ----------
let camStream = null;
async function startCamera(video, facing = 'environment') {
  stopCamera();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera not available in this browser.');
  camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
  video.srcObject = camStream; video.setAttribute('playsinline', ''); video.muted = true;
  await video.play();
  await new Promise(r => (video.videoWidth ? r() : video.addEventListener('loadedmetadata', r, { once: true })));
  return video;
}
function stopCamera() { if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } }

// ---------- Face & hand detection (MediaPipe, runs on-device) ----------
let visionLib = null;
const models = {};
async function loadVision() {
  if (!visionLib) {
    visionLib = import('./vendor/mediapipe/vision_bundle.mjs').then(mp => ({
      mp,
      fileset: {
        wasmLoaderPath: new URL('vendor/mediapipe/vision_wasm_internal.js', location.href).href,
        wasmBinaryPath: new URL('vendor/mediapipe/vision_wasm_internal.wasm', location.href).href,
      },
    }));
  }
  return visionLib;
}
async function getModel(kind) {
  if (models[kind]) return models[kind];
  const { mp, fileset } = await loadVision();
  const make = delegate => kind === 'face'
    ? mp.FaceLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: 'models/face_landmarker.task', delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true })
    : mp.GestureRecognizer.createFromOptions(fileset, { baseOptions: { modelAssetPath: 'models/gesture_recognizer.task', delegate }, runningMode: 'VIDEO', numHands: 1 });
  models[kind] = make('GPU').catch(() => make('CPU'));
  models[kind].catch(() => delete models[kind]);
  return models[kind];
}
// Calls onFrame(result) for every new camera frame until stop() is called.
function detectLoop(video, model, kind, onFrame) {
  let alive = true, lastT = -1;
  const tick = () => {
    if (!alive) return;
    if (video.readyState >= 2 && video.currentTime !== lastT) {
      lastT = video.currentTime;
      try {
        const r = kind === 'face' ? model.detectForVideo(video, performance.now()) : model.recognizeForVideo(video, performance.now());
        onFrame(r);
      } catch { /* skip frame */ }
    }
    requestAnimationFrame(tick);
  };
  tick();
  return () => (alive = false);
}
const blend = (r, name) => r?.faceBlendshapes?.[0]?.categories.find(c => c.categoryName === name)?.score ?? 0;
function countFingers(lm) {
  const d = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
  let n = 0;
  [[8, 6], [12, 10], [16, 14], [20, 18]].forEach(([tip, pip]) => { if (d(tip, 0) > d(pip, 0) * 1.12) n++; });
  if (d(4, 9) > d(2, 9) * 1.15 && d(4, 5) > d(3, 5)) n++;
  return n;
}
function shuffleSeq(pool, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const opts = pool.filter(x => x !== out[out.length - 1]);
    out.push(opts[Math.floor(Math.random() * opts.length)] ?? pool[0]);
  }
  return out;
}

// Center-crop the video to a square and draw it at `size` px.
function grab(video, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const w = video.videoWidth, h = video.videoHeight, s = Math.min(w, h);
  c.getContext('2d', { willReadFrequently: true }).drawImage(video, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size);
  return c;
}

// ---------- Code scanning ----------
let detector = null;
async function getDetector() {
  if (detector !== null) return detector;
  detector = false;
  try {
    if ('BarcodeDetector' in window) {
      const supported = await BarcodeDetector.getSupportedFormats();
      if (supported.length) detector = new BarcodeDetector({ formats: supported });
    }
  } catch { detector = false; }
  return detector;
}
async function scanFrame(video) {
  const det = await getDetector();
  if (det) {
    try { const r = await det.detect(video); if (r.length) return r[0].rawValue; } catch { /* fall through */ }
  }
  if (window.jsQR) {
    const c = grab(video, 480), d = c.getContext('2d').getImageData(0, 0, 480, 480);
    const r = jsQR(d.data, 480, 480, { inversionAttempts: 'attemptBoth' });
    if (r?.data) return r.data;
  }
  return null;
}

// ---------- Photo matching (on-device, no AI service) ----------
// Features: normalized grayscale thumbnail, edge map and colour histogram.
function photoFeatures(canvas) {
  const N = 32;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, N, N);
  const px = ctx.getImageData(0, 0, N, N).data;
  const gray = new Float32Array(N * N), hist = new Float32Array(28);
  for (let i = 0; i < N * N; i++) {
    const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255;
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), sat = max ? (max - min) / max : 0;
    if (sat < 0.18 || max < 0.12) hist[24 + Math.min(3, Math.floor(max * 4))]++;
    else {
      let hue = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
      hue = ((hue * 60) + 360) % 360;
      hist[Math.floor(hue / 45) * 3 + Math.min(2, Math.floor(sat * 3))]++;
    }
  }
  const grad = new Float32Array(N * N);
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x;
    const gx = gray[i + 1] - gray[i - 1], gy = gray[i + N] - gray[i - N];
    grad[i] = Math.hypot(gx, gy);
  }
  const norm = v => {
    let m = 0; v.forEach(x => (m += x)); m /= v.length;
    let s = 0; const o = Array.from(v, x => (s += (x - m) ** 2, x - m)); s = Math.sqrt(s) || 1;
    return o.map(x => +(x / s).toFixed(4));
  };
  const total = N * N;
  return { g: norm(gray), e: norm(grad), h: Array.from(hist, x => +(x / total).toFixed(4)) };
}
function photoSimilarity(a, b) {
  const dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0);
  const ncc = Math.max(0, dot(a.g, b.g)), edges = Math.max(0, dot(a.e, b.e));
  const hist = a.h.reduce((s, v, i) => s + Math.min(v, b.h[i]), 0);
  return 0.4 * ncc + 0.3 * edges + 0.3 * hist;
}

// ---------- Stats ----------
function dayResults() {
  const days = {};
  for (const h of history) {
    if (h.result === 'test') continue;
    const k = dateKey(new Date(h.ts));
    days[k] = days[k] === 'fail' || h.result === 'emergency' ? 'fail' : 'won';
  }
  return days;
}
function stats() {
  const days = dayResults();
  let streak = 0; const d = new Date();
  if (!days[dateKey(d)]) d.setDate(d.getDate() - 1);
  while (days[dateKey(d)] === 'won') { streak++; d.setDate(d.getDate() - 1); }
  const vals = Object.values(days), won = vals.filter(v => v === 'won').length;
  return { streak, won, rate: vals.length ? Math.round((won / vals.length) * 100) + '%' : '–' };
}
function nextOccurrence(a, from = new Date()) {
  if (!a.enabled) return null;
  const [H, M] = a.time.split(':').map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i); d.setHours(H, M, 0, 0);
    if (d <= from) continue;
    if (!a.days.length || a.days.includes(d.getDay())) return d;
  }
  return null;
}
function nextAlarm() {
  let best = null;
  for (const a of alarms) { const d = nextOccurrence(a); if (d && (!best || d < best.d)) best = { a, d }; }
  return best;
}
function untilText(d) {
  const mins = Math.round((d - new Date()) / 60000), h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

// ---------- Home ----------
function daysText(days) {
  const k = days.slice().sort().join('');
  if (k === '0123456') return 'Every day';
  if (k === '12345') return 'Weekdays';
  if (k === '06') return 'Weekends';
  return days.length ? [1, 2, 3, 4, 5, 6, 0].filter(d => days.includes(d)).map(d => DAY_LONG[d]).join(' ') : 'Once';
}
function renderHome() {
  const s = stats();
  $('#stat-streak').textContent = s.streak; $('#stat-won').textContent = s.won;
  renderFocusCard();
  const n = nextAlarm();
  const h = new Date().getHours();
  $('#greeting').textContent = h < 5 ? 'Late night? Sleep well.' : h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening. Set tomorrow up.';
  $('#next-alarm').innerHTML = n
    ? `<div class="label">Next alarm · ${DAY_LONG[n.d.getDay()]}</div><div class="time">${hhmm(n.d)}</div>
       <div class="sub">in ${untilText(n.d)} · ${n.a.steps.length} step${n.a.steps.length === 1 ? '' : 's'} to stop it</div>
       ${nativeStatus?.next ? `<span class="badge">${icon('check')}Set as a system alarm</span>` : ''}`
    : `<div class="label">No alarm set</div><div class="time">--:--</div><div class="sub">Add an alarm and choose how you'll prove you're up.</div>`;
  renderSetupCheck();
  const list = $('#alarm-list');
  list.innerHTML = alarms.slice().sort((a, b) => a.time.localeCompare(b.time)).map(a => `
    <li class="alarm ${a.enabled ? '' : 'off'}" data-id="${a.id}">
      <div class="t">${esc(a.time)}</div>
      <div class="meta">
        <div>${esc(a.label || 'Alarm')}</div>
        <div class="muted small">${daysText(a.days)} · ${a.steps.map(st => icon(STEP_INFO[st.type].ico)).join(' ') || 'no steps'}</div>
      </div>
      <label class="switch"><input type="checkbox" data-toggle="${a.id}" ${a.enabled ? 'checked' : ''}><span></span></label>
    </li>`).join('');
  $('#empty').hidden = alarms.length > 0;
}
$('#alarm-list').addEventListener('click', e => {
  if (e.target.closest('.switch')) return;
  const li = e.target.closest('.alarm'); const a = li && alarms.find(x => x.id === li.dataset.id);
  if (a) openEditor(a);
});
$('#alarm-list').addEventListener('change', e => {
  const id = e.target.dataset.toggle; if (!id) return;
  const a = alarms.find(x => x.id === id); if (!a) return;
  a.enabled = e.target.checked; save(KEY.alarms, alarms); renderHome();
});

// Android only: show anything that would stop alarms from ringing, with a button to fix it.
function renderSetupCheck() {
  const box = $('#setup-check');
  if (!NATIVE || !nativeStatus) { box.hidden = true; return; }
  const st = nativeStatus, items = [];
  if (!st.notifications) items.push(['notifications', 'Notifications are off, so alarms can\'t show.', 'Turn on']);
  if (!st.exact) items.push(['exact', 'Exact alarms aren\'t allowed, so alarms may ring late.', 'Allow']);
  if (!st.fullScreen) items.push(['fullscreen', 'Full-screen alarms are off, so the alarm can\'t open over the lock screen.', 'Allow']);
  if (!st.battery && st.aggressiveOem) items.push(['battery', `On ${esc(st.manufacturer)} phones, battery saving can block alarms. Set GoalStack to "No restrictions" / allow Autostart.`, 'Open']);
  box.hidden = !items.length;
  box.innerHTML = items.length ? `<h2>${icon('triangle-alert')}Fix before your next alarm</h2>` + items.map(([k, text, btn]) => `
    <div class="setup-item"><span>${text}</span><button class="btn small primary" data-fix="${k}">${btn}</button></div>`).join('') : '';
}
$('#setup-check').addEventListener('click', e => {
  const k = e.target.dataset.fix; if (k) nativeCall('fix', k);
});
$('#btn-add').onclick = () => openEditor(null);
$('#btn-settings').onclick = () => { renderSettings(); show('settings'); };

// ---------- Editor ----------
let draft = null;
function openEditor(a) {
  draft = a ? JSON.parse(JSON.stringify(a)) : { id: uid(), time: '07:00', label: '', days: [1, 2, 3, 4, 5], enabled: true, backup: false, sound: { ...DEFAULT_SOUND }, steps: [] };
  $('#edit-title').textContent = a ? 'Edit alarm' : 'New alarm';
  $('#f-time').value = draft.time; $('#f-label').value = draft.label; $('#f-backup').checked = !!draft.backup;
  $('#btn-delete').hidden = !a;
  renderDays(); renderSteps(); renderSound(); show('edit');
}
function renderSound() { $('#f-sound-name').textContent = (draft.sound?.name || DEFAULT_SOUND.name); }
$('#f-sound').onclick = () => openSoundPicker(draft.sound, snd => { draft.sound = snd; renderSound(); });

// ---------- Sound picker ----------
let nativeSoundCallback = null;
window.proofNativeSoundPicked = json => {
  let snd = null; try { snd = json ? cleanSound(JSON.parse(json)) : null; } catch {}
  const cb = nativeSoundCallback; nativeSoundCallback = null;
  if (snd && snd.kind !== 'builtin' && cb) cb(snd);
};
async function openSoundPicker(current, onPick) {
  const pick = snd => { soundPreview.stop(); onPick(snd); closeModal(); toast(`Sound: ${snd.name}`); };
  const row = (snd, extra = '') => `
    <div class="sound-row ${current && JSON.stringify(cleanSound(current)) === JSON.stringify(snd) ? 'on' : ''}">
      <button class="icon-btn" data-play='${esc(JSON.stringify(snd))}' aria-label="Preview">▶</button>
      <span>${esc(snd.name)}</span>${extra}
      <button class="btn small" data-pick='${esc(JSON.stringify(snd))}'>Use</button>
    </div>`;
  let mine = '';
  if (NATIVE) {
    if (current && (current.kind === 'system' || current.kind === 'file')) mine = row(cleanSound(current));
    mine += `<div class="edit-actions" style="margin-top:4px">
      <button class="btn" id="m-native-system">Phone ringtones</button>
      <button class="btn" id="m-native-file">Song or audio file</button></div>`;
  } else {
    let list = [];
    try { list = await soundDB.list(); } catch {}
    mine = list.map(r => row({ kind: 'local', key: r.key, name: r.name }, `<button class="icon-btn" data-del="${esc(r.key)}" aria-label="Delete">${icon('trash-2')}</button>`)).join('');
    mine += `<label class="btn" style="margin-top:4px">Import a song or ringtone<input type="file" id="m-import" accept="audio/*" hidden></label>`;
  }
  const body = openModal(`
    <h2>Alarm sound</h2>
    <div class="muted small">Built in</div>
    ${Object.entries(BUILTIN_SOUNDS).map(([id, name]) => row({ kind: 'builtin', id, name })).join('')}
    <div class="muted small" style="margin-top:8px">Your sounds</div>
    ${mine}
    <button class="btn ghost" id="m-cancel">Close</button>`);
  $('#m-cancel').onclick = closeModal;
  body.addEventListener('click', async e => {
    const play = e.target.closest('[data-play]'), use = e.target.closest('[data-pick]'), del = e.target.closest('[data-del]');
    if (play) soundPreview.play(cleanSound(JSON.parse(play.dataset.play)));
    if (use) pick(cleanSound(JSON.parse(use.dataset.pick)));
    if (del) { await soundDB.del(del.dataset.del).catch(() => {}); closeModal(); openSoundPicker(current, onPick); }
  });
  const nat = kind => () => { nativeSoundCallback = snd => { onPick(snd); closeModal(); toast(`Sound: ${snd.name}`); }; nativeCall('pickSound', kind); };
  if ($('#m-native-system')) $('#m-native-system').onclick = nat('system');
  if ($('#m-native-file')) $('#m-native-file').onclick = nat('file');
  const imp = $('#m-import');
  if (imp) imp.onchange = async () => {
    const f = imp.files[0]; if (!f) return;
    if (!f.type.startsWith('audio/')) return toast('Please choose an audio file.');
    if (f.size > 20 * 1024 * 1024) return toast('That file is too big (max 20 MB).');
    const test = new Audio(URL.createObjectURL(f));
    const playable = await new Promise(r => { test.oncanplay = () => r(true); test.onerror = () => r(false); setTimeout(() => r(false), 5000); });
    URL.revokeObjectURL(test.src);
    if (!playable) return toast("This phone can't play that file.");
    const key = uid(), name = cleanText(f.name.replace(/\.[^.]+$/, ''), 80) || 'Custom sound';
    try { await soundDB.put(key, { key, name, blob: f }); } catch { return toast('Could not save the sound.'); }
    pick({ kind: 'local', key, name });
  };
}
function renderDays() {
  $('#f-days').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" data-day="${d}" class="${draft.days.includes(d) ? 'on' : ''}" aria-label="${DAY_LONG[d]}">${DAY[d]}</button>`).join('');
}
$('#f-days').addEventListener('click', e => {
  const b = e.target.closest('[data-day]'); if (!b) return;
  const d = +b.dataset.day; draft.days = draft.days.includes(d) ? draft.days.filter(x => x !== d) : [...draft.days, d]; renderDays();
});
function stepSummary(st) {
  if (st.type === 'qr') return `${esc(st.label || 'Code')} <small>Scan this code</small>`;
  if (st.type === 'photo') return `${esc(st.label || 'Place')} <small>Match your reference photo</small>`;
  if (st.type === 'walk') return `${st.count} steps <small>Walk around</small>`;
  if (st.type === 'blink') return `Blink ${st.count} times <small>Front camera</small>`;
  if (st.type === 'smile') return `Smile for ${st.secs}s <small>Front camera</small>`;
  if (st.type === 'gesture') return `${st.count} gestures <small>${st.pool.map(g => GESTURES[g].emoji).join(' ')} in random order</small>`;
  if (st.type === 'fingers') return `Show fingers ${st.count}× <small>Random number each time</small>`;
  if (st.type === 'shake') return `Shake ${st.count} times <small>Shake hard</small>`;
  if (st.type === 'type') return `Type a sentence <small>${st.phrase ? '“' + esc(st.phrase) + '”' : 'Random sentence'}</small>`;
  return `${st.count} problems <small>${esc(st.level)} math</small>`;
}
function renderSteps() {
  $('#step-list').innerHTML = draft.steps.map((st, i) => `
    <li class="step">
      ${st.type === 'photo' && st.thumb ? `<img src="${st.thumb}" alt="">` : `<span class="ico-box">${icon(STEP_INFO[st.type].ico)}</span>`}
      <div class="body">${stepSummary(st)}</div>
      <div class="ctl">
        <button data-up="${i}" aria-label="Move up">↑</button>
        <button data-del="${i}" aria-label="Remove">${icon('x')}</button>
      </div>
    </li>`).join('') || '<li class="muted small">Add at least one step. Tip: put a code in another room so you have to get out of bed.</li>';
}
$('#step-list').addEventListener('click', e => {
  const up = e.target.dataset.up, del = e.target.dataset.del;
  if (up !== undefined && +up > 0) { const i = +up; [draft.steps[i - 1], draft.steps[i]] = [draft.steps[i], draft.steps[i - 1]]; }
  if (del !== undefined) draft.steps.splice(+del, 1);
  renderSteps();
});
document.querySelector('.add-steps').addEventListener('click', e => {
  const t = e.target.closest('[data-add]')?.dataset.add; if (!t) return;
  ({ qr: setupQr, photo: setupPhoto, walk: setupWalk, math: setupMath, blink: setupBlink, smile: setupSmile, gesture: setupGesture, fingers: setupFingers, shake: setupShake, type: setupType })[t]();
});
function readDraftFields() {
  const t = $('#f-time').value;
  draft.time = isTime(t) ? t : '07:00'; draft.label = cleanText($('#f-label').value.trim(), 40); draft.backup = $('#f-backup').checked;
}
$('#btn-edit-back').onclick = () => { renderHome(); show('home'); };
$('#btn-save').onclick = () => {
  readDraftFields();
  if (!draft.steps.length) return toast('Add at least one step.');
  draft.enabled = true;
  const clean = cleanAlarm(draft);
  if (!clean) return toast('Some steps are not set up correctly. Remove and add them again.');
  const i = alarms.findIndex(a => a.id === clean.id);
  if (i >= 0) alarms[i] = clean; else alarms.push(clean);
  if (save(KEY.alarms, alarms)) {
    renderHome(); show('home');
    const n = nextOccurrence(clean);
    const warn = NATIVE && nativeStatus && (!nativeStatus.notifications || !nativeStatus.fullScreen || !nativeStatus.exact);
    toast(n ? `Alarm set for ${DAY_LONG[n.getDay()]} ${hhmm(n)}.` + (warn ? ' Fix the warnings above so it can ring.' : '') : 'Saved.');
  }
};
$('#btn-delete').onclick = () => {
  alarms = alarms.filter(a => a.id !== draft.id); save(KEY.alarms, alarms); renderHome(); show('home'); toast('Alarm deleted.');
};
$('#btn-test').onclick = () => {
  readDraftFields();
  if (!draft.steps.length) return toast('Add at least one step first.');
  ring(JSON.parse(JSON.stringify(draft)), { test: true });
};

// Step setup sheets
function setupQr() {
  const body = openModal(`
    <h2>Scan a code</h2>
    <p class="muted small">Stick a code somewhere away from your bed (bathroom mirror, kitchen). You can print one here, or use any existing QR code or barcode, like the one on your toothpaste.</p>
    <label class="field"><span>Where is it?</span><input type="text" id="m-label" placeholder="Bathroom mirror" maxlength="40"></label>
    <div class="edit-actions" style="margin-top:0">
      <button class="btn" id="m-gen">Create printable code</button>
      <button class="btn primary" id="m-scan">Scan existing code</button>
    </div>
    <div id="m-area"></div>
    <button class="btn ghost" id="m-cancel">Cancel</button>`);
  const label = () => $('#m-label').value.trim() || 'Code';
  $('#m-cancel').onclick = closeModal;
  $('#m-gen').onclick = () => {
    const code = 'PROOF-' + uid().toUpperCase();
    const qr = qrcode(0, 'M'); qr.addData(code); qr.make();
    $('#m-area').innerHTML = `
      <div class="qr-print"><img src="${qr.createDataURL(8, 16)}" alt="QR code"></div>
      <p class="muted small center">Print it, or save the picture and print later. Then stick it up.</p>
      <div class="edit-actions" style="margin-top:0">
        <button class="btn" id="m-save">Save image</button>
        <button class="btn" id="m-print">Print</button>
        <button class="btn primary" id="m-use">Use this code</button>
      </div>`;
    $('#m-print').onclick = () => (NATIVE ? nativeCall('print') : window.print());
    $('#m-save').onclick = () => saveFile('riseproof-code.png', 'image/png', qr.createDataURL(10, 20).split(',')[1]);
    $('#m-use').onclick = () => { draft.steps.push({ type: 'qr', code, label: label() }); closeModal(); renderSteps(); };
  };
  $('#m-scan').onclick = async () => {
    $('#m-area').innerHTML = `<div class="cam"><video></video><div class="frame"></div></div><p class="hint muted center" id="m-hint">Point the camera at the code.</p>`;
    const video = $('#m-area video');
    try { await startCamera(video); } catch (err) { $('#m-hint').textContent = cameraError(err); return; }
    const loop = async () => {
      if (!camStream || $('#modal').hidden) return;
      const code = await scanFrame(video);
      if (code) { draft.steps.push({ type: 'qr', code, label: label() }); closeModal(); renderSteps(); toast('Code saved.'); return; }
      setTimeout(loop, 200);
    };
    loop();
  };
}
function setupPhoto() {
  const body = openModal(`
    <h2>Photo of a place</h2>
    <p class="muted small">Take a reference photo of something that's only in one spot, like your sink or the coffee machine. In the morning you'll need to point the camera at the same view. The photo stays on this phone.</p>
    <label class="field"><span>What is it?</span><input type="text" id="m-label" placeholder="Kitchen sink" maxlength="40"></label>
    <div class="cam"><video></video><div class="frame"></div></div>
    <p class="hint muted center small" id="m-hint">Tip: pick a spot with clear shapes and good light.</p>
    <div class="edit-actions" style="margin-top:0">
      <button class="btn ghost" id="m-cancel">Cancel</button>
      <button class="btn primary" id="m-snap" disabled>Take reference photo</button>
    </div>`);
  const video = $('video', body);
  $('#m-cancel').onclick = closeModal;
  startCamera(video).then(() => ($('#m-snap').disabled = false)).catch(err => ($('#m-hint').textContent = cameraError(err)));
  $('#m-snap').onclick = () => {
    const c = grab(video, 320);
    const step = { type: 'photo', label: $('#m-label').value.trim() || 'Place', feat: photoFeatures(c), thumb: c.toDataURL('image/jpeg', 0.6) };
    draft.steps.push(step); closeModal(); renderSteps(); toast('Reference photo saved.');
  };
}
function setupWalk() {
  openModal(`
    <h2>Walk steps</h2>
    <p class="muted small">Walk with your phone in your hand. The motion sensor counts your steps.</p>
    <label class="field"><span>Number of steps</span><input type="number" id="m-count" value="40" min="10" max="500"></label>
    <div class="edit-actions" style="margin-top:0"><button class="btn ghost" id="m-cancel">Cancel</button><button class="btn primary" id="m-ok">Add</button></div>`);
  $('#m-cancel').onclick = closeModal;
  $('#m-ok').onclick = () => { const n = Math.max(10, Math.min(500, +$('#m-count').value || 40)); draft.steps.push({ type: 'walk', count: n }); closeModal(); renderSteps(); };
}
function setupMath() {
  openModal(`
    <h2>Math</h2>
    <p class="muted small">Solve problems to wake your brain up. Works well as the last step.</p>
    <label class="field"><span>Problems</span><input type="number" id="m-count" value="3" min="1" max="10"></label>
    <label class="field"><span>Difficulty</span><select id="m-level"><option>easy</option><option selected>medium</option><option>hard</option></select></label>
    <div class="edit-actions" style="margin-top:0"><button class="btn ghost" id="m-cancel">Cancel</button><button class="btn primary" id="m-ok">Add</button></div>`);
  $('#m-cancel').onclick = closeModal;
  $('#m-ok').onclick = () => { draft.steps.push({ type: 'math', count: Math.max(1, Math.min(10, +$('#m-count').value || 3)), level: $('#m-level').value }); closeModal(); renderSteps(); };
}
// Generic "pick a number" sheet used by several step types.
function numberSheet({ title, text, label, value, min, max, extra = '' }, onAdd) {
  openModal(`
    <h2>${title}</h2>
    <p class="muted small">${text}</p>
    <label class="field"><span>${label}</span><input type="number" id="m-count" value="${value}" min="${min}" max="${max}"></label>
    ${extra}
    <div class="edit-actions" style="margin-top:0"><button class="btn ghost" id="m-cancel">Cancel</button><button class="btn primary" id="m-ok">Add</button></div>`);
  $('#m-cancel').onclick = closeModal;
  $('#m-ok').onclick = () => {
    const n = Math.max(min, Math.min(max, Math.round(+$('#m-count').value) || value));
    const step = onAdd(n); if (!step) return;
    draft.steps.push(step); closeModal(); renderSteps();
  };
}
function setupBlink() {
  numberSheet({ title: 'Blink', text: 'Look at the front camera and blink. It checks your eyes really close and open again, so you have to be awake and facing the phone.', label: 'Number of blinks', value: 5, min: 2, max: 30 },
    n => ({ type: 'blink', count: n }));
}
function setupSmile() {
  numberSheet({ title: 'Smile', text: 'Hold a big smile at the front camera. Science says it even helps your mood.', label: 'Seconds to hold', value: 3, min: 1, max: 15 },
    n => ({ type: 'smile', secs: n }));
}
function setupGesture() {
  const boxes = Object.entries(GESTURES).map(([k, g]) => `<label class="field check" style="margin:4px 0"><input type="checkbox" value="${k}" checked><span>${g.emoji} ${g.name}</span></label>`).join('');
  numberSheet({ title: 'Hand gestures', text: 'The app asks for gestures in a random order each morning, so you can\'t prepare. Choose which ones it can ask for.', label: 'How many gestures', value: 3, min: 1, max: 10, extra: `<div class="field"><span>Gestures</span><div id="m-gestures">${boxes}</div></div>` },
    n => {
      const pool = [...document.querySelectorAll('#m-gestures input:checked')].map(i => i.value);
      if (pool.length < 2) { toast('Pick at least 2 gestures.'); return null; }
      return { type: 'gesture', count: n, pool };
    });
}
function setupFingers() {
  numberSheet({ title: 'Show fingers', text: 'The app shows a random number from 1 to 5 and you hold up that many fingers to the front camera.', label: 'Rounds', value: 3, min: 1, max: 10 },
    n => ({ type: 'fingers', count: n }));
}
function setupShake() {
  numberSheet({ title: 'Shake phone', text: 'Shake your phone hard. Good for getting the blood moving.', label: 'Number of shakes', value: 30, min: 10, max: 200 },
    n => ({ type: 'shake', count: n }));
}
function setupType() {
  openModal(`
    <h2>⌨️ Type a sentence</h2>
    <p class="muted small">Type a sentence exactly. Pasting is blocked. Leave it empty to get a random sentence each morning.</p>
    <label class="field"><span>Your sentence (optional)</span><input type="text" id="m-phrase" maxlength="120" placeholder="${esc(PHRASES[0])}"></label>
    <div class="edit-actions" style="margin-top:0"><button class="btn ghost" id="m-cancel">Cancel</button><button class="btn primary" id="m-ok">Add</button></div>`);
  $('#m-cancel').onclick = closeModal;
  $('#m-ok').onclick = () => { draft.steps.push({ type: 'type', phrase: $('#m-phrase').value.trim() }); closeModal(); renderSteps(); };
}
function cameraError(err) {
  if (err?.name === 'NotAllowedError') return 'Camera permission was denied. Allow camera access for this site in your browser settings.';
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return 'The camera needs a secure (https) address.';
  return err?.message || 'Could not open the camera.';
}

// ---------- Night mode & scheduler ----------
function arm() {
  keepAwake(true);
  show('armed'); tickArmed();
}
function tickArmed() {
  $('#armed-clock').textContent = hhmm(new Date());
  const n = nextAlarm();
  $('#armed-next').textContent = n ? `${n.a.label || 'Alarm'} at ${hhmm(n.d)} (in ${untilText(n.d)})` : 'No alarms on. Exit and turn one on.';
}
$('#btn-arm').onclick = arm;
$('#btn-disarm').onclick = () => { keepAwake(false); renderHome(); show('home'); };

let ringingNow = false;
// Browser scheduler (and fallback if Android can't schedule): checks the window since the last tick,
// so a throttled or briefly frozen page still catches alarms instead of skipping a minute.
let lastTick = Date.now();
function schedulerTick() {
  const now = Date.now();
  if ($('#view-armed').classList.contains('active')) tickArmed();
  const since = Math.max(lastTick, now - 10 * 60000); // ring up to 10 minutes late, never older
  lastTick = now;
  if (ringingNow || nativeScheduling()) return;
  for (const a of alarms) {
    const occ = nextOccurrence(a, new Date(since - 1000));
    if (!occ || occ.getTime() > now) continue;
    const key = `${a.id}@${occ.getTime()}`;
    if (fired[key]) continue;
    fired[key] = 1;
    const keys = Object.keys(fired); if (keys.length > 200) keys.slice(0, keys.length - 200).forEach(k => delete fired[k]);
    save(KEY.fired, fired);
    if (!a.days.length) { a.enabled = false; save(KEY.alarms, alarms); }
    ring(a, {});
    return;
  }
  const due = pending.find(p => p.at <= now);
  if (due) {
    pending = pending.filter(p => p !== due); save(KEY.pending, pending);
    const a = alarms.find(x => x.id === due.alarmId);
    if (a && now - due.at < 30 * 60000) ring({ ...a, steps: [{ type: 'math', count: 1, level: 'easy' }], label: 'Are you still up?' }, { backupCheck: true });
  }
}
// ---------- Ringing / mission ----------
async function ring(alarm, opts) {
  ringingNow = true;
  nativeCall('ringing', true, opts.test ? '' : alarm.id, opts.test ? 'test' : opts.backupCheck ? 'backup' : 'alarm', JSON.stringify(cleanSound(alarm.sound)));
  closeModal();
  keepAwake(true);
  audio.start(cleanSound(alarm.sound));
  if (!NATIVE) vibrate(true);
  show('ring');
  const started = Date.now();
  const clock = setInterval(() => ($('#ring-clock').textContent = hhmm(new Date())), 1000);
  $('#ring-clock').textContent = hhmm(new Date());

  const abort = new AbortController();
  let lastProgress = 0;
  let ducked = false;
  const duck = setInterval(() => {
    const d = Date.now() - lastProgress < 12000; // quieter while you're actively doing a step
    if (d !== ducked) { ducked = d; audio.setVolume(d ? 0.25 : 1); }
  }, 500);
  const ctx = { signal: abort.signal, test: !!opts.test, progress: () => (lastProgress = Date.now()) };
  const emergency = setupEmergency(() => abort.abort());

  const steps = alarm.steps.slice();
  let result = 'won';
  try {
    for (let i = 0; i < steps.length; i++) {
      $('#ring-progress').innerHTML = steps.map((_, j) => `<i class="${j < i ? 'ok' : j === i ? 'cur' : ''}"></i>`).join('');
      await runStep(steps[i], ctx, i, steps.length);
    }
  } catch (e) {
    result = 'emergency';
  }
  clearInterval(clock); clearInterval(duck); emergency();
  stopCamera(); audio.stop(); vibrate(false);
  ringingNow = false;
  nativeCall('ringing', false, '', '', '');
  const secs = Math.round((Date.now() - started) / 1000);

  if (!opts.backupCheck || result === 'emergency') {
    history.unshift({ ts: Date.now(), label: alarm.label || 'Alarm', result: opts.test ? 'test' : result, secs });
    history = history.slice(0, 365); save(KEY.history, history);
  }
  if (result === 'won' && alarm.backup && !opts.test && !opts.backupCheck) {
    pending.push({ at: Date.now() + 10 * 60000, alarmId: alarm.id }); save(KEY.pending, pending);
  }

  if (!opts.test && !opts.backupCheck) nativeCall('routineDone'); // starts the protected first hour

  if (result === 'emergency') { keepAwake(false); renderHome(); show(opts.test ? 'edit' : 'home'); toast(opts.test ? 'Test stopped.' : 'Emergency stop used. Streak reset.'); return; }
  const s = stats();
  $('#done-text').textContent = opts.test ? `Test finished in ${secs}s. It worked!`
    : opts.backupCheck ? 'You passed the backup check. Have a great day.'
    : `Done in ${Math.floor(secs / 60)}m ${secs % 60}s. Streak: ${s.streak} day${s.streak === 1 ? '' : 's'}.` + (alarm.backup ? ' Backup check in 10 minutes, so stay up!' : '')
      + (NATIVE && focusRules.morningLock && focusRules.morningMins ? ` Short videos unlock at ${hhmm(new Date(Date.now() + focusRules.morningMins * 60000))}.` : '');
  show('done');
  keepAwake(false);
}
$('#btn-done').onclick = () => { renderHome(); show('home'); };

function setupEmergency(onFire) {
  const btn = $('#btn-emergency'), bar = $('i', btn);
  let t0 = 0, raf = 0;
  const reset = () => { t0 = 0; cancelAnimationFrame(raf); bar.style.width = '0'; };
  const frame = () => {
    const p = Math.min(1, (Date.now() - t0) / 3000); bar.style.width = p * 100 + '%';
    if (p >= 1) { reset(); onFire(); } else raf = requestAnimationFrame(frame);
  };
  btn.onpointerdown = e => { e.preventDefault(); t0 = Date.now(); raf = requestAnimationFrame(frame); };
  btn.onpointerup = btn.onpointerleave = btn.onpointercancel = reset;
  btn.oncontextmenu = e => e.preventDefault();
  return () => { reset(); btn.onpointerdown = null; };
}

function runStep(step, ctx, i, n) {
  const m = $('#mission');
  const head = `<p class="hint">Step ${i + 1} of ${n}</p>`;
  const skip = ctx.test ? '<button class="btn ghost" id="r-skip">Skip step (test only)</button>' : '';
  return new Promise((resolve, reject) => {
    const cleanups = [];
    const finish = ok => { cleanups.forEach(f => f()); stopCamera(); ok ? resolve() : reject(new Error('aborted')); };
    ctx.signal.addEventListener('abort', () => finish(false), { once: true });
    const wire = () => { const s = $('#r-skip'); if (s) s.onclick = () => finish(true); };

    if (step.type === 'math') {
      let solved = 0, answer = 0;
      const gen = () => {
        const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
        let q;
        if (step.level === 'easy') { const a = r(12, 89), b = r(12, 89); q = `${a} + ${b}`; answer = a + b; }
        else if (step.level === 'hard') { const a = r(12, 39), b = r(3, 9), c = r(12, 39), d = r(3, 9); q = `${a} × ${b} + ${c} × ${d}`; answer = a * b + c * d; }
        else { const a = r(12, 49), b = r(3, 9), c = r(10, 99); q = `${a} × ${b} + ${c}`; answer = a * b + c; }
        return q;
      };
      const render = () => {
        m.innerHTML = `${head}<h2>Solve ${step.count - solved} more</h2>
          <div class="problem">${gen()} = ?</div>
          <input class="answer" id="r-ans" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Answer">
          <button class="btn primary big" id="r-ok" style="margin-top:0">Check</button>${skip}`;
        wire();
        const inp = $('#r-ans'); inp.focus();
        inp.oninput = ctx.progress;
        const check = () => {
          if (+inp.value === answer && inp.value !== '') { solved++; ctx.progress(); solved >= step.count ? finish(true) : render(); }
          else { inp.classList.remove('wrong'); void inp.offsetWidth; inp.classList.add('wrong'); inp.value = ''; }
        };
        $('#r-ok').onclick = check;
        inp.onkeydown = e => { if (e.key === 'Enter') check(); };
      };
      render();
    }

    else if (step.type === 'qr') {
      m.innerHTML = `${head}<h2>Scan: ${esc(step.label)}</h2>
        <div class="cam"><video></video><div class="frame"></div></div>
        <p class="hint" id="r-hint">Go to your code and point the camera at it.</p>${skip}`;
      wire();
      const video = $('video', m); let alive = true; cleanups.push(() => (alive = false));
      startCamera(video).then(() => {
        const loop = async () => {
          if (!alive) return;
          const code = await scanFrame(video);
          if (!alive) return;
          if (code === step.code) return finish(true);
          if (code) { $('#r-hint').textContent = "That's a different code. Find the one you set up."; ctx.progress(); }
          setTimeout(loop, 200);
        };
        loop();
      }).catch(err => ($('#r-hint').textContent = cameraError(err)));
    }

    else if (step.type === 'photo') {
      const need = settings.strict;
      m.innerHTML = `${head}<h2>Show me: ${esc(step.label)}</h2>
        <div class="cam"><video></video><img class="ghost" src="${step.thumb}" alt=""></div>
        <div class="meter"><i id="r-meter"></i></div>
        <p class="hint" id="r-hint">Line up the camera with the faded reference picture.</p>${skip}`;
      wire();
      const video = $('video', m); let alive = true, hold = 0; cleanups.push(() => (alive = false));
      startCamera(video).then(() => {
        const loop = () => {
          if (!alive) return;
          const score = photoSimilarity(photoFeatures(grab(video, 128)), step.feat);
          const pct = Math.min(1, score / need); const bar = $('#r-meter');
          bar.style.width = pct * 100 + '%'; bar.classList.toggle('ok', score >= need);
          if (score > need * 0.7) ctx.progress();
          hold = score >= need ? hold + 1 : 0;
          $('#r-hint').textContent = score >= need ? 'Match! Hold still…' : score > need * 0.8 ? 'Almost, adjust the angle a little.' : 'Line up the camera with the faded reference picture.';
          if (hold >= 5) return finish(true); // ~1.25s of steady match
          setTimeout(loop, 250);
        };
        loop();
      }).catch(err => ($('#r-hint').textContent = cameraError(err)));
    }

    else if (step.type === 'walk') {
      let count = 0;
      m.innerHTML = `${head}<h2>Walk ${step.count} steps</h2>
        <div class="bigcount" id="r-count">0</div>
        <div class="meter"><i id="r-meter"></i></div>
        <p class="hint" id="r-hint">Hold your phone and walk around.</p>
        <div id="r-perm"></div>${skip}`;
      wire();
      // Simple peak-detecting pedometer on acceleration magnitude.
      let fast = 9.8, slow = 9.8, armed = true, last = 0, gotEvent = false;
      const onMotion = e => {
        const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
        gotEvent = true;
        const mag = Math.hypot(a.x, a.y, a.z);
        fast += 0.35 * (mag - fast); slow += 0.02 * (mag - slow);
        const now = Date.now();
        if (armed && fast > slow + 1.3 && now - last > 300) {
          armed = false; last = now; count++; ctx.progress();
          $('#r-count').textContent = count;
          $('#r-meter').style.width = Math.min(100, (count / step.count) * 100) + '%';
          if (count >= step.count) finish(true);
        } else if (!armed && fast < slow + 0.3) armed = true;
      };
      const begin = () => { window.addEventListener('devicemotion', onMotion); cleanups.push(() => window.removeEventListener('devicemotion', onMotion)); };
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        $('#r-perm').innerHTML = '<button class="btn primary big" style="margin-top:0" id="r-allow">Start counting</button>';
        $('#r-allow').onclick = async () => {
          try { if (await DeviceMotionEvent.requestPermission() === 'granted') { $('#r-perm').innerHTML = ''; begin(); } } catch { $('#r-hint').textContent = 'Motion access was denied.'; }
        };
      } else begin();
      const t = setTimeout(() => { if (!gotEvent && $('#r-hint')) $('#r-hint').textContent = 'No motion sensor found on this device.'; }, 4000);
      cleanups.push(() => clearTimeout(t));
    }

    else if (step.type === 'shake') {
      let count = 0, last = 0;
      m.innerHTML = `${head}<h2>Shake ${step.count} times</h2>
        <div class="bigcount" id="r-count">0</div>
        <div class="meter"><i id="r-meter"></i></div>
        <p class="hint" id="r-hint">Shake your phone hard.</p><div id="r-perm"></div>${skip}`;
      wire();
      const onMotion = e => {
        const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
        const now = Date.now();
        if (Math.hypot(a.x, a.y, a.z) > 22 && now - last > 180) {
          last = now; count++; ctx.progress();
          $('#r-count').textContent = count;
          $('#r-meter').style.width = Math.min(100, (count / step.count) * 100) + '%';
          if (count >= step.count) finish(true);
        }
      };
      const begin = () => { window.addEventListener('devicemotion', onMotion); cleanups.push(() => window.removeEventListener('devicemotion', onMotion)); };
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        $('#r-perm').innerHTML = '<button class="btn primary big" style="margin-top:0" id="r-allow">Start</button>';
        $('#r-allow').onclick = async () => { try { if (await DeviceMotionEvent.requestPermission() === 'granted') { $('#r-perm').innerHTML = ''; begin(); } } catch {} };
      } else begin();
    }

    else if (step.type === 'type') {
      const phrase = step.phrase || PHRASES[Math.floor(Math.random() * PHRASES.length)];
      const norm = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
      m.innerHTML = `${head}<h2>Type this</h2>
        <div class="problem" style="font-size:1.4rem">“${esc(phrase)}”</div>
        <input class="answer" id="r-ans" style="font-size:1.2rem" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Type the sentence">
        <p class="hint" id="r-hint">No copy and paste.</p>${skip}`;
      wire();
      const inp = $('#r-ans'); inp.focus();
      inp.onpaste = inp.ondrop = e => { e.preventDefault(); $('#r-hint').textContent = 'Nice try. Type it out!'; };
      inp.oninput = () => { ctx.progress(); if (norm(inp.value) === norm(phrase)) finish(true); };
    }

    else if (['blink', 'smile', 'gesture', 'fingers'].includes(step.type)) {
      const kind = step.type === 'blink' || step.type === 'smile' ? 'face' : 'hand';
      m.innerHTML = `${head}<h2 id="r-title"></h2>
        <div class="cam"><video class="mirror"></video><div class="target" id="r-target"></div></div>
        <div class="meter"><i id="r-meter"></i></div>
        <p class="hint" id="r-hint">Loading on-device detection…</p>${skip}`;
      wire();
      const video = $('video', m), title = $('#r-title'), hint = $('#r-hint'), target = $('#r-target'), meter = $('#r-meter');
      let stopLoop = null; cleanups.push(() => stopLoop && stopLoop());
      const setMeter = p => (meter.style.width = Math.min(100, p * 100) + '%');

      // Per-step state machines. Each gets a detection result per frame.
      let onFrame;
      if (step.type === 'blink') {
        let n = 0, closed = false;
        title.textContent = `Blink ${step.count} times`;
        onFrame = r => {
          if (!r.faceLandmarks?.length) { hint.textContent = 'Show your face to the camera.'; return; }
          const s = (blend(r, 'eyeBlinkLeft') + blend(r, 'eyeBlinkRight')) / 2;
          if (!closed && s > 0.5) closed = true;
          else if (closed && s < 0.25) { closed = false; n++; ctx.progress(); }
          target.textContent = n; setMeter(n / step.count);
          hint.textContent = 'Blink slowly and fully.';
          if (n >= step.count) finish(true);
        };
      } else if (step.type === 'smile') {
        let since = 0;
        title.textContent = `Smile for ${step.secs} seconds`;
        onFrame = r => {
          if (!r.faceLandmarks?.length) { since = 0; hint.textContent = 'Show your face to the camera.'; setMeter(0); return; }
          const s = (blend(r, 'mouthSmileLeft') + blend(r, 'mouthSmileRight')) / 2;
          const now = performance.now();
          if (s > 0.55) { since ||= now; ctx.progress(); } else since = 0;
          const held = since ? (now - since) / 1000 : 0;
          target.textContent = s > 0.55 ? '😁' : '😐'; setMeter(held / step.secs);
          hint.textContent = s > 0.55 ? 'Keep smiling!' : 'Bigger smile!';
          if (held >= step.secs) finish(true);
        };
      } else {
        const rounds = step.type === 'gesture' ? shuffleSeq(step.pool, step.count) : shuffleSeq([1, 2, 3, 4, 5], step.count);
        let idx = 0, since = 0;
        const label = v => step.type === 'gesture' ? `${GESTURES[v].emoji}` : String(v);
        const show = () => {
          title.textContent = step.type === 'gesture' ? `Show: ${GESTURES[rounds[idx]].name}` : `Hold up ${rounds[idx]} finger${rounds[idx] > 1 ? 's' : ''}`;
          target.textContent = label(rounds[idx]); setMeter(idx / rounds.length);
        };
        show();
        onFrame = r => {
          const now = performance.now();
          let seen = null;
          if (r.landmarks?.length) {
            if (step.type === 'gesture') { const g = r.gestures?.[0]?.[0]; if (g && g.score > 0.55) seen = g.categoryName; }
            else seen = countFingers(r.landmarks[0]);
          }
          if (seen === rounds[idx]) { since ||= now; ctx.progress(); } else since = 0;
          hint.textContent = !r.landmarks?.length ? 'Show your hand to the camera.' : seen === rounds[idx] ? 'Hold it…' : step.type === 'fingers' && seen !== null ? `I see ${seen}.` : 'Not quite.';
          if (since && now - since > 600) {
            idx++; since = 0;
            if (idx >= rounds.length) return finish(true);
            show();
          }
        };
      }

      Promise.all([startCamera(video, 'user'), getModel(kind)]).then(([, model]) => {
        if (ctx.signal.aborted || !camStream) return;
        hint.textContent = '';
        stopLoop = detectLoop(video, model, kind, onFrame);
      }).catch(err => {
        hint.textContent = err?.name ? cameraError(err) : 'Could not load detection on this device.';
        if (!ctx.test) $('#mission').insertAdjacentHTML('beforeend', '<button class="btn" id="r-fallback">Detection not working? Solve math instead</button>');
        const fb = $('#r-fallback'); if (fb) fb.onclick = () => { cleanups.forEach(f => f()); stopCamera(); runStep({ type: 'math', count: 3, level: 'medium' }, ctx, i, n).then(resolve, reject); };
      });
    }
  });
}

// ---------- Settings ----------
function renderSettings() {
  $('#s-strict').value = settings.strict; strictLabel();
  $('#history').innerHTML = history.slice(0, 60).map(h => {
    const d = new Date(h.ts);
    const r = h.result === 'won' ? 'Won' : h.result === 'test' ? 'Test' : 'Emergency stop';
    return `<li><span>${DAY_LONG[d.getDay()]} ${dateKey(d)} ${hhmm(d)}<br><small class="muted">${esc(h.label)} · ${Math.floor(h.secs / 60)}m ${h.secs % 60}s</small></span><span>${r}</span></li>`;
  }).join('') || '<li class="muted">Nothing yet.</li>';
  $('#s-version').textContent = 'GoalStack version ' + (nativeCall('version') || '1.0 (web)');
  renderAppearance();
}
function renderAppearance() {
  const look = getLook();
  $('#s-backdrops').innerHTML = BACKDROPS.map(b => `<button class="swatch ${b.id === look.backdrop ? 'on' : ''}" data-backdrop="${b.id}">
    <i class="sw" style="background:linear-gradient(135deg, ${b.sw[0]} 0%, ${b.sw[1]} 60%, ${b.sw[2]} 140%)"></i><span>${b.name}</span></button>`).join('');
  $('#s-accents').innerHTML = ACCENTS.map(a => `<button class="accent-dot ${a.id === look.accent ? 'on' : ''}" data-accent="${a.id}" aria-label="${a.name}" title="${a.name}" style="background:linear-gradient(180deg, ${a.c2}, ${a.c})"></button>`).join('');
}
$('#s-backdrops').addEventListener('click', e => { const b = e.target.closest('[data-backdrop]'); if (b) { setLook({ backdrop: b.dataset.backdrop }); renderAppearance(); nativeCall('lookChanged', JSON.stringify(getLook())); } });
$('#s-accents').addEventListener('click', e => { const b = e.target.closest('[data-accent]'); if (b) { setLook({ accent: b.dataset.accent }); renderAppearance(); nativeCall('lookChanged', JSON.stringify(getLook())); } });
function strictLabel() {
  const v = +settings.strict;
  $('#s-strict-label').textContent = v < 0.55 ? 'Relaxed: easier to pass, easier to cheat.' : v > 0.72 ? 'Strict: you need almost the exact same view.' : 'Balanced.';
}
$('#s-strict').oninput = e => { settings = cleanSettings({ strict: e.target.value }); save(KEY.settings, settings); strictLabel(); };
$('#btn-settings-back').onclick = () => { renderHome(); show('home'); };
$('#btn-export').onclick = () => {
  const json = JSON.stringify({ app: 'proof-alarm', v: 2, alarms, settings, history, focus: focusRules }, null, 1);
  saveFile(`focusup-backup-${dateKey(new Date())}.json`, 'application/json', btoa(unescape(encodeURIComponent(json))));
};
function saveFile(name, mime, base64) {
  if (NATIVE) { toast(nativeCall('saveFile', name, mime, base64) ? 'Saved to Downloads.' : 'Could not save the file.'); return; }
  const a = document.createElement('a'); a.href = `data:${mime};base64,${base64}`; a.download = name; a.click();
}
$('#f-import').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 10 * 1024 * 1024) return toast('That file is too big to be a backup.');
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'proof-alarm' || !Array.isArray(d.alarms)) throw 0;
    const imported = d.alarms.slice(0, 50).map(cleanAlarm).filter(Boolean);
    alarms = imported; settings = cleanSettings(d.settings); history = cleanHistory(d.history);
    if (d.focus) { focusRules = cleanFocus(d.focus); save(KEY.focus, focusRules); syncFocus(); }
    save(KEY.alarms, alarms); save(KEY.settings, settings); save(KEY.history, history);
    renderSettings(); toast(`Backup restored (${imported.length} alarm${imported.length === 1 ? '' : 's'}).`);
  } catch { toast('That file is not a GoalStack backup.'); }
};
$('#btn-wipe').onclick = () => {
  openModal(`<h2>Delete all data?</h2><p class="muted">This removes every alarm, reference photo, imported sound, reel count and your history from this phone. It can't be undone.</p>
    <div class="edit-actions" style="margin-top:0"><button class="btn ghost" id="m-cancel">Cancel</button><button class="btn danger" id="m-yes">Delete everything</button></div>`);
  $('#m-cancel').onclick = closeModal;
  $('#m-yes').onclick = async () => {
    Object.values(KEY).forEach(k => { try { localStorage.removeItem(k); } catch {} });
    try { (await soundDB.list()).forEach(r => soundDB.del(r.key)); } catch {}
    alarms = []; history = []; fired = {}; pending = []; settings = cleanSettings({});
    nativeCall('focusWipe'); focusRules = cleanFocus({}); syncFocus();
    syncNative(); closeModal(); renderHome(); show('home'); toast('All data deleted.');
  };
};
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

// ---------- Focus: short-video counter, limits and blocking (counting runs in the Android app) ----------
const APP_NAMES = { ig: 'Instagram Reels', yt: 'YouTube Shorts', tt: 'TikTok' };
const APP_SHORT = { ig: 'IG', yt: 'YT', tt: 'TT' };
const EARN_STEPS = {
  walk: { step: { type: 'walk', count: 80 }, text: 'walk 80 steps' },
  shake: { step: { type: 'shake', count: 40 }, text: 'shake 40 times' },
  math: { step: { type: 'math', count: 3, level: 'medium' }, text: 'solve 3 math problems' },
  blink: { step: { type: 'blink', count: 8 }, text: 'blink 8 times' },
};
const EARNABLE = ['budget', 'morning', 'winddown']; // a focus session or an unfinished routine can't be bought off
function cleanFocus(x) {
  x = x && typeof x === 'object' ? x : {};
  const pick = (v, list, d) => (list.includes(Number(v)) ? Number(v) : d);
  const apps = x.apps && typeof x.apps === 'object' ? x.apps : {};
  return {
    budget: clampInt(x.budget ?? 30, 0, 100, 30),
    blockOver: x.blockOver !== false,
    apps: { ig: apps.ig !== false, yt: apps.yt !== false, tt: apps.tt !== false },
    morningLock: x.morningLock !== false,
    morningMins: pick(x.morningMins ?? 60, [0, 30, 60, 90, 120], 60),
    windDown: !!x.windDown,
    windMins: pick(x.windMins ?? 60, [30, 60, 90, 120], 60),
    earnStep: EARN_STEPS[x.earnStep] ? x.earnStep : 'walk',
    earnMins: pick(x.earnMins ?? 10, [5, 10, 15], 10),
    earnMax: pick(x.earnMax ?? 3, [0, 1, 2, 3, 5], 3),
    earnFocus: x.earnFocus !== false,
    focusEvery: pick(x.focusEvery ?? 25, [15, 25, 30, 45, 60], 25),
    focusReels: pick(x.focusReels ?? 5, [3, 5, 10], 5),
    focusMax: pick(x.focusMax ?? 20, [10, 20, 30, 50], 20),
  };
}
let focusRules = cleanFocus(load(KEY.focus, {}));
function syncFocus() { nativeCall('focusRules', JSON.stringify(focusRules)); }
function focusReport() {
  if (!NATIVE) return null;
  try { return JSON.parse(nativeCall('focusReport') || 'null'); } catch { return null; }
}
const agoText = ts => {
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
function dialSvg(count, budget) {
  const C = 2 * Math.PI * 42, arc = C * 0.75;
  const frac = budget > 0 ? Math.min(1, count / budget) : Math.min(1, count / 100);
  const col = budget <= 0 ? '#7aa7ff' : frac >= 1 ? 'var(--danger)' : frac >= 0.7 ? 'var(--accent)' : 'var(--ok)';
  return `<svg class="dial" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="42" fill="none" stroke="var(--line)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${arc} ${C}" transform="rotate(135 50 50)"/>
    ${frac > 0 ? `<circle cx="50" cy="50" r="42" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${Math.max(2, arc * frac)} ${C}" transform="rotate(135 50 50)"/>` : ''}
    <text x="50" y="52" text-anchor="middle" class="dial-n">${count}</text>
    <text x="50" y="68" text-anchor="middle" class="dial-s">${budget > 0 ? 'of ' + budget : 'reels'}</text></svg>`;
}
function lockLine(lock, withIcon = true) {
  if (!lock) return '';
  return `${withIcon ? icon('lock') + ' ' : ''}${esc(lock.text)}${lock.until ? ` Unlocks at ${hhmm(new Date(lock.until))}.` : lock.reason === 'budget' ? ' Resets at 4 am.' : ''}`;
}
function canEarn(r) {
  return !!(r && r.lock && EARNABLE.includes(r.lock.reason) && (r.earned || 0) < focusRules.earnMax);
}
function renderFocusCard() {
  const box = $('#focus-card');
  if (!NATIVE) {
    box.innerHTML = `<div class="fc-title">${icon('clapperboard')}Reel counter</div>
      <p class="muted small">Counting and blocking Instagram Reels, YouTube Shorts and TikTok works in the GoalStack Android app.</p>`;
    $('#stat-under').textContent = '–';
    return;
  }
  const r = focusReport() || {}, t = r.today || {}, budget = focusRules.budget > 0 && Number.isFinite(r.budgetToday) ? r.budgetToday : focusRules.budget, total = t.total || 0;
  const days = Array.isArray(r.days) ? r.days : [];
  $('#stat-under').textContent = budget > 0 && days.length ? `${days.filter(d => d.total <= budget).length}/7` : '–';
  const max = Math.max(1, budget, ...days.map(d => d.total));
  const now = Date.now();
  let status, actions = '';
  const on = r.mode === 'reels' || r.mode === 'time';
  if (!on) {
    status = '<span class="warn">Counting and blocking are off.</span>';
    actions = '<button class="btn small primary" data-act="enable">Set up blocking</button>';
  } else if (r.mode === 'reels' && !r.serviceAlive) {
    status = '<span class="warn">The counter is on but not running. Turn it off and on again in Accessibility settings.</span>';
    actions = '<button class="btn small primary" data-act="a11y">Open settings</button>';
  } else if (r.lock) status = `<span class="warn">${lockLine(r.lock)}</span>`;
  else if (r.unlockUntil > now) status = `${icon('lock-open')} Earned time until ${hhmm(new Date(r.unlockUntil))}`;
  else status = budget > 0 ? `${Math.max(0, budget - total)} short videos left today` : 'No daily limit set';
  if (on && focusRules.earnFocus && focusRules.budget > 0) {
    const bonus = r.focusBonus || 0, next = r.focusToNext;
    status += `<div class="muted">${icon('target')} ${bonus ? `+${bonus} earned with ${r.focusMin || 0} min of focus. ` : ''}${next > 0 ? `Focus ${next} more min (phone or PC) for +${focusRules.focusReels}.` : bonus ? 'Most you can earn today.' : ''}</div>`;
  }
  if (on) {
    actions += r.focusUntil > now
      ? `<button class="btn small" data-act="unfocus">End focus (${hhmm(new Date(r.focusUntil))})</button>`
      : '<button class="btn small" data-act="focus">' + icon('target') + 'Focus 30 min</button>';
    if (canEarn(r)) actions += `<button class="btn small primary" data-act="earn">Earn ${focusRules.earnMins} min</button>`;
  }
  actions += '<button class="btn small ghost" data-act="sounds">Sounds</button>';
  if (on) actions += '<button class="btn small ghost" data-act="friend">With a friend</button>';
  actions += '<button class="btn small ghost" data-act="limits">Limits</button>';
  box.innerHTML = `
    <div class="fc-main">
      ${dialSvg(total, budget)}
      <div class="fc-info">
        <div class="fc-title">${r.mode === 'time' ? '≈ ' : ''}Short videos today</div>
        <div class="fc-apps">${['ig', 'yt', 'tt'].filter(a => focusRules.apps[a]).map(a => `<span>${APP_SHORT[a]} <b>${t[a] || 0}</b></span>`).join('')}</div>
        <div class="muted small">${Math.round((t.secs || 0) / 60)} min in ${r.mode === 'time' ? 'Instagram, YouTube and TikTok' : 'short-video feeds'}</div>
        <div class="fc-status small">${status}</div>
      </div>
    </div>
    ${days.length ? `<div class="week">${days.map((d, i) => `<div class="bar ${budget > 0 && d.total > budget ? 'over' : ''}" title="${esc(d.day)}: ${d.total}">
      <i style="height:${Math.round((d.total / max) * 100)}%"></i><small>${i === days.length - 1 ? 'Today' : DAY[new Date(d.day + 'T12:00').getDay()]}</small></div>`).join('')}
      ${budget > 0 ? `<div class="budget-line" style="bottom:calc(16px + ${Math.round((budget / max) * 44)}px)"></div>` : ''}</div>` : ''}
    <div class="fc-actions">${actions}</div>`;
}
$('#focus-card').addEventListener('click', e => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'enable') setupBlocking();
  else if (act === 'a11y') nativeCall('fix', 'accessibility');
  else if (act === 'focus') { nativeCall('focusFor', 30); toast('Focus on: short videos are locked for 30 minutes.'); renderFocusCard(); if (typeof noiseFocusStarted === 'function') noiseFocusStarted(); }
  else if (act === 'unfocus') { nativeCall('focusFor', 0); renderFocusCard(); if (typeof noiseFocusEnded === 'function') noiseFocusEnded(); }
  else if (act === 'friend') { if (typeof openFriendSheet === 'function') openFriendSheet(); }
  else if (act === 'sounds') { if (typeof openNoiseSheet === 'function') openNoiseSheet(); }
  else if (act === 'earn') earnTime();
  else if (act === 'limits') openFocusSettings();
});

// Google Play requires this plain-language disclosure (and a clear "I agree") before the Accessibility Service is turned on.
function counterDisclosure() {
  openModal(`<h2>Turn on the reel counter</h2>
    <p>GoalStack uses Android's <b>Accessibility Service</b> to count the short videos you watch and to close those feeds when your own limits say so.</p>
    <ul class="disc">
      <li>It only works inside <b>Instagram, YouTube and TikTok</b>. It receives nothing from any other app.</li>
      <li>It only checks whether the Reels / Shorts / TikTok player is on screen and when you swipe to the next video.</li>
      <li>It never reads or saves your messages, comments, names, searches or the videos themselves.</li>
      <li>Only daily numbers (how many videos, how many minutes) are saved, on this phone. GoalStack has no account and sends nothing anywhere.</li>
      <li>It closes a feed only when your budget, morning lock, wind-down or focus session says so. You can turn it off any time.</li>
    </ul>
    <p class="muted small">Next, tap <b>GoalStack reel counter</b> (it may be under "Installed apps" or "Downloaded apps") and turn it on.</p>
    <div class="edit-actions" style="margin-top:0"><button class="btn ghost" id="m-no">Not now</button><button class="btn primary" id="m-yes">I agree, open settings</button></div>
    <p class="muted small">Switch greyed out ("Restricted setting")? Android does this for apps installed from an APK file. Open App info, tap ⋮ (top right), choose <b>Allow restricted settings</b>, then try again.
    <button class="btn small" id="m-info">Open App info</button></p>`);
  $('#m-no').onclick = closeModal;
  $('#m-info').onclick = () => nativeCall('fix', 'appinfo');
  $('#m-yes').onclick = () => {
    try { localStorage.setItem('focus.consent', String(Date.now())); } catch {}
    closeModal(); nativeCall('fix', 'accessibility');
  };
}


// Simple mode needs no Accessibility Service, so the app installs normally. It locks whole apps.
function setupBlocking() {
  const r = focusReport() || {};
  const row = (ok, text, key) => `<div class="setup-item"><span>${ok ? icon('circle-check', 'ok-ico') : icon('circle')} ${text}</span>${ok ? '<span class="muted small">Done</span>' : `<button class="btn small primary" data-setup="${key}">Allow</button>`}</div>`;
  openModal(`<h2>Set up blocking</h2>
    <p class="muted small">GoalStack needs two Android permissions to see when Instagram, YouTube or TikTok is open and to cover it with a lock screen when your limits say so.</p>
    <div class="setup" style="margin-top:8px">
      ${row(r.usage, '<b>Usage access</b>: tells GoalStack which app is open (only its name, never what\'s on screen).', 'usage')}
      ${row(r.overlay, '<b>Display over other apps</b>: lets GoalStack show the lock screen on top.', 'overlay')}
    </div>
    <p class="muted small">Only minutes per app are saved, on this phone. Nothing is sent anywhere. In this mode the <b>whole app</b> is locked and reels are estimated from time spent.</p>
    ${r.hasCounter ? `<p class="muted small">For exact reel counts and blocking only Reels/Shorts (DMs keep working), use the reel counter instead. <button class="btn small" data-setup="counter">Reel counter</button></p>` : ''}
    <div class="edit-actions" style="margin-top:0"><button class="btn ghost" id="m-no">Close</button></div>`);
  $('#m-no').onclick = () => { closeModal(); renderHome(); };
  $('#modal-body').onclick = e => {
    const k = e.target.dataset.setup; if (!k) return;
    if (k === 'counter') return counterDisclosure();
    try { localStorage.setItem('focus.consent', String(Date.now())); } catch {}
    nativeCall('fix', k);
  };
}
// ---------- Focus settings ----------
function openFocusSettings() { renderFocusSettings(); show('focus'); }
function renderFocusSettings() {
  const f = focusRules;
  $('#fs-budget').value = f.budget; budgetLabel();
  $('#fs-blockover').checked = f.blockOver;
  ['ig', 'yt', 'tt'].forEach(a => ($('#fs-app-' + a).checked = f.apps[a]));
  // Simple mode (no reel counter) locks the whole app, so say so.
  const whole = (focusReport() || {}).mode !== 'reels';
  $('#fs-lbl-ig').textContent = whole ? 'Instagram (the whole app)' : 'Instagram Reels (DMs and feed keep working)';
  $('#fs-lbl-yt').textContent = whole ? 'YouTube (the whole app)' : 'YouTube Shorts (normal videos keep working)';
  $('#fs-morning').checked = f.morningLock; $('#fs-morning-mins').value = f.morningMins;
  $('#fs-wind').checked = f.windDown; $('#fs-wind-mins').value = f.windMins;
  $('#fs-earn-step').value = f.earnStep; $('#fs-earn-mins').value = f.earnMins; $('#fs-earn-max').value = f.earnMax;
  $('#fs-earn-focus').checked = f.earnFocus; $('#fs-focus-every').value = f.focusEvery; $('#fs-focus-reels').value = f.focusReels; $('#fs-focus-max').value = f.focusMax;
  renderCounterStatus();
}
function budgetLabel() {
  const v = +$('#fs-budget').value;
  $('#fs-budget-label').textContent = v ? `${v} short videos a day (about ${Math.round(v * 0.4)} minutes)` : 'No limit: just count';
}
function renderCounterStatus() {
  const box = $('#fs-counter');
  if (!NATIVE) { box.hidden = false; box.innerHTML = '<p class="muted small">Counting and blocking need the GoalStack Android app.</p>'; return; }
  const r = focusReport() || {};
  box.hidden = false;
  if (r.mode !== 'reels') {
    box.innerHTML = r.mode === 'time'
      ? `<h2>${icon('circle-check', 'ok-ico')}Simple mode is on</h2><p class="muted small">GoalStack sees which app is open and locks the whole app when your limits say so. Short videos are estimated from time spent (about ${24} seconds each).</p>
         ${r.hasCounter ? '<div class="setup-item"><span>Want exact reel counts and Reels-only blocking? Turn on the reel counter.</span><button class="btn small" data-fs="enable">Turn on</button></div>' : ''}`
      : `<h2>${icon('triangle-alert')}Blocking is off</h2><div class="setup-item"><span>Nothing is counted or blocked until you set it up.</span><button class="btn small primary" data-fs="setup">Set up</button></div>`;
    return;
  }
  box.innerHTML = r.service
    ? `<h2>${icon('circle-check', 'ok-ico')}Reel counter is on</h2><p class="muted small">${r.lastSeen ? `Last short video counted: ${esc(APP_NAMES[r.lastApp] || 'short video')}, ${agoText(r.lastSeen)}.` : 'Nothing counted yet. Open Reels, Shorts or TikTok and swipe a few videos to test it.'}</p>
       <div class="setup-item"><span>Turn it off or check it in Android settings.</span><button class="btn small" data-fs="a11y">Open</button></div>`
    : `<h2>${icon('triangle-alert')}Reel counter is off</h2><div class="setup-item"><span>Nothing is counted or blocked until you turn it on.</span><button class="btn small primary" data-fs="enable">Turn on</button></div>`;
}
$('#fs-counter').addEventListener('click', e => {
  const k = e.target.dataset.fs;
  if (k === 'enable') counterDisclosure(); else if (k === 'setup') setupBlocking(); else if (k === 'a11y') nativeCall('fix', 'accessibility');
});
$('#view-focus').addEventListener('input', e => {
  if (e.target.id === 'fs-budget') budgetLabel();
  focusRules = cleanFocus({
    budget: $('#fs-budget').value, blockOver: $('#fs-blockover').checked,
    apps: { ig: $('#fs-app-ig').checked, yt: $('#fs-app-yt').checked, tt: $('#fs-app-tt').checked },
    morningLock: $('#fs-morning').checked, morningMins: $('#fs-morning-mins').value,
    windDown: $('#fs-wind').checked, windMins: $('#fs-wind-mins').value,
    earnStep: $('#fs-earn-step').value, earnMins: $('#fs-earn-mins').value, earnMax: $('#fs-earn-max').value,
    earnFocus: $('#fs-earn-focus').checked, focusEvery: $('#fs-focus-every').value, focusReels: $('#fs-focus-reels').value, focusMax: $('#fs-focus-max').value,
  });
  save(KEY.focus, focusRules); syncFocus();
});
$('#btn-focus-settings').onclick = openFocusSettings;
$('#btn-focus-back').onclick = () => { renderSettings(); show('settings'); };

// ---------- Earn it back: one proof step unlocks a few minutes ----------
let earning = false;
async function earnTime() {
  if (earning || ringingNow) return;
  const r = focusReport();
  if (!canEarn(r)) { toast(r && r.lock ? "You can't earn more time right now." : 'Short videos aren\'t locked right now.'); return renderHome(); }
  earning = true;
  const e = EARN_STEPS[focusRules.earnStep];
  closeModal(); show('ring');
  $('#btn-emergency').hidden = true; $('#btn-earn-cancel').hidden = false;
  $('#ring-clock').textContent = `Earn ${focusRules.earnMins} min`; $('#ring-clock').style.fontSize = '2.2rem';
  $('#ring-progress').innerHTML = '<i class="cur"></i>';
  const abort = new AbortController();
  $('#btn-earn-cancel').onclick = () => abort.abort();
  let ok = false;
  try { await runStep(e.step, { signal: abort.signal, test: false, progress: () => {} }, 0, 1); ok = true; } catch {}
  stopCamera();
  $('#btn-emergency').hidden = false; $('#btn-earn-cancel').hidden = true; $('#ring-clock').style.fontSize = '';
  earning = false;
  if (ok && nativeCall('focusEarn')) toast(`Unlocked for ${focusRules.earnMins} minutes. Enjoy, then get back to it.`);
  else if (ok) toast("You've used all your unlocks for today.");
  renderHome(); show('home');
}

// ---------- Blocked screen (opened by the reel counter when it closes a feed) ----------
window.focusBlocked = (app, lockJson) => {
  if (ringingNow || earning) return;
  let lock = null; try { lock = JSON.parse(lockJson); } catch {}
  const r = focusReport() || {};
  closeModal();
  const whole = r.mode === 'time';
  $('#bl-title').textContent = whole ? `${{ ig: 'Instagram', yt: 'YouTube', tt: 'TikTok' }[app] || 'This app'} is locked` : `${APP_NAMES[app] || 'Short videos'} ${app === 'tt' ? 'is' : 'are'} locked`;
  $('#bl-text').innerHTML = lock ? lockLine(lock, false) : 'Your limits are on.';
  $('#bl-count').textContent = r.today?.total ?? 0;
  const left = focusRules.earnMax - (r.earned || 0);
  const earn = canEarn({ ...r, lock: lock || r.lock });
  $('#bl-earn').hidden = !earn;
  $('#bl-earn').textContent = `Earn ${focusRules.earnMins} min: ${EARN_STEPS[focusRules.earnStep].text}`;
  $('#bl-note').textContent = earn ? `${left} unlock${left === 1 ? '' : 's'} left today.` : app === 'tt' || whole ? '' : 'Messages and the rest of the app still work.';
  show('blocked');
};
function leaveBlocked() { renderHome(); show('home'); nativeCall('goHome'); }
$('#bl-close').onclick = leaveBlocked;
$('#bl-earn').onclick = earnTime;

// ---------- Boot ----------
// Called by the Android app when a system alarm fires (also on launch and when reopened while ringing).
window.proofNativeRing = (id, kind) => {
  if (ringingNow) return;
  const a = alarms.find(x => x.id === id);
  if (!a) { nativeCall('ringing', false, '', '', ''); return; } // alarm was deleted: just stop the sound
  if (kind === 'backup') {
    pending = pending.filter(p => p.alarmId !== id); save(KEY.pending, pending);
    return ring({ ...a, steps: [{ type: 'math', count: 1, level: 'easy' }], label: 'Are you still up?' }, { backupCheck: true });
  }
  if (!a.days.length && a.enabled) { a.enabled = false; save(KEY.alarms, alarms); }
  ring(a, {});
};
// Android back button: close a sheet or go back to home; returns false to leave the app.
window.proofNativeBack = () => {
  if (!$('#modal').hidden) { closeModal(); return true; }
  if (ringingNow) return true;
  const active = document.querySelector('.view.active')?.id;
  if (active === 'view-blocked') { leaveBlocked(); return true; }
  if (active === 'view-focus') { renderSettings(); show('settings'); return true; }
  if (active === 'view-armed') { keepAwake(false); renderHome(); show('home'); return true; }
  if (active && active !== 'view-home') { renderHome(); show('home'); return true; }
  return false;
};
// Android calls this when the app comes back to the screen (permissions may have changed).
window.proofNativeResume = () => {
  refreshNativeStatus();
  if (!$('#modal').hidden && $('[data-setup]')) setupBlocking();
  if ($('#view-home').classList.contains('active')) renderHome();
  if ($('#view-focus').classList.contains('active')) renderCounterStatus();
};

if (NATIVE) {
  $('#btn-arm').hidden = true;
  $('#arm-note').textContent = 'Alarms ring even when the app is closed or the phone is locked.';
  syncNative();
  const q = new URLSearchParams(location.search);
  const cur = (() => { try { return JSON.parse(nativeCall('currentRing') || 'null'); } catch { return null; } })();
  const ringId = q.get('ring') || cur?.id;
  if (ringId) setTimeout(() => window.proofNativeRing(ringId, q.get('kind') || cur?.kind || 'alarm'), 50);
} else if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
syncFocus();
renderHome();
setInterval(schedulerTick, 1000);
setInterval(() => { if ($('#view-home').classList.contains('active')) renderHome(); }, 30000);
setInterval(() => { if (NATIVE && $('#view-home').classList.contains('active')) renderFocusCard(); }, 5000);
