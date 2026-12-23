"use client";

// Runs for the whole session, whether or not the Clock app is open: checks alarms and the timer every
// second, plays the chosen sound when one is due, and shows a macOS-style alert to stop or snooze it. (On a phone
// the Dynamic Island opens to show that instead.)

import { useEffect } from "react";
import Image from "next/image";
import { checkDue, snoozeRinging, stopRinging, useClockState, SNOOZE_MINUTES, type Ringing } from "@/lib/clock";
import { playTune } from "@/lib/tunes";

/** Stop ringing on its own after this long, like macOS does. */
const MAX_RING_MS = 5 * 60_000;

export default function ClockService({ showAlert, onRing }: { showAlert: boolean; onRing?: (ringing: Ringing) => void }) {
  const { ringing } = useClockState();

  useEffect(() => {
    const tick = () => {
      const due = checkDue();
      if (due) onRing?.(due);
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [onRing]);

  useEffect(() => {
    if (!ringing) return;
    const stop = playTune(ringing.tuneId, { loop: true });
    const giveUp = window.setTimeout(stopRinging, MAX_RING_MS);
    return () => { stop(); window.clearTimeout(giveUp); };
  }, [ringing]);

  if (!ringing || !showAlert) return null;
  return (
    <div className="clock-alert" role="alertdialog" aria-label={`${ringing.title} ${ringing.subtitle}`}>
      <Image src="/img/icons/clock.png" alt="" width={40} height={40} />
      <div className="clock-alert-text">
        <strong>{ringing.title}</strong>
        <span>{ringing.subtitle}</span>
      </div>
      <div className="clock-alert-buttons">
        {ringing.canSnooze && <button type="button" onClick={snoozeRinging} title={`Ring again in ${SNOOZE_MINUTES} minutes`}>Snooze</button>}
        <button type="button" className="is-primary" onClick={stopRinging} autoFocus>Stop</button>
      </div>
    </div>
  );
}
