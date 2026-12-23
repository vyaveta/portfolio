"use client";

// Press and hold an app on the phone's Home Screen: the screen blurs behind its icon, and a menu of shortcuts opens
// beside it (lib/app-actions.ts). As on an iPhone you can keep the finger down, slide to one and let go. A right-click
// opens it too.

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AppIcon, labelFor } from "@/components/phone-icon";
import type { AppDefinition } from "@/constants/apps";
import { SHARE_ACTION, type AppAction } from "@/lib/app-actions";
import { reducedMotion } from "@/lib/motion";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";

const MENU_WIDTH = 250;
const EDGE = 12;

export default function PhoneQuickActions({ app, box, actions, onClose }: {
  app: AppDefinition;
  /** Where its icon is on the screen. */
  box: DOMRect;
  actions: AppAction[];
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const leavingRef = useRef(false);
  const [leaving, setLeaving] = useState(false);

  /** Runs the shortcut that was chosen, as the menu shrinks back into the icon. (Straight away: browsers only start
   *  sound, or open a tab or the share sheet, in answer to a tap.) */
  const close = (action?: () => void) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    action?.();
    window.setTimeout(onClose, reducedMotion() ? 0 : 160);
  };
  usePhoneBack(!leaving, () => close(), BACK_LEVEL.overlay);

  // The finger that's still down from the long press: slide it onto an item and let go to choose it. A new press means
  // that one is over, and ordinary clicks take it from there.
  useEffect(() => {
    const itemAt = (event: globalThis.PointerEvent) => document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(".phone-quick-item");
    let over: HTMLElement | null | undefined = null;
    const move = (event: globalThis.PointerEvent) => {
      const item = itemAt(event);
      if (item === over) return;
      over?.removeAttribute("data-over");
      item?.setAttribute("data-over", "");
      over = item;
    };
    const up = () => {
      stop();
      over?.removeAttribute("data-over");
      over?.click();
    };
    // Without this, sliding a finger would turn the page underneath.
    const holdStill = (event: globalThis.TouchEvent) => { if (event.cancelable) event.preventDefault(); };
    const stop = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", stop, true);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("touchmove", holdStill);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", stop, true);
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("touchmove", holdStill, { passive: false });
    menuRef.current?.focus({ preventScroll: true });
    return stop;
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { close(); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(".phone-quick-item")];
    const index = items.indexOf(document.activeElement as HTMLElement);
    items.at(event.key === "ArrowDown" ? (index + 1) % items.length : index <= 0 ? -1 : index - 1)?.focus();
  };

  // Above the icon in the lower half of the screen, below it in the upper half, and kept off the edges.
  const above = box.top > window.innerHeight * 0.5;
  const onRight = box.left + box.width / 2 > window.innerWidth / 2;
  const left = Math.min(window.innerWidth - MENU_WIDTH - EDGE, Math.max(EDGE, onRight ? box.right - MENU_WIDTH : box.left));
  const menuStyle = {
    left, width: MENU_WIDTH,
    ...(above ? { bottom: window.innerHeight - box.top + EDGE } : { top: box.bottom + EDGE }),
    transformOrigin: `${box.left + box.width / 2 - left}px ${above ? "100%" : "0"}`,
  };

  return (
    <div className={`phone-quick${leaving ? " is-leaving" : ""}`} onKeyDown={onKeyDown}>
      <div className="phone-quick-backdrop" onClick={() => close()} aria-hidden="true" />
      <span className="phone-quick-icon" style={{ left: box.left, top: box.top }} aria-hidden="true"><AppIcon app={app} /></span>
      <div ref={menuRef} className="phone-quick-menu" role="menu" aria-label={`${labelFor(app)} shortcuts`} tabIndex={-1} style={menuStyle}>
        {[...actions, SHARE_ACTION].map((action) => (
          <button key={action.label} type="button" role="menuitem" className={`phone-quick-item${action === SHARE_ACTION && actions.length ? " is-apart" : ""}`} onClick={() => close(action.run)}>
            <action.icon size={19} strokeWidth={2} />
            <span>{action.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
