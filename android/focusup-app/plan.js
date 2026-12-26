/* GoalStack light planner: today's top 3, habits and quick add on the phone.
 * The full planner (life, year, month and week goals) lives in GoalStack on your PC.
 * Goals use the same shape as GoalStack on your PC, so the two apps can sync them (see sync.js).
 * Loaded after app.js and uses its helpers ($, esc, toast, history, focusReport, focusRules, dateKey).
 */
'use strict';

const PLAN_KEY = 'focusup.plan';
const DAY_WON_AT = 70;

function cleanPlan(p) {
  p = p && typeof p === 'object' ? p : {};
  const goals = Array.isArray(p.goals) ? p.goals.filter(g => g && typeof g.id === 'string' && typeof g.title === 'string').map(g => ({
    id: g.id,
    level: g.level === 'day' ? 'day' : g.level || 'life',
    period: String(g.period || 'life'),
    title: g.title.slice(0, 140),
    type: g.type === 'habit' ? 'habit' : 'yesno',
    areaId: typeof g.areaId === 'string' ? g.areaId : 'self',
    top3: !!g.top3,
    done: !!g.done,
    perWeek: Number.isFinite(g.perWeek) ? g.perWeek : undefined,
    log: Array.isArray(g.log) ? g.log.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)) : undefined,
    photo: g.photo ? true : undefined,
    mod: Number.isFinite(g.mod) ? g.mod : 0,
  })) : [];
  return {
    v: 1,
    goals,
    /** id -> time deleted, so a sync can delete the same goal on the PC */
    deleted: p.deleted && typeof p.deleted === 'object' ? p.deleted : {},
    /** focus minutes and target reported by the PC, per day */
    focus: p.focus && typeof p.focus === 'object' ? p.focus : {},
    onboarded: !!p.onboarded,
  };
}
let plan = cleanPlan(load(PLAN_KEY, null));
function savePlan() { save(PLAN_KEY, plan); }
const todayKey = () => dateKey(new Date());
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function todayTasks(day = todayKey()) { return plan.goals.filter(g => g.level === 'day' && g.period === day); }
function habits() { return plan.goals.filter(g => g.type === 'habit'); }

/** Monday-start week of a day, for "3 of 5 this week" on habits. */
function weekDays(d = new Date()) {
  const m = new Date(d); m.setHours(12, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => { const x = new Date(m); x.setDate(m.getDate() + i); return dateKey(x); });
}

/** What the phone knows about today's alarm and short videos. */
function phoneToday(day = todayKey()) {
  let alarm;
  for (const h of history) {
    if (h.result === 'test' || dateKey(new Date(h.ts)) !== day) continue;
    alarm = alarm === 'emergency' || h.result === 'emergency' ? 'emergency' : 'won';
  }
  const r = focusReport();
  const reels = r?.today?.total;
  return { alarm, reels: Number.isFinite(reels) ? reels : undefined, reelBudget: focusRules.budget > 0 && Number.isFinite(r?.budgetToday) ? r.budgetToday : focusRules.budget, reelBonus: Number.isFinite(r?.focusBonus) ? r.focusBonus : undefined, reelMinutes: Number.isFinite(r?.today?.secs) ? Math.round(r.today.secs / 60) : undefined };
}

/**
 * Shared day score 0..100, the same formula as GoalStack on your PC:
 * top 3 (30), habits (25), focus vs target (20), alarm proved (15), under the reel budget (10).
 * Parts with nothing to measure are left out and the rest re-weighted.
 */
