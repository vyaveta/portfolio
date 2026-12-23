"use client";

// The little slider that shows by the menu bar when a key changes the brightness (F1 and F2), and goes again by itself.

import { useEffect, useRef, type CSSProperties } from "react";
import { Sun, SunDim } from "lucide-react";

/** Give it a new `key` for each press, so the time it stays starts again. */
export default function LevelHud({ value, onDone }: { value: number; onDone: () => void }) {
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; });
  useEffect(() => {
    const timer = window.setTimeout(() => doneRef.current(), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="level-hud glass-rim" role="status" aria-label={`Brightness ${Math.round(value * 100)} percent`}>
      <strong>Display</strong>
      <div><SunDim size={15} strokeWidth={2.2} aria-hidden="true" /><span style={{ "--level": value } as CSSProperties} /><Sun size={16} strokeWidth={2.2} aria-hidden="true" /></div>
    </div>
  );
}
