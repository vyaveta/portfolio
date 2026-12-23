"use client";

// Force Quit Applications (Apple menu, or ⌥⌘⎋): the apps that are open, one of which can be made to go.

import { useEffect, useRef, useState } from "react";
import { useWindowManager } from "@/components/window-manager/store";
import { getApp, type AppId } from "@/constants/apps";
import { useNowPlaying } from "@/lib/music";

export default function ForceQuit({ onQuit, onClose }: { onQuit: (id: AppId) => void; onClose: () => void }) {
  const wm = useWindowManager();
  const { track } = useNowPlaying();
  const ref = useRef<HTMLElement>(null);
  const open = [...new Set<AppId>(["finder", ...wm.windows.map((item) => item.appId), ...(track ? ["music" as const] : [])])];
  const [chosen, setChosen] = useState<AppId>(() => wm.focusedWindow?.appId ?? "finder");
  const selected = open.includes(chosen) ? chosen : "finder";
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

  const step = (by: number) => setChosen(open[(open.indexOf(selected) + by + open.length) % open.length]);
  return (
    <section
      ref={ref}
      className="mac-dialog force-quit glass-rim"
      role="dialog"
      aria-label="Force Quit Applications"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        step(event.key === "ArrowDown" ? 1 : -1);
      }}
    >
      <header><button type="button" className="mac-dialog-close" onClick={onClose} aria-label="Close" /><strong>Force Quit Applications</strong></header>
      <p>If an app doesn’t respond for a while, select its name and click Force Quit.</p>
      <ul role="listbox" aria-label="Open apps">
        {open.map((id) => {
          const app = getApp(id);
          return app && (
            <li key={id} role="option" aria-selected={id === selected} onClick={() => setChosen(id)} onDoubleClick={() => onQuit(id)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={app.icon} alt="" />{app.name}
            </li>
          );
        })}
      </ul>
      {/* Finder is always there: like the real one, it can only start again. */}
      <footer><button type="button" className="mac-button is-primary" onClick={() => onQuit(selected)}>{selected === "finder" ? "Relaunch" : "Force Quit"}</button></footer>
    </section>
  );
}