function dayScore(day = todayKey()) {
  const tasks = todayTasks(day);
  const top = tasks.filter(t => t.top3);
  const hs = habits();
  const parts = [];
  if (top.length) parts.push([30, top.filter(t => t.done).length / top.length]);
  else if (tasks.length) parts.push([30, tasks.filter(t => t.done).length / tasks.length]);
  if (hs.length) parts.push([25, hs.filter(h => h.log?.includes(day)).length / hs.length]);
  const f = plan.focus[day];
  if (f && f.target > 0) parts.push([20, Math.min(1, f.min / f.target)]);
  const p = phoneToday(day);
  if (p.alarm) parts.push([15, p.alarm === 'won' ? 1 : 0]);
  if (p.reelBudget > 0 && p.reels != null) parts.push([10, p.reels <= p.reelBudget ? 1 : Math.max(0, 1 - (p.reels - p.reelBudget) / p.reelBudget)]);
  const w = parts.reduce((a, x) => a + x[0], 0);
  const score = w ? Math.round(parts.reduce((a, x) => a + x[0] * x[1], 0) / w * 100) : 0;
  return { score, won: score >= DAY_WON_AT, top3Done: top.filter(t => t.done).length, top3Total: top.length, habitsDone: hs.filter(h => h.log?.includes(day)).length, habitsTotal: hs.length };
}

function scoreRing(score) {
  const C = 2 * Math.PI * 20;
  return `<svg class="score-ring" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="20" fill="none" stroke="var(--line-2)" stroke-width="4"/>
    <circle cx="24" cy="24" r="20" fill="none" stroke="${score >= DAY_WON_AT ? 'var(--ok)' : 'var(--accent)'}" stroke-width="4" stroke-linecap="round"
      stroke-dasharray="${C * score / 100} ${C}" transform="rotate(-90 24 24)"/>
    <text x="24" y="29" text-anchor="middle">${score}</text></svg>`;
}

function renderToday() {
  const box = $('#today-card');
  if (!box) return;
  const day = todayKey();
  const tasks = todayTasks(day).sort((a, b) => (b.top3 - a.top3) || (a.done - b.done));
  const hs = habits();
  const sc = dayScore(day);
  const wk = weekDays();
  const sync = typeof syncStatusLine === 'function' ? syncStatusLine() : '';
  box.innerHTML = `
    <div class="tc-head">
      ${scoreRing(sc.score)}
      <div class="tc-title">
        <h2>Today</h2>
        <div class="muted small">${sc.won ? 'Day won. Keep it going.' : `Day won at ${DAY_WON_AT}. ${sc.top3Total ? `${sc.top3Done} of ${sc.top3Total} top tasks done.` : 'Pick your top 3.'}`}</div>
      </div>
    </div>
    <ul class="tasks">
      ${tasks.map(t => `<li class="task ${t.done ? 'done' : ''}" data-id="${t.id}">
        <button class="tick" data-tick="${t.id}" aria-label="${t.done ? 'Mark not done' : 'Mark done'}">${t.done ? icon('check') : ''}</button>
        <span class="tt">${esc(t.title)}</span>
        <button class="star ${t.top3 ? 'on' : ''}" data-star="${t.id}" aria-label="${t.top3 ? 'Remove from top 3' : 'Add to top 3'}">${icon('target')}</button>
        <button class="del" data-del-task="${t.id}" aria-label="Delete">${icon('x')}</button>
      </li>`).join('') || '<li class="muted small tc-empty">Nothing planned yet. What are the three things that would make today a win?</li>'}
    </ul>
    <form class="quick" id="quick-add" autocomplete="off">
      <input id="quick-text" type="text" maxlength="140" placeholder="Add a task for today" aria-label="Add a task for today">
      <button class="btn small primary" type="submit" aria-label="Add">${icon('plus')}</button>
    </form>
    <div class="row-between tc-sub"><h3>Habits</h3><button class="btn small ghost" id="add-habit">${icon('plus')}Habit</button></div>
    <div class="habits">
      ${hs.map(h => {
        const n = wk.filter(d => h.log?.includes(d)).length;
        const on = h.log?.includes(day);
        return `<button class="habit ${on ? 'on' : ''}" data-habit="${h.id}">
          <span class="h-check">${on ? icon('check') : ''}</span>
          <span class="h-title">${esc(h.title)}</span>
          <small>${n}${h.perWeek ? ' of ' + h.perWeek : ''} this week</small>
        </button>`;
      }).join('') || '<p class="muted small">Add a habit you want to keep, like a walk, reading or water.</p>'}
    </div>
    ${sync ? `<div class="tc-sync muted small">${sync}</div>` : ''}`;
  const pill = $('#score-pill');
  if (pill) pill.innerHTML = `${icon('trophy')}${sc.score}`;
}

