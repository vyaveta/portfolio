"use client";

// Help → Keyboard Shortcuts: the keys os-experience, the windows and the apps listen for.

import { useEffect, useRef } from "react";

const GROUPS: { title: string; keys: [string, string][] }[] = [
  { title: "This Mac", keys: [["⌘ Space  or  ⌃ Space", "Spotlight"], ["⌥ Space", "Siri"], ["F3  or  ⌃ ↑", "Mission Control"], ["F4", "Launchpad"], ["⌃ ←  and  ⌃ →", "Desktop before or after"], ["F1  and  F2", "Brightness"], ["F11", "Full screen"], ["⌥ ⌘ ⎋  or  ⌃ ⌥ ⎋", "Force Quit"]] },
  { title: "Windows", keys: [["⌥ W", "Close"], ["⌥ M", "Minimize"], ["⌥ `", "Next window"], ["⌃ ⌥ ←  ↑  →  ↓", "Tile to half the screen"], ["⌃ ⌥ F", "Fill the screen"], ["⌃ ⌥ C", "Center"]] },
  { title: "In Finder", keys: [["Space", "Quick Look"], ["←  ↑  →  ↓", "Select"], ["Return", "Open"]] },
];

export default function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    ref.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      closeRef.current();
    };
    window.addEventListener("keydown", keydown, true);
    return () => window.removeEventListener("keydown", keydown, true);
  }, []);
  return (
    <section ref={ref} className="mac-dialog shortcuts-sheet glass-rim" role="dialog" aria-label="Keyboard Shortcuts" tabIndex={-1}>
      <header><button type="button" className="mac-dialog-close" onClick={onClose} aria-label="Close" /><strong>Keyboard Shortcuts</strong></header>
      <div>
        {GROUPS.map((group) => (
          <section key={group.title}>
            <h3>{group.title}</h3>
            <dl>{group.keys.map(([keys, what]) => <div key={what}><dt>{what}</dt><dd>{keys}</dd></div>)}</dl>
          </section>
        ))}
      </div>
    </section>
  );
}
