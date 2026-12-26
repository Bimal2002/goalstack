// The illustrated banner at the top of Today: a winter night village with
// string lights. Click the ornaments to light them; when every one is lit
// the star on the big tree glows. Original artwork drawn in SVG.
import { useMemo, useState } from "react";

const ORN_COLORS = ["#e8a95a", "#d97251", "#8f85c7", "#68a9d4", "#74c7b8", "#f4c265", "#d97251", "#8f85c7", "#68a9d4"];

function seeded(n: number) {
  let x = n * 9301 + 49297;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}

export function Hero({ children }: { children?: React.ReactNode }) {
  const [lit, setLit] = useState<boolean[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("fu-ornaments") ?? "[]");
      if (Array.isArray(v) && v.length === ORN_COLORS.length) return v;
    } catch {
      /* ignore */
    }
    return ORN_COLORS.map(() => false);
  });
  const allLit = lit.every(Boolean);
  const toggle = (i: number) => {
    setLit((prev) => {
      const next = prev.map((v, j) => (j === i ? !v : v));
      localStorage.setItem("fu-ornaments", JSON.stringify(next));
      return next;
    });
  };

  const stars = useMemo(() => {
    const r = seeded(7);
    return Array.from({ length: 70 }, () => ({ x: r() * 1200, y: r() * 150, s: 0.4 + r() * 1.3, d: r() * 4 }));
  }, []);
  const snow = useMemo(() => {
    const r = seeded(11);
    return Array.from({ length: 45 }, () => ({ x: r() * 1200, s: 1 + r() * 2, d: r() * 10, t: 8 + r() * 10 }));
  }, []);
  const pines = useMemo(() => {
    const r = seeded(3);
    return Array.from({ length: 16 }, (_, i) => ({ x: 380 + i * 52 + r() * 30, h: 50 + r() * 45, back: i % 2 === 0 }));
  }, []);

  // String-light curve across the top.
  const bulbs = ORN_COLORS.map((c, i) => {
    const t = (i + 0.5) / ORN_COLORS.length;
    const x = 400 + t * 700;
    const y = 18 + Math.sin(t * Math.PI) * 38 + Math.sin(t * Math.PI * 3) * 6;
    return { x, y, c };
  });

  return (
    <div className="hero">
      <svg className="hero-art" viewBox="0 0 1200 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--sky1)" }} />
            <stop offset="0.6" style={{ stopColor: "var(--sky2)" }} />
            <stop offset="1" style={{ stopColor: "var(--sky3)" }} />
          </linearGradient>
          <radialGradient id="moonGlow">
            <stop offset="0" stopColor="#fff6dd" stopOpacity="0.55" />
            <stop offset="1" stopColor="#fff6dd" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="warm">
            <stop offset="0" stopColor="#f4c265" stopOpacity="0.9" />
            <stop offset="1" stopColor="#f4c265" stopOpacity="0" />
          </radialGradient>
          <filter id="glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0b0d14" stopOpacity="0.85" />
            <stop offset="0.45" stopColor="#0b0d14" stopOpacity="0.3" />
            <stop offset="1" stopColor="#0b0d14" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="1200" height="260" fill="url(#sky)" />
        {stars.map((s, i) => (
          <circle key={i} className="twinkle" cx={s.x} cy={s.y} r={s.s} fill="#fff" style={{ animationDelay: `${s.d}s` }} />
        ))}
        <circle cx="860" cy="62" r="70" fill="url(#moonGlow)" />
        <circle cx="860" cy="62" r="24" fill="#fbf1d6" />
        <circle cx="852" cy="56" r="4" fill="#efe0b8" />
        <circle cx="868" cy="70" r="3" fill="#efe0b8" />
        {/* distant mountains */}
        <path d="M0 200 L140 120 L230 170 L360 95 L470 165 L600 110 L720 175 L860 120 L1000 170 L1120 115 L1200 150 L1200 260 L0 260Z" style={{ fill: "var(--sky2)" }} opacity="0.95" />
        <path d="M360 95 l-22 20 l12 -2 l10 8 l10 -8 l12 2Z M600 110 l-20 18 l11 -2 l9 7 l9 -7 l11 2Z M1120 115 l-20 18 l10 -1 l10 7 l9 -7 l11 1Z" fill="#dfe4f5" opacity="0.7" />
        {/* back pines */}
        {pines.filter((p) => p.back).map((p, i) => (
          <Pine key={`b${i}`} x={p.x} base={214} h={p.h * 0.8} color="#1f2a40" snow="#c9d2e8" />
        ))}
        {/* snow ground */}
        <path d="M0 225 Q300 200 600 215 T1200 210 L1200 260 L0 260Z" fill="#dfe5f2" />
        <path d="M0 238 Q350 222 700 236 T1200 230 L1200 260 L0 260Z" fill="#eef2fa" />
        {/* cottages */}
        {[520, 640, 770].map((x, i) => (
          <g key={x} transform={`translate(${x} ${208 - i * 2})`}>
            <rect x="-26" y="-26" width="52" height="30" fill="#3a2f45" />
            <path d="M-32 -24 L0 -50 L32 -24Z" fill="#2a2338" />
            <path d="M-34 -23 L0 -52 L34 -23 L30 -21 L0 -46 L-30 -21Z" fill="#f2f5fc" />
            <rect x="-17" y="-17" width="10" height="10" fill="#f4c265" className="window" />
            <rect x="7" y="-17" width="10" height="10" fill="#f4c265" className="window" style={{ animationDelay: `${i}s` }} />
            <circle cx="0" cy="-12" r="26" fill="url(#warm)" opacity="0.35" />
          </g>
        ))}
        {/* front pines */}
        {pines.filter((p) => !p.back).map((p, i) => (
          <Pine key={`f${i}`} x={p.x} base={228} h={p.h} color="#17233a" snow="#eef2fa" />
        ))}
        {/* big decorated tree */}
        <g transform="translate(1010 236)">
          <path d="M0 -150 L-55 -40 L-30 -40 L-70 20 L70 20 L30 -40 L55 -40Z" fill="#1d3a3a" />
          <path d="M0 -150 L-30 -90 L-12 -95 L0 -105 L12 -95 L30 -90Z" fill="#e9eef8" opacity="0.8" />
          {[[-20, -60], [18, -70], [-34, -10], [0, -30], [32, -5], [-8, 5]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="4.5" fill={ORN_COLORS[i]} opacity={lit[i] ? 1 : 0.45} filter={lit[i] ? "url(#glow)" : undefined} />
          ))}
          <rect x="-8" y="20" width="16" height="16" fill="#3b2b25" />
          <g className={`tree-star ${allLit ? "on" : ""}`} transform="translate(0 -156)">
            <path d="M0 -14 L4 -4 L14 -4 L6 3 L9 13 L0 7 L-9 13 L-6 3 L-14 -4 L-4 -4Z" fill={allLit ? "#f4c265" : "#6c6a84"} filter={allLit ? "url(#glow)" : undefined} />
          </g>
        </g>
        {/* string lights */}
        <path d={`M410 10 ${bulbs.map((b) => `L${b.x} ${b.y - 6}`).join(" ")} L1195 12`} stroke="#0e1220" strokeWidth="1.5" fill="none" />
        {/* snowfall */}
        {snow.map((f, i) => (
          <circle key={i} className="flake" cx={f.x} cy={-10} r={f.s} fill="#fff" opacity="0.8" style={{ animationDelay: `${-f.d}s`, animationDuration: `${f.t}s` }} />
        ))}
        <rect width="1200" height="260" fill="url(#fade)" pointerEvents="none" />
        {/* Clickable ornaments on the string lights */}
        {bulbs.map((b, i) => (
          <g key={i} className={`ornament ${lit[i] ? "lit" : ""}`} transform={`translate(${b.x} ${b.y})`} onClick={() => toggle(i)} role="button" aria-label={`Ornament ${i + 1}`}>
            <title>{lit[i] ? "Lit" : "Click to light"}</title>
            <line x1="0" y1="-8" x2="0" y2="-3" stroke="#0e1220" strokeWidth="1.5" />
            <rect x="-2.5" y="-4" width="5" height="3" fill="#8e98ab" />
            {lit[i] && <circle r="16" fill={b.c} opacity="0.25" filter="url(#glow)" />}
            <circle r="7" fill={b.c} opacity={lit[i] ? 1 : 0.4} filter={lit[i] ? "url(#glow)" : undefined} />
            <circle cx="-2" cy="-2" r="2" fill="#fff" opacity={lit[i] ? 0.8 : 0.3} />
            <circle r="14" fill="transparent" />
          </g>
        ))}
      </svg>
      <div className="hero-content">{children}</div>
    </div>
  );
}

function Pine({ x, base, h, color, snow }: { x: number; base: number; h: number; color: string; snow: string }) {
  const w = h * 0.42;
  return (
    <g>
      <path d={`M${x} ${base - h} L${x - w} ${base} L${x + w} ${base}Z`} fill={color} />
      <path d={`M${x} ${base - h} L${x - w * 0.35} ${base - h * 0.62} L${x} ${base - h * 0.7} L${x + w * 0.35} ${base - h * 0.62}Z`} fill={snow} opacity="0.85" />
    </g>
  );
}
