"use client";

// "slide to power off", from the power button in the phone's Control Center. Drag the knob to the end to shut the phone
// down (it's then turned on again with a tap, like the first time), or cancel.

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Power, X } from "lucide-react";
import { reducedMotion } from "@/lib/motion";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";

export default function PhonePower({ onPowerOff, onClose }: { onPowerOff: () => void; onClose: () => void }) {
  const [slid, setSlid] = useState(0);
  const [held, setHeld] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  useEffect(() => { knobRef.current?.focus({ preventScroll: true }); }, []);

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onClose, reducedMotion() ? 0 : 220);
  };
  usePhoneBack(!leaving, close, BACK_LEVEL.overlay);

  /** How far the knob can travel, in px. */
  const reach = () => Math.max(1, (trackRef.current?.offsetWidth ?? 0) - (knobRef.current?.offsetWidth ?? 0) - 10);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: event.clientX, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    setHeld(true);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === event.pointerId) setSlid(Math.min(1, Math.max(0, (event.clientX - drag.current.x) / reach())));
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const from = drag.current;
    if (from?.id !== event.pointerId) return;
    drag.current = null;
    setHeld(false);
    if (event.type === "pointerup" && (event.clientX - from.x) / reach() > 0.92) onPowerOff();
    else setSlid(0);
  };

  return (
    <section className={`phone-power${leaving ? " is-leaving" : ""}`} role="dialog" aria-modal="true" aria-label="Power Off" onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
      <div ref={trackRef} className={`phone-power-track${held ? " is-held" : ""}`} style={{ "--slid": slid } as CSSProperties}>
        <span className="phone-power-label" aria-hidden="true">slide to power off</span>
        <div
          ref={knobRef}
          className="phone-power-knob"
          role="slider"
          tabIndex={0}
          aria-label="Slide to power off"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(slid * 100)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onKeyDown={(event) => {
            const step = event.key === "ArrowRight" || event.key === "ArrowUp" ? 0.25 : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -0.25 : 0;
            if (!step) return;
            event.preventDefault();
            const next = Math.min(1, Math.max(0, slid + step));
            setSlid(next);
            if (next === 1) onPowerOff();
          }}
        >
          <Power size={28} strokeWidth={2.6} />
        </div>
      </div>
      <button type="button" className="phone-power-cancel" onClick={close}><span><X size={26} strokeWidth={2.4} /></span>Cancel</button>
    </section>
  );
}
