"use client";

// The phone's app switcher: every open app as a card, the one used last on the right, as on an iPhone. Tap a card to go
// back to it, swipe it up to quit it, and tap beside them (or press Back) for the Home Screen. It opens from a swipe up
// that stops part way, from holding the home indicator, and from the Dock on the Home Screen.

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { AppIcon, labelFor } from "@/components/phone-icon";
import { getApp, type AppDefinition, type AppId } from "@/constants/apps";
import { reducedMotion } from "@/lib/motion";
import { growFrom, hangPicture } from "@/lib/phone-apps";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";

gsap.registerPlugin(useGSAP);

export type SwitcherOrigin = { app: AppId; box: DOMRect };

/** Between two cards, in px. The CSS has the same (--card-gap). */
const GAP = 18;

/** An app's picture. One that hasn't got one yet shows its icon on a plain screen. */
function Picture({ app }: { app: AppDefinition }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { if (ref.current) hangPicture(app.id, ref.current); }, [app.id]);
  return <span ref={ref} className="phone-picture" inert aria-hidden="true"><AppIcon app={app} /></span>;
}

function Card({ app, onChoose, onQuit }: { app: AppDefinition; onChoose: (screen: HTMLElement) => void; onQuit: (card: HTMLElement) => void }) {
  const swipe = useRef<{ x: number; y: number; id: number; at: number; moving: boolean } | null>(null);
  const swiped = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLButtonElement>(null);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    swiped.current = false;
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId, at: event.timeStamp, moving: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const from = swipe.current;
    if (from?.id !== event.pointerId) return;
    const dy = event.clientY - from.y;
    if (!from.moving) {
      // Sideways is the row's own scrolling.
      if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(event.clientX - from.x)) return;
      from.moving = true;
      swiped.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    gsap.set(cardRef.current, { y: dy < 0 ? dy : dy / 5 });
  };
  const onPointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const from = swipe.current;
    swipe.current = null;
    if (!from?.moving || !cardRef.current) return;
    const dy = event.clientY - from.y;
    const speed = dy / Math.max(1, event.timeStamp - from.at);
    if (event.type === "pointerup" && (dy < -130 || (dy < -30 && speed < -0.6))) onQuit(cardRef.current);
    else gsap.to(cardRef.current, { y: 0, duration: 0.35, ease: "power3.out" });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.key === "Delete" || event.key === "Backspace") && cardRef.current) { event.preventDefault(); onQuit(cardRef.current); }
  };

  return (
    <div ref={cardRef} className="phone-card" data-card={app.id}>
      <p className="phone-card-title"><AppIcon app={app} /><strong>{labelFor(app)}</strong></p>
      <button
        ref={screenRef}
        type="button"
        className="phone-card-screen"
        aria-label={`${labelFor(app)}. Open, or press Delete to quit`}
        onClick={() => { if (!swiped.current && screenRef.current) onChoose(screenRef.current); }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
      >
        <Picture app={app} />
      </button>
    </div>
  );
}

export default function PhoneSwitcher({ apps, from, onOpen, onQuit, onClose }: {
  /** The open apps, the one used last at the end. */
  apps: AppId[];
  /** The app it was opened from, and where on the screen that app was. Without one, it opened from the Home Screen. */
  from: SwitcherOrigin | null;
  onOpen: (id: AppId) => void;
  onQuit: (id: AppId) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const cards = apps.map(getApp).filter((app): app is AppDefinition => Boolean(app));

  useGSAP(() => {
    const row = rowRef.current;
    if (!row) return;
    // Centre the last one.
    row.scrollLeft = row.scrollWidth;
    ref.current?.focus({ preventScroll: true });
    if (reducedMotion() || document.hidden) return;
    const all = gsap.utils.toArray<HTMLElement>(".phone-card", row);
    const current = from && row.querySelector<HTMLElement>(`[data-card="${from.app}"] .phone-card-screen`);
    if (current && from) {
      // The app carries on from where it was let go of, into its place in the row.
      const slot = current.getBoundingClientRect();
      gsap.from(current, {
        x: from.box.left + from.box.width / 2 - (slot.left + slot.width / 2),
        y: from.box.top + from.box.height / 2 - (slot.top + slot.height / 2),
        scale: from.box.width / slot.width, duration: 0.5, ease: "expo.out", clearProps: "transform",
      });
      gsap.from(all.filter((card) => card.dataset.card !== from.app), { x: -90, opacity: 0, duration: 0.45, ease: "power3.out", clearProps: "transform,opacity" });
      gsap.from(".phone-card-title", { opacity: 0, duration: 0.3, delay: 0.12, clearProps: "opacity" });
    } else {
      gsap.from([...all].reverse(), { x: -70, scale: 0.86, opacity: 0, duration: 0.45, stagger: 0.04, ease: "power3.out", clearProps: "transform,opacity" });
    }
  }, { scope: ref });

  const close = () => {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    window.setTimeout(onClose, reducedMotion() ? 0 : 220);
  };
  usePhoneBack(!leaving, close, BACK_LEVEL.overlay);

  /** The card grows to fill the screen, and then it's the app. */
  const choose = (id: AppId, screen: HTMLElement) => {
    if (busy.current) return;
    busy.current = true;
    const open = () => { growFrom(id, null); onOpen(id); };
    if (reducedMotion() || document.hidden) { open(); return; }
    const box = screen.getBoundingClientRect();
    const card = screen.closest<HTMLElement>(".phone-card")!;
    card.style.zIndex = "1";
    const others = [...(card.parentElement?.children ?? [])].filter((item) => item !== card);
    gsap.to([...others, card.querySelector(".phone-card-title")], { opacity: 0, duration: 0.18 });
    gsap.to(screen, {
      x: window.innerWidth / 2 - (box.left + box.width / 2),
      y: window.innerHeight / 2 - (box.top + box.height / 2),
      scale: window.innerWidth / box.width, borderRadius: 0, duration: 0.4, ease: "expo.out", onComplete: open,
    });
  };

  /** Thrown off the top, and the row closes up. After the last one, there's only the Home Screen left. */
  const quit = (id: AppId, card: HTMLElement) => {
    const last = cards.length === 1;
    const done = () => { onQuit(id); if (last) close(); };
    if (reducedMotion() || document.hidden) { done(); return; }
    gsap.timeline({ onComplete: done })
      .to(card, { y: -window.innerHeight, duration: 0.28, ease: "power2.in" })
      .to(card, { width: 0, marginLeft: -GAP / 2, marginRight: -GAP / 2, duration: last ? 0 : 0.24, ease: "power2.inOut" });
  };

  // A mouse wheel moves along the row. (Touch and trackpads scroll sideways by themselves.)
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) event.currentTarget.scrollBy({ left: event.deltaY });
  };

  return (
    <div
      ref={ref}
      className={`phone-switcher${leaving ? " is-leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="App Switcher"
      tabIndex={-1}
      onKeyDown={(event) => { if (event.key === "Escape") close(); }}
    >
      <div ref={rowRef} className="phone-switcher-row" onWheel={onWheel} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        {cards.map((app) => (
          <Card key={app.id} app={app} onChoose={(screen) => choose(app.id, screen)} onQuit={(card) => quit(app.id, card)} />
        ))}
      </div>
      {cards.length === 0 && !leaving && <p className="phone-switcher-empty">No open apps</p>}
    </div>
  );
}
