// Draws the app icon (app-icon.png, 1024 px) with no image libraries:
// a dark rounded square with a gradient target ring. Then run `npx tauri icon app-icon.png`.
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const N = 1024;
const px = Buffer.alloc(N * N * 4);
const mix = (a, b, t) => a + (b - a) * t;
const c1 = [124, 140, 255]; // indigo
const c2 = [52, 211, 153]; // green

for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    // rounded square mask
    const r = 200, m = 40;
    const qx = Math.max(m + r - x, 0, x - (N - m - r));
    const qy = Math.max(m + r - y, 0, y - (N - m - r));
    const d = Math.hypot(qx, qy) - r;
    const inside = Math.max(0, Math.min(1, 0.5 - d));
    if (inside <= 0) continue;
    let col = [16 + (y / N) * 10, 20 + (y / N) * 10, 38 + (y / N) * 20];
    const cx = x - N / 2, cy = y - N / 2;
    const dist = Math.hypot(cx, cy);
    const ang = (Math.atan2(cy, cx) + Math.PI) / (2 * Math.PI);
    const grad = c1.map((v, k) => mix(v, c2[k], ang));
    const ring = (rad, w) => Math.max(0, Math.min(1, w / 2 - Math.abs(dist - rad) + 0.5));
    const a = Math.max(ring(300, 70), ring(170, 50));
    const dot = Math.max(0, Math.min(1, 62 - dist + 0.5));
    const k = Math.max(a, dot);
    col = col.map((v, j) => mix(v, dot > a ? 255 - (255 - grad[j]) * 0.3 : grad[j], k));
    px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = Math.round(inside * 255);
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const raw = Buffer.alloc((N * 4 + 1) * N);
for (let y = 0; y < N; y++) px.copy(raw, y * (N * 4 + 1) + 1, y * N * 4, (y + 1) * N * 4);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync("app-icon.png", Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
]));
console.log("wrote app-icon.png");
