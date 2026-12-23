"use client";

// Opening an app at a particular place: Finder at a project's folder, the App Store at a project, System Settings at
// a pane. A window opens with no message of its own, so whoever wants it leaves a request here and then opens the app,
// which goes there as it opens (or straight away, if it's already open). Videos have their own version of this, with
// a time to start at (lib/player.ts).

import { useLayoutEffect, useRef } from "react";
import type { AppId } from "@/constants/apps";
import { createStore } from "@/lib/store";

/** A request nobody picked up for this long is dropped, rather than carried out much later. */
const STALE_AFTER = 15_000;

const store = createStore<{ request: { app: AppId; place: string; madeAt: number } | null }>({ request: null });

/** Asks `app` to open at `place`. The caller opens the app afterwards. */
export const requestPlace = (app: AppId, place: string) => store.set({ request: { app, place, madeAt: Date.now() } });

/** Runs `go` with each place this app is asked to open at. */
export function usePlaceRequest(app: AppId, go: (place: string) => void) {
  const goRef = useRef(go);
  useLayoutEffect(() => { goRef.current = go; });
  // Before the first paint, so an app that's just opening doesn't show somewhere else first.
  useLayoutEffect(() => {
    const check = () => {
      const { request } = store.get();
      if (request?.app !== app) return;
      store.set({ request: null });
      if (Date.now() - request.madeAt < STALE_AFTER) goRef.current(request.place);
    };
    check();
    return store.subscribe(check);
  }, [app]);
}
