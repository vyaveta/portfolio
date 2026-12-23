"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

export function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  return now;
}

// One tick for everything that counts, so a timer never says two different things in two places.
let tickedAt = 0;
let interval = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  if (!listeners.size) interval = window.setInterval(() => { tickedAt = Date.now(); listeners.forEach((run) => run()); }, 250);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.clearInterval(interval);
  };
};
/** The last tick, or the time itself after a stretch when nothing was counting. */
const read = () => {
  const time = Date.now();
  if (time - tickedAt > 600) tickedAt = time;
  return tickedAt;
};
const never = () => () => {};

/** The time in ms, four times a second while `active`, so a timer's or stopwatch's seconds turn over when they should. */
export const useNow = (active: boolean) => useSyncExternalStore(active ? subscribe : never, read, () => 0);
