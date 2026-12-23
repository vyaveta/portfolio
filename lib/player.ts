"use client";

// How the rest of the desktop asks the Player to play something. A window opens with no message of its own, so
// Finder, Résumé and Siri leave a request here and then open the Player, which picks it up as it opens
// (or straight away, if it is already open).

import { useEffect, useSyncExternalStore } from "react";

export type PlayRequest = {
  /** Counts up, so the Player can tell a new request from one it has already carried out. */
  id: number;
  videoId: string;
  /** Where to start, in seconds. */
  at: number;
  autoplay: boolean;
  /** When it was made. A request nobody picked up for a while is dropped rather than played much later. */
  madeAt: number;
};

const STALE_AFTER = 15_000;

let request: PlayRequest | null = null;
let handled = 0;
let counter = 0;
const listeners = new Set<() => void>();

/** Ask the Player to play a video. The caller opens the Player afterwards. */
export function requestVideo(videoId: string, options: { at?: number; autoplay?: boolean } = {}) {
  request = { id: ++counter, videoId, at: Math.max(0, options.at ?? 0), autoplay: options.autoplay ?? true, madeAt: Date.now() };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** The latest request. */
export function usePlayRequest(): PlayRequest | null {
  return useSyncExternalStore(subscribe, () => request, () => null);
}

/** True once for each request that is still fresh, so reopening the Player later doesn't replay an old one. */
export function claimRequest(item: PlayRequest): boolean {
  if (item.id <= handled) return false;
  handled = item.id;
  return Date.now() - item.madeAt < STALE_AFTER;
}

// ─── One thing playing at a time ─────────────────────────────────────────────
// Music and the Player both make sound. Whichever starts last tells the other to pause, as the Now Playing
// control on a Mac does.
const PLAYBACK_EVENT = "portfolio:playback";

export const announcePlayback = (source: string) => window.dispatchEvent(new CustomEvent(PLAYBACK_EVENT, { detail: source }));

/** Runs `pause` when something other than `source` starts playing. Returns a function that stops listening. */
export function onOthersPlaying(source: string, pause: () => void) {
  const onPlayback = (event: Event) => { if ((event as CustomEvent<string>).detail !== source) pause(); };
  window.addEventListener(PLAYBACK_EVENT, onPlayback);
  return () => window.removeEventListener(PLAYBACK_EVENT, onPlayback);
}

/** The same, for as long as a component is on screen. */
export function usePauseWhenOthersPlay(source: string, pause: () => void) {
  useEffect(() => onOthersPlaying(source, pause), [source, pause]);
}
