"use client";

// A notification as it arrives: on the Mac it slides in at the top right, on the phone it drops down under the Dynamic
// Island. Click it to open its app, or throw it back the way it came (there's a close button on the Mac too). Left
// alone it goes by itself, and waits in Notification Center. Hovering over it keeps it there, as on a Mac.

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { X } from "lucide-react";
import type { DesktopNotification } from "@/components/notification-center";
import { AppIcon } from "@/components/phone-icon";
import { getApp } from "@/constants/apps";
import { reducedMotion } from "@/lib/motion";

const STAY_MS = 5200;
const EXIT_MS = 260;

export default function NotificationBanner({ item, phone, onOpen, onDone }: {
  item: DesktopNotification;
  phone: boolean;
  /** Told which card was clicked, so the app can grow out of it. */
  onOpen: (card: HTMLElement) => void;
  onDone: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState(false);
  const drag = useRef<{ x: number; y: number; id: number; away: number } | null>(null);
  const dragged = useRef(false);
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; });
  const app = item.appId ? getApp(item.appId) : undefined;

  useEffect(() => {
    if (held || leaving) return;
    const timer = window.setTimeout(() => setLeaving(true), STAY_MS);
    return () => window.clearTimeout(timer);
  }, [held, leaving]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => doneRef.current(), reducedMotion() ? 0 : EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  /** How far it has been pushed the way it leaves: up on the phone, right on the Mac. The other way it only gives a little. */
  const away = (event: PointerEvent, from: { x: number; y: number }) => (phone ? from.y - event.clientY : event.clientX - from.x);
  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, away: 0 };
    dragged.current = false;
    setHeld(true);
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const from = drag.current;
    if (from?.id !== event.pointerId) return;
    from.away = away(event, from);
    if (!dragged.current && Math.abs(from.away) < 6) return;
    if (!dragged.current) event.currentTarget.setPointerCapture(event.pointerId);
    dragged.current = true;
    event.currentTarget.dataset.dragging = "";
    event.currentTarget.style.setProperty("--away", `${from.away > 0 ? from.away : from.away / 6}px`);
  };
  const onPointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const from = drag.current;
    drag.current = null;
    setHeld(false);
    delete event.currentTarget.dataset.dragging;
    if (from && from.away > (phone ? 24 : 70)) { setLeaving(true); return; }
    event.currentTarget.style.removeProperty("--away");
  };

  return (
    <div
      className={`banner ${phone ? "is-phone" : "is-mac"}${leaving ? " is-leaving" : ""}`}
      role="status"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHeld(true); }}
      onPointerLeave={() => { if (!drag.current) setHeld(false); }}
    >
      <button
        type="button"
        className="banner-card"
        onClick={(event) => { if (!dragged.current && !leaving) { setLeaving(true); onOpen(event.currentTarget); } }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {phone && app ? <AppIcon app={app} /> : <img src={item.icon} alt="" draggable={false} />}
        <span className="banner-text">
          <span className="banner-head"><strong>{item.title}</strong><time>now</time></span>
          <span className="banner-message">{item.message}</span>
        </span>
      </button>
      {!phone && <button type="button" className="banner-close" onClick={() => setLeaving(true)} aria-label={`Dismiss ${item.title}`}><X size={10} strokeWidth={3} /></button>}
    </div>
  );
}
