import { useEffect, useRef, useState } from "react";
import { quickAdd } from "../lib/actions";
import { closeSelf } from "../lib/platform";

export function QuickAddScreen() {
  const [text, setText] = useState("");
  const [done, setDone] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const blur = () => window.setTimeout(() => closeSelf(), 150);
    window.addEventListener("blur", blur);
    return () => window.removeEventListener("blur", blur);
  }, []);
  return (
    <div className="quickadd">
      <input
        ref={ref}
        value={text}
        placeholder="Add a task… e.g. call bank tomorrow 10:30 #money !"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") closeSelf();
          if (e.key === "Enter") {
            const g = quickAdd(text);
            if (g) {
              setDone(`Added “${g.title}”`);
              setText("");
              window.setTimeout(() => closeSelf(), 700);
            }
          }
        }}
      />
      <div className="muted small">{done || "Enter to add · Esc to close · #area · today/tomorrow/mon · 10:30 reminder · ! = top 3"}</div>
    </div>
  );
}