function touch(g) { g.mod = Date.now(); }

$('#today-card').addEventListener('click', e => {
  const t = e.target.closest('[data-tick]');
  if (t) {
    const g = plan.goals.find(x => x.id === t.dataset.tick);
    if (g) { g.done = !g.done; touch(g); savePlan(); renderToday(); if (g.done && dayScore().won) toast('Day won.'); }
    return;
  }
  const s = e.target.closest('[data-star]');
  if (s) {
    const g = plan.goals.find(x => x.id === s.dataset.star);
    if (!g) return;
    if (!g.top3 && todayTasks().filter(x => x.top3).length >= 3) { toast('Top 3 is full. Unstar one first.'); return; }
    g.top3 = !g.top3; touch(g); savePlan(); renderToday();
    return;
  }
  const d = e.target.closest('[data-del-task]');
  if (d) {
    plan.goals = plan.goals.filter(x => x.id !== d.dataset.delTask);
    plan.deleted[d.dataset.delTask] = Date.now(); savePlan(); renderToday();
    return;
  }
  const h = e.target.closest('[data-habit]');
  if (h) {
    const g = plan.goals.find(x => x.id === h.dataset.habit);
    if (!g) return;
    const day = todayKey();
    g.log = g.log || [];
    if (g.log.includes(day)) {
      g.log = g.log.filter(x => x !== day);
      delete (proofs[g.id] || {})[day]; saveProofs();
    } else if (g.photo) {
      openProofCamera(g, () => { g.log = [...(g.log || []).filter(x => x !== day), day]; touch(g); savePlan(); renderToday(); });
      return;
    } else g.log = [...g.log, day];
    touch(g); savePlan(); renderToday();
    return;
  }
  if (e.target.closest('#add-habit')) openHabitSheet();
});

// Long-press a habit to rename or delete it.
let pressTimer = 0;
$('#today-card').addEventListener('pointerdown', e => {
  const h = e.target.closest('[data-habit]');
  if (!h) return;
  pressTimer = setTimeout(() => { pressTimer = -1; openHabitSheet(plan.goals.find(x => x.id === h.dataset.habit)); }, 600);
});
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('#today-card').addEventListener(ev, e => {
  if (pressTimer === -1 && ev === 'pointerup') { e.preventDefault(); e.stopPropagation(); }
  if (pressTimer > 0) clearTimeout(pressTimer);
  if (ev !== 'pointerup') pressTimer = 0;
}, true));
$('#today-card').addEventListener('click', e => { if (pressTimer === -1) { pressTimer = 0; e.stopImmediatePropagation(); } }, true);

$('#today-card').addEventListener('submit', e => {
  if (e.target.id !== 'quick-add') return;
  e.preventDefault();
  const input = $('#quick-text');
  const title = input.value.trim();
  if (!title) return;
  const day = todayKey();
  const top3 = todayTasks(day).filter(x => x.top3).length < 3;
  plan.goals.push({ id: newId(), level: 'day', period: day, title, type: 'yesno', areaId: 'self', top3, done: false, mod: Date.now() });
  savePlan(); renderToday();
  setTimeout(() => $('#quick-text')?.focus(), 0);
});

