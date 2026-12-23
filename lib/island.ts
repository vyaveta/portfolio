"use client";

// Short alerts in the Dynamic Island: Face ID, Focus switching on, the charger going in. Anything can show one; the
// island (components/phone-island.tsx) draws it, and it goes by itself. What keeps running there (music, timers) isn't
// an alert: the island reads that from the music, clock and flashlight stores.

import { createStore, useStore } from "@/lib/store";

export type IslandAlert =
  | { kind: "face-id" }
  | { kind: "focus"; on: boolean }
  | { kind: "charging"; level: number }
  | { kind: "low-battery"; level: number }
  /** Back was pressed at the Home Screen: once more leaves the site. */
  | { kind: "exit" };

export type ShownAlert = IslandAlert & { id: number };

const store = createStore<{ alert: ShownAlert | null }>({ alert: null });
let counter = 0;
let timer = 0;

export const useIslandAlert = (): ShownAlert | null => useStore(store, (state) => state.alert);

/** Shows an alert for a while. A newer one takes its place. */
export function showIslandAlert(alert: IslandAlert, ms = 2400) {
  window.clearTimeout(timer);
  store.set({ alert: { ...alert, id: ++counter } });
  timer = window.setTimeout(() => store.set({ alert: null }), ms);
}

/** Puts an alert away early (only if it's of this kind, when one is given). */
export function clearIslandAlert(kind?: IslandAlert["kind"]) {
  const { alert } = store.get();
  if (!alert || (kind && alert.kind !== kind)) return;
  window.clearTimeout(timer);
  store.set({ alert: null });
}
