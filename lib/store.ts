"use client";

// A small external store, for state that has to outlive whatever is showing it: a song that plays on after the Music
// window closes, say, or the flashlight, which has a button in three places. What's kept here lasts for the visit.
// (Settings, the clock and the calendar have stores of their own, saved to localStorage.)

import { useSyncExternalStore } from "react";

export type Store<T extends object> = {
  get: () => T;
  /** What the server renders, and the browser too until it has taken over. */
  initial: () => T;
  set: (change: Partial<T> | ((state: T) => Partial<T>)) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createStore<T extends object>(initial: T): Store<T> {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    initial: () => initial,
    set(change) {
      current = { ...current, ...(typeof change === "function" ? change(current) : change) };
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** What `select` picks out of a store, kept up to date. Pick something that stays the same until it changes: a string,
 *  a number, or an object the store itself holds. */
export function useStore<T extends object, S>(store: Store<T>, select: (state: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => select(store.get()), () => select(store.initial()));
}
