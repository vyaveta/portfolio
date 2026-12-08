"use client";

import { useEffect, useRef } from "react";

// Back on a phone (Android's back gesture or button, or the back swipe in a phone's browser) steps out of
// whatever is open: Notification Center, a note, a Settings page, the app. At the Home Screen it takes one
// more press, which asks for another before the site goes.
//
// Everything open is a layer here, holding as many Back presses as it has steps (a folder path holds one
// per folder). Each press held is caught twice over:
//  - by a CloseWatcher, where the browser has them. Chrome on Android hands its back gesture to these
//    rather than going back in history.
//  - by a history entry for this same page, for the rest (Safari's back swipe). Back pops one, and the
//    deepest layer steps back to match.
// Browsers skip history entries, and lump close watchers together, when a page adds them without a tap
// first: that's what stops sites trapping Back. So both are added only as things open, which follows a
// tap, and never put back after a Back press, which is why a layer holds all its steps up front.
// Only phone code registers layers, so the laptop's history is never touched.

/** How deep a layer sits. Back steps out of the deepest first. `home` is the Home Screen itself. */
export const BACK_LEVEL = { home: 0, app: 1, page: 2, overlay: 3 } as const;

type Layer = { level: number; order: number; steps: number; back: () => void };
type CloseWatcherLike = { onclose: (() => void) | null; destroy: () => void };
type CloseWatcherConstructor = new () => CloseWatcherLike;

const DEPTH = "phoneBackDepth";
const layers: Layer[] = [];
const watchers: CloseWatcherLike[] = [];
let order = 0;
/** How many of our entries sit above the page's own in history, as far as we know. */
let depth = 0;
/** Where a history.go() of ours is heading, until its popstate arrives. */
let heading: number | null = null;
let pending = false;
let started = false;

const held = () => layers.reduce((sum, layer) => sum + layer.steps, 0);

const depthOf = (state: unknown) => {
  const value = (state as Record<string, unknown> | null)?.[DEPTH];
  return typeof value === "number" ? value : 0;
};

/** One Back press: the deepest layer (the latest opened, among equals) steps back once. */
function stepBack() {
  let top: Layer | null = null;
  for (const layer of layers) {
    if (layer.steps > 0 && (!top || layer.level > top.level || (layer.level === top.level && layer.order > top.order))) top = layer;
  }
  if (!top) return;
  top.steps -= 1;
  top.back();
}

function createWatcher() {
  const Watcher = (window as Window & { CloseWatcher?: CloseWatcherConstructor }).CloseWatcher;
  if (!Watcher) return null;
  try {
    const watcher = new Watcher();
    watcher.onclose = () => {
      const index = watchers.indexOf(watcher);
      if (index >= 0) watchers.splice(index, 1);
      stepBack();
      scheduleSync();
    };
    return watcher;
  } catch {
    return null;
  }
}

/** Matches the watchers and history entries to the presses the layers hold. */
function sync() {
  pending = false;
  const want = held();
  while (watchers.length > want) watchers.pop()?.destroy();
  while (watchers.length < want) {
    const watcher = createWatcher();
    if (!watcher) break;
    watchers.push(watcher);
  }
  // History catches up once our last history.go() has landed.
  if (heading !== null) return;
  if (want < depth) {
    heading = want;
    window.history.go(want - depth);
    return;
  }
  while (depth < want) {
    depth += 1;
    window.history.pushState({ [DEPTH]: depth }, "");
  }
}

/** Settles once React has finished, so a layer that closes as another opens (an app opened from
 *  Notification Center, say) hands its presses over rather than dropping them and adding them again. */
function scheduleSync() {
  if (pending) return;
  pending = true;
  window.setTimeout(sync, 0);
}

function onPopState(event: PopStateEvent) {
  const landed = depthOf(event.state);
  const from = heading ?? depth;
  const ours = heading !== null && landed === heading;
  heading = null;
  depth = landed;
  // Not our own history.go(): the visitor went back, so step back once for every entry they left.
  if (!ours) for (let left = from - landed; left > 0; left -= 1) stepBack();
  scheduleSync();
}

/** Escape already closes what it should on the phone, so it mustn't count as Back as well (which it
 *  would, to a CloseWatcher). */
function onKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape" && held() > 0) event.preventDefault();
}

function start() {
  if (started) return;
  started = true;
  // After a reload with something open we may be on one of our own entries.
  depth = depthOf(window.history.state);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("keydown", onKeyDown, true);
}

/**
 * Holds `steps` Back presses for this layer (`true` is one, `false` or 0 none): each press calls `back`,
 * which should take it one step back, and close it after the last.
 */
export function usePhoneBack(steps: number | boolean, back: () => void, level: number) {
  const count = typeof steps === "number" ? Math.max(0, Math.floor(steps)) : Number(steps);
  const open = count > 0;
  const backRef = useRef(back);
  const layerRef = useRef<Layer | null>(null);
  useEffect(() => { backRef.current = back; });

  // One layer for as long as it's open, so it keeps its place among layers of the same level.
  useEffect(() => {
    if (!open) return;
    start();
    const layer: Layer = { level, order: order++, steps: 0, back: () => backRef.current() };
    layers.push(layer);
    layerRef.current = layer;
    return () => {
      const index = layers.indexOf(layer);
      if (index >= 0) layers.splice(index, 1);
      layerRef.current = null;
      scheduleSync();
    };
  }, [open, level]);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || layer.steps === count) return;
    layer.steps = count;
    scheduleSync();
  }, [count, open, level]);
}
