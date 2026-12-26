import { ReactNode, useEffect } from "react";
import type { Pace } from "../lib/progress";
import { Check as CheckIcon, X } from "lucide-react";

export function Ring({ value, size = 64, stroke = 7, color = "var(--accent)", children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--track)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dasharray .5s ease" }}
        />
      </svg>
      <div className="ring-label">{children ?? `${Math.round(v * 100)}%`}</div>
    </div>
  );
}

export function Bar({ value, marker, color = "var(--accent)", height = 8 }: { value: number; marker?: number; color?: string; height?: number }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="bar" style={{ height }}>
      <div className="bar-fill" style={{ width: `${v * 100}%`, background: color }} />
      {marker !== undefined && marker > 0 && <div className="bar-marker" style={{ left: `${Math.min(1, marker) * 100}%` }} title="Where you should be by now" />}
    </div>
  );
}

export function PaceTag({ pace }: { pace: Pace }) {
  if (pace === "none") return null;
  const label = { done: "Done", ahead: "Ahead", on: "On pace", behind: "Behind" }[pace];
  return <span className={`pace pace-${pace}`}>{label}</span>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "wide" : ""}`}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Check({ checked, onChange, color }: { checked: boolean; onChange: () => void; color?: string }) {
  return (
    <button
      className={`check ${checked ? "on" : ""}`}
      style={checked && color ? { background: color, borderColor: color } : color ? { borderColor: color } : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      aria-pressed={checked}
    >
      {checked ? <CheckIcon size={13} strokeWidth={3.2} /> : null}
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}