// ---------- Photo proof for habits ----------
// Small photos (about 15 KB each) kept on this phone only, for 30 days. Never sent to the PC.
const PROOF_KEY = 'focusup.proofs';
let proofs = (() => { const p = load(PROOF_KEY, {}); return p && typeof p === 'object' ? p : {}; })();
function saveProofs() {
  const cutoff = dateKey(new Date(Date.now() - 30 * 86400000));
  for (const id of Object.keys(proofs)) {
    for (const d of Object.keys(proofs[id] || {})) if (d < cutoff) delete proofs[id][d];
    if (!plan.goals.some(g => g.id === id) || !Object.keys(proofs[id] || {}).length) delete proofs[id];
  }
  try { save(PROOF_KEY, proofs); } catch { toast('Phone storage is full: older proof photos were not saved.'); }
}
function openProofCamera(g, done) {
  const body = openModal(`
    <h2>Proof: ${esc(g.title)}</h2>
    <p class="muted small">Take a photo that shows you did it. It stays on this phone.</p>
    <video class="proof-cam" id="pf-video" playsinline muted></video>
    <div class="edit-actions">
      <button class="btn" id="pf-cancel">Cancel</button>
      <button class="btn primary" id="pf-snap">${icon('camera')}Take photo</button>
    </div>`);
  const video = body.querySelector('#pf-video');
  const close = () => { stopCamera(); closeModal(); };
  body.querySelector('#pf-cancel').onclick = close;
  startCamera(video).catch(err => { toast(err.message || 'Camera not available.'); close(); });
  body.querySelector('#pf-snap').onclick = () => {
    if (!video.videoWidth) return;
    const w = 320, h = Math.round((video.videoHeight / video.videoWidth) * w);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(video, 0, 0, w, h);
    (proofs[g.id] = proofs[g.id] || {})[todayKey()] = c.toDataURL('image/jpeg', 0.6);
    saveProofs(); close(); done(); toast('Nice. Proof saved.');
  };
}

function openHabitSheet(g) {
  const body = openModal(`
    <h2>${g ? 'Edit habit' : 'New habit'}</h2>
    <label class="field"><span>Habit</span><input type="text" id="h-title" maxlength="60" placeholder="Walk 20 minutes" value="${g ? esc(g.title) : ''}"></label>
    <label class="field"><span>Times a week</span>
      <select id="h-per">${[1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${(g?.perWeek ?? 7) === n ? 'selected' : ''}>${n === 7 ? 'Every day' : n + ' times'}</option>`).join('')}</select></label>
    <label class="field check"><input type="checkbox" id="h-photo" ${g?.photo ? 'checked' : ''}><span>Ask for a photo as proof when I tick it</span></label>
    ${g && proofs[g.id] && Object.keys(proofs[g.id]).length ? `<div class="proof-strip">${Object.entries(proofs[g.id]).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([d, src]) => `<figure><img src="${src}" alt="Proof for ${esc(d)}"><figcaption>${esc(d.slice(5))}</figcaption></figure>`).join('')}</div>` : ''}
    <div class="edit-actions">
      ${g ? '<button class="btn danger" id="h-del">Delete</button>' : ''}
      <button class="btn" id="h-cancel">Cancel</button>
      <button class="btn primary" id="h-save">Save</button>
    </div>`);
  body.querySelector('#h-cancel').onclick = closeModal;
  body.querySelector('#h-save').onclick = () => {
    const title = body.querySelector('#h-title').value.trim();
    if (!title) { toast('Give the habit a name.'); return; }
    const perWeek = Number(body.querySelector('#h-per').value);
    const photo = body.querySelector('#h-photo').checked || undefined;
    if (g) { g.title = title; g.perWeek = perWeek; g.photo = photo; touch(g); }
    else plan.goals.push({ id: newId(), level: 'life', period: 'life', title, type: 'habit', areaId: 'health', perWeek, photo, log: [], mod: Date.now() });
    savePlan(); closeModal(); renderToday();
  };
  const del = body.querySelector('#h-del');
  if (del) del.onclick = () => {
    plan.goals = plan.goals.filter(x => x.id !== g.id);
    plan.deleted[g.id] = Date.now(); savePlan(); closeModal(); renderToday();
  };
  setTimeout(() => body.querySelector('#h-title').focus(), 50);
}

// Redraw Today with the rest of the home screen, and once now (app.js already drew home).
const renderHomeAlarmsOnly = renderHome;
renderHome = function () { renderHomeAlarmsOnly(); renderToday(); };
renderToday();
// A new day starts while the app is open: redraw so yesterday's tasks leave.
let lastDay = todayKey();
setInterval(() => { if (todayKey() !== lastDay) { lastDay = todayKey(); renderToday(); } }, 60000);
