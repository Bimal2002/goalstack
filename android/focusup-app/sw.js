// Offline cache for the app shell. No data leaves the device.
const CACHE = 'focusup-v8';
const FILES = [
  './', 'index.html', 'styles.css', 'theme.css', 'app.js', 'theme.js', 'icons.js', 'plan.js', 'sync.js', 'noise.js', 'i18n.js', 'art.js', 'wall.js', 'manifest.webmanifest',
  'fonts/instrument-serif-latin-400-normal.woff2', 'fonts/instrument-serif-latin-400-italic.woff2', 'fonts/inter-latin-wght-normal.woff2', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'vendor/jsQR.js', 'vendor/qrcode.js',
  'vendor/mediapipe/vision_bundle.mjs', 'vendor/mediapipe/vision_wasm_internal.js', 'vendor/mediapipe/vision_wasm_internal.wasm',
  'models/face_landmarker.task', 'models/gesture_recognizer.task',
  'sounds/rising.wav', 'sounds/siren.wav', 'sounds/beep.wav', 'sounds/gentle.wav',
];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
