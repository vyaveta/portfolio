"use client";

// Dragging across the empty desktop draws a selection rectangle, and picks the icons it touches. The next press
// anywhere lets them go. Drawn straight to the page: nothing else needs to know.

import { useEffect, useRef } from "react";

export default function DesktopMarquee() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = ref.current;
    const shell = box?.closest<HTMLElement>(".os-desktop-shell");
    if (!box || !shell) return;
    let from: { x: number; y: number; id: number } | null = null;
    const icons = () => [...shell.querySelectorAll<HTMLElement>(".desktop-icons > *")];

    const down = (event: PointerEvent) => {
      icons().forEach((icon) => icon.removeAttribute("data-picked"));
      const target = event.target as Element;
      const empty = target === shell || target.matches(".os-wallpaper, .desktop-icons") || target.closest(".desktop-welcome") !== null;
      if (empty && event.button === 0 && event.pointerType === "mouse") from = { x: event.clientX, y: event.clientY, id: event.pointerId };
    };
    const move = (event: PointerEvent) => {
      if (from?.id !== event.pointerId) return;
      const left = Math.min(from.x, event.clientX);
      const top = Math.min(from.y, event.clientY);
      const width = Math.abs(event.clientX - from.x);
      const height = Math.abs(event.clientY - from.y);
      if (box.hidden && Math.max(width, height) < 4) return;
      if (box.hidden) shell.setPointerCapture(event.pointerId);
      box.hidden = false;
      Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
      for (const icon of icons()) {
        const spot = icon.getBoundingClientRect();
        icon.toggleAttribute("data-picked", spot.left < left + width && spot.right > left && spot.top < top + height && spot.bottom > top);
      }
    };
    const up = (event: PointerEvent) => {
      if (from?.id !== event.pointerId) return;
      from = null;
      box.hidden = true;
    };

    shell.addEventListener("pointerdown", down);
    shell.addEventListener("pointermove", move);
    shell.addEventListener("pointerup", up);
    shell.addEventListener("pointercancel", up);
    return () => {
      shell.removeEventListener("pointerdown", down);
      shell.removeEventListener("pointermove", move);
      shell.removeEventListener("pointerup", up);
      shell.removeEventListener("pointercancel", up);
    };
  }, []);

  return <div ref={ref} className="desktop-marquee" aria-hidden="true" hidden />;
}
