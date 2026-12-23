"use client";

// The phone's flashlight. One light with several buttons (the Lock Screen, Notification Center, Control Center and the
// Dynamic Island), so they all agree on whether it's on. It can't reach the phone's real flash, which a web page only
// gets by asking for the camera, so it lights up the top of the screen instead (.phone-torch in app/island.css).

import { createStore, useStore } from "@/lib/store";

type Torch = { on: boolean; /** Brightness, 0–1. */ level: number; /** Counts up each time it's switched on. */ run: number };

const store = createStore<Torch>({ on: false, level: 0.7, run: 0 });

export const useTorch = (): Torch => useStore(store, (state) => state);
export const setTorch = (on: boolean) => store.set(({ run }) => ({ on, run: on ? run + 1 : run }));
export const toggleTorch = () => setTorch(!store.get().on);
export const setTorchLevel = (level: number) => store.set({ level: Math.min(1, Math.max(0.1, level)) });
