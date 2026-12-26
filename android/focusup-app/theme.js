/* GoalStack look: the same 8 backgrounds and 6 accent colours as GoalStack on your PC.
   Runs in <head> so the colours are right before the first paint. */
const BACKDROPS = [
  { id: 'midnight', name: 'Midnight', sw: ['#0d1017', '#1c2132', '#8f85c7'] },
  { id: 'aurora', name: 'Aurora', sw: ['#08141a', '#103038', '#74c7b8'] },
  { id: 'dusk', name: 'Dusk', sw: ['#170f1c', '#33203a', '#d98a7a'] },
  { id: 'ocean', name: 'Ocean', sw: ['#07111f', '#0f2a44', '#68a9d4'] },
  { id: 'forest', name: 'Forest', sw: ['#0b130f', '#1a2d22', '#9cc48a'] },
  { id: 'graphite', name: 'Graphite', sw: ['#111113', '#232327', '#a1a1aa'] },
  { id: 'sand', name: 'Sand', light: true, sw: ['#f3ede3', '#e6dccb', '#c9822f'] },
  { id: 'paper', name: 'Paper', light: true, sw: ['#f6f7f9', '#e8ebf0', '#5b6294'] },
];
const ACCENTS = [
  { id: 'amber', name: 'Amber', c: '#e8a95a', c2: '#f4c265', ink: '#2a1a06' },
  { id: 'lavender', name: 'Lavender', c: '#8f85c7', c2: '#b3abe6', ink: '#14102e' },
  { id: 'ice', name: 'Ice', c: '#68a9d4', c2: '#9ccbea', ink: '#06182a' },
  { id: 'mint', name: 'Mint', c: '#5fbfae', c2: '#8fdccd', ink: '#062a24' },
  { id: 'coral', name: 'Coral', c: '#d97251', c2: '#ef9a7d', ink: '#2a0e06' },
  { id: 'rose', name: 'Rose', c: '#d9768f', c2: '#efa3b5', ink: '#2a0612' },
];
const LOOK_KEY = 'focusup.look';

function getLook() {
  try {
    const l = JSON.parse(localStorage.getItem(LOOK_KEY) || '{}');
    return {
      backdrop: BACKDROPS.some(b => b.id === l.backdrop) ? l.backdrop : 'midnight',
      accent: ACCENTS.some(a => a.id === l.accent) ? l.accent : 'amber',
    };
  } catch { return { backdrop: 'midnight', accent: 'amber' }; }
}

function applyLook(look = getLook()) {
  const root = document.documentElement;
  const b = BACKDROPS.find(x => x.id === look.backdrop);
  const a = ACCENTS.find(x => x.id === look.accent);
  root.dataset.backdrop = b.id;
  root.style.setProperty('--accent', a.c);
  root.style.setProperty('--accent-2', a.c2);
  root.style.setProperty('--accent-ink', a.ink);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = b.sw[0];
}

function setLook(patch) {
  const look = { ...getLook(), ...patch };
  localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  applyLook(look);
  return look;
}

/** Fill every <i data-ico="name"> with its icon. */
function fillIcons(root = document) {
  root.querySelectorAll('i[data-ico]').forEach(el => {
    if (typeof icon === 'function') el.outerHTML = icon(el.dataset.ico);
  });
}

applyLook();
document.addEventListener('DOMContentLoaded', () => fillIcons());
