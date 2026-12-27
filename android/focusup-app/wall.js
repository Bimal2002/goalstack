/* GoalStack phone: quote of the day and phone wallpapers.
 * The scenes, the still pictures and the quotes come from art.js (window.GSArt), built from the
 * PC app's code (npm run phone:assets in the desktop folder), so both apps show the same set.
 * Loaded after app.js and uses its helpers ($, esc, toast, show, icon, NATIVE, nativeCall).
 */
'use strict';

const WALL_KEY = 'focusup.wall';
const ART = window.GSArt || null;

function wallPrefs() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(WALL_KEY) || '{}') || {}; } catch {}
  const scenes = ART ? ART.PICKABLE_SCENES : [];
  return {
    scene: scenes.includes(p.scene) ? p.scene : 'mountains',
    hue: Number.isFinite(p.hue) ? Math.max(-180, Math.min(180, p.hue)) : 0,
    quote: p.quote !== false,
    which: [1, 2, 3].includes(p.which) ? p.which : 3,
    daily: !!p.daily,
    lastDay: typeof p.lastDay === 'string' ? p.lastDay : '',
    cat: typeof p.cat === 'string' ? p.cat : 'all',
  };
}
function saveWall(patch) {
  const p = { ...wallPrefs(), ...patch };
  try { localStorage.setItem(WALL_KEY, JSON.stringify(p)); } catch {}
  return p;
}
const wallHindi = () => { try { return localStorage.getItem('focusup.lang') === 'hi'; } catch { return false; } };
function todayQuote(offset = 0) {
  if (!ART) return null;
  return ART.pickQuote(ART.defaultQuoteSettings(), [], Date.now(), offset);
}
function quoteHtml(q) {
  if (!q) return '';
  return `<p class="q-text">“${esc(q.t)}”</p>${wallHindi() && q.hi ? `<p class="q-hi">${esc(q.hi)}</p>` : ''}${q.a && q.a !== 'GoalStack' ? `<p class="q-by">${esc(q.a)}</p>` : ''}`;
}

// ---------- Quote card on the home screen ----------
let quotePeek = 0;
function renderQuoteCard() {
  const box = $('#quote-card');
  if (!box || !ART) { if (box) box.hidden = true; return; }
  box.innerHTML = `${quoteHtml(todayQuote(quotePeek))}
    <div class="q-actions">
      <button class="btn small ghost" data-q="next">Another</button>
      <button class="btn small" data-q="wall">${icon('palette')}Wallpaper</button>
    </div>`;
}
document.addEventListener('click', e => {
  const k = e.target.closest('[data-q]')?.dataset.q;
  if (k === 'next') { quotePeek++; renderQuoteCard(); }
  else if (k === 'wall') openWallpapers();
});

// ---------- Wallpaper screen ----------
const thumbCache = new Map();
let thumbQueue = Promise.resolve();
function thumb(id, hue) {
  const key = id + ':' + hue;
  if (thumbCache.has(key)) return Promise.resolve(thumbCache.get(key));
  // One at a time, so the screen stays smooth while the grid fills in.
  thumbQueue = thumbQueue.then(async () => {
    if (thumbCache.has(key)) return;
    const c = await ART.renderStill(id, hue, 180, 320, 1, { warmup: 2 });
    thumbCache.set(key, c.toDataURL('image/jpeg', 0.8));
  });
  return thumbQueue.then(() => thumbCache.get(key));
}

function phoneSize() {
  const w = Math.round(screen.width || innerWidth), h = Math.round(screen.height || innerHeight);
  // Keep the picture under about 1440 x 3200 pixels.
  const dpr = Math.min(window.devicePixelRatio || 1, 1440 / Math.min(w, h), 3200 / Math.max(w, h));
  return { w: Math.min(w, h), h: Math.max(w, h), dpr };
}

async function renderWallpaper(p) {
  const { w, h, dpr } = phoneSize();
  const q = p.quote ? todayQuote() : null;
  return ART.renderStill(p.scene, p.hue, w, h, dpr, { quote: q && { t: q.t, a: q.a, hi: wallHindi() ? q.hi : undefined }, quotePos: 'lower' });
}

async function renderWallPreview() {
  const p = wallPrefs();
  const img = $('#wall-preview');
  img.style.opacity = '0.5';
  const c = await ART.renderStill(p.scene, p.hue, 270, 585, 1, { warmup: 3, quote: p.quote ? (q => q && { t: q.t, a: q.a, hi: wallHindi() ? q.hi : undefined })(todayQuote()) : null, quotePos: 'lower' });
  img.src = c.toDataURL('image/jpeg', 0.85);
  img.style.opacity = '1';
  $('#wall-name').textContent = ART.SCENE_LABEL[p.scene];
}

function renderWallGrid() {
  const p = wallPrefs();
  $('#wall-cats').innerHTML = [['all', `All (${ART.PICKABLE_SCENES.length})`], ...ART.SCENE_CATS.map(c => [c.id, c.name])]
    .map(([id, name]) => `<button class="chip-btn ${p.cat === id ? 'on' : ''}" data-wcat="${id}">${esc(name)}</button>`).join('');
  const list = p.cat === 'all' ? ART.PICKABLE_SCENES : ART.PICKABLE_SCENES.filter(k => (ART.SCENE_TAGS[k] || []).includes(p.cat));
  $('#wall-grid').innerHTML = list.map(k => `<button class="wall-tile ${k === p.scene ? 'on' : ''}" data-wscene="${k}">
      <img alt="" data-thumb="${k}"><span>${esc(ART.SCENE_LABEL[k])}</span></button>`).join('');
  list.forEach(k => thumb(k, p.hue).then(u => { const im = document.querySelector(`img[data-thumb="${k}"]`); if (im && u) im.src = u; }));
}

function openWallpapers() {
  if (!ART) return toast('Wallpapers are not available in this version.');
  const p = wallPrefs();
  $('#wall-quote').checked = p.quote;
  $('#wall-daily').checked = p.daily;
  $('#wall-which').value = String(p.which);
  $('#wall-set').textContent = NATIVE && NATIVE.setWallpaper ? 'Set as wallpaper' : 'Download picture';
  $('#wall-daily-row').hidden = !(NATIVE && NATIVE.setWallpaper);
  $('#wall-which-row').hidden = !(NATIVE && NATIVE.setWallpaper);
  renderWallGrid();
  renderWallPreview();
  show('wall');
}

async function applyWallpaper(silent) {
  const p = wallPrefs();
  const c = await renderWallpaper(p);
  const data = c.toDataURL('image/jpeg', 0.92);
  if (NATIVE && NATIVE.setWallpaper) {
    const r = nativeCall('setWallpaper', data.slice(data.indexOf(',') + 1), p.which);
    if (r === 'ok') {
      saveWall({ lastDay: dateKey(new Date()) });
      if (!silent) toast(p.which === 1 ? 'Home screen wallpaper set.' : p.which === 2 ? 'Lock screen wallpaper set.' : 'Wallpaper set on home and lock screen.');
    } else if (!silent) toast('Could not set the wallpaper: ' + (r || 'unknown error'));
    return;
  }
  const a = document.createElement('a');
  a.href = data;
  a.download = `goalstack-${p.scene}.jpg`;
  a.click();
}

if ($('#view-wall')) {
  $('#btn-wall-back').onclick = () => { renderQuoteCard(); show('home'); };
  $('#wall-cats').addEventListener('click', e => { const c = e.target.closest('[data-wcat]'); if (c) { saveWall({ cat: c.dataset.wcat }); renderWallGrid(); } });
  $('#wall-grid').addEventListener('click', e => {
    const t = e.target.closest('[data-wscene]'); if (!t) return;
    saveWall({ scene: t.dataset.wscene });
    document.querySelectorAll('.wall-tile').forEach(x => x.classList.toggle('on', x === t));
    renderWallPreview();
    $('#wall-preview').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('#wall-quote').onchange = e => { saveWall({ quote: e.target.checked }); renderWallPreview(); };
  $('#wall-daily').onchange = e => saveWall({ daily: e.target.checked });
  $('#wall-which').onchange = e => saveWall({ which: Number(e.target.value) });
  $('#wall-set').onclick = async () => {
    const b = $('#wall-set'); b.disabled = true; const old = b.textContent; b.textContent = 'Making your wallpaper…';
    try { await applyWallpaper(false); } finally { b.disabled = false; b.textContent = old; }
  };
}

// A fresh quote on the wallpaper each day: done the first time GoalStack opens that day.
function dailyWallpaper() {
  const p = wallPrefs();
  if (!ART || !p.daily || !(NATIVE && NATIVE.setWallpaper) || p.lastDay === dateKey(new Date())) return;
  setTimeout(() => applyWallpaper(true).catch(() => {}), 2500);
}

renderQuoteCard();
dailyWallpaper();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderQuoteCard(); dailyWallpaper(); } });
$('#btn-wallpapers') && ($('#btn-wallpapers').onclick = openWallpapers);
