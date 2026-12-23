"use client";

import { useSyncExternalStore } from "react";

// ─── Options ─────────────────────────────────────────────────────────────────
export type Appearance = "light" | "dark" | "auto";

export type SettingsPanelId =
  | "wifi"
  | "bluetooth"
  | "notifications"
  | "sound"
  | "appearance"
  | "desktop-dock"
  | "displays"
  | "wallpaper"
  | "lock-screen"
  | "about"
  | "account";

export const ACCENT_COLORS = [
  { name: "Blue", value: "#0a84ff" },
  { name: "Purple", value: "#a55eea" },
  { name: "Pink", value: "#ff2d55" },
  { name: "Red", value: "#ff453a" },
  { name: "Orange", value: "#ff9f0a" },
  { name: "Yellow", value: "#ffcc00" },
  { name: "Green", value: "#30d158" },
  { name: "Graphite", value: "#8e8e93" },
] as const;

export type Wallpaper = {
  id: string;
  name: string;
  light: string;
  /** Used in Dark appearance. Wallpapers with both are "dynamic". */
  dark?: string;
};

export const WALLPAPERS: Wallpaper[] = [
  { id: "forest", name: "Redwoods", light: "/wallpapers/forest.jpg" },
  { id: "tahoe", name: "macOS Tahoe", light: "/wallpapers/macOS_Tahoe_LightDefault.jpg", dark: "/wallpapers/macOS_Tahoe_DefaultDark.jpg" },
  { id: "tahoe-default", name: "Tahoe Default", light: "/wallpapers/macOS_Tahoe_Default.jpg" },
  { id: "tahoe-beach", name: "Tahoe Beach", light: "/wallpapers/DefaultAerial_Tahoe_Beach.jpg" },
  { id: "tahoe-day-night", name: "Tahoe Day & Night", light: "/wallpapers/tahoe-day.png", dark: "/wallpapers/tahoe-night.png" },
  { id: "ventura", name: "macOS Ventura", light: "/wallpapers/ventura-light.jpg", dark: "/wallpapers/ventura-dark.jpg" },
];

export const getWallpaper = (id: string) => WALLPAPERS.find((item) => item.id === id) ?? WALLPAPERS[0];

// ─── Settings ────────────────────────────────────────────────────────────────
export type Settings = {
  appearance: Appearance;
  accent: string;
  wallpaper: string;
  brightness: number;
  nightShift: boolean;
  volume: number;
  wifi: boolean;
  bluetooth: boolean;
  airdrop: boolean;
  focusMode: boolean;
  dockSize: number;
  dockMagnification: boolean;
  /** Extra scale at the pointer, 0–1. */
  dockMagnificationAmount: number;
  showWidgets: boolean;
  showDesktopIcons: boolean;
  /** The order of the icons on the desktop. */
  desktopSort: "none" | "name" | "kind";
  /** Skip the boot animation and sign-in on the next visit. */
  skipStartup: boolean;
  /** Panel System Settings opens on. */
  settingsPanel: SettingsPanelId;
};

export const DEFAULT_SETTINGS: Settings = {
  appearance: "light",
  accent: "#0a84ff",
  wallpaper: "forest",
  brightness: 100,
  nightShift: false,
  volume: 70,
  wifi: true,
  bluetooth: true,
  airdrop: false,
  focusMode: false,
  dockSize: 56,
  dockMagnification: true,
  dockMagnificationAmount: 0.55,
  showWidgets: true,
  showDesktopIcons: true,
  desktopSort: "none",
  skipStartup: false,
  settingsPanel: "appearance",
};

// A tiny external store: every component reads the same settings, and changes persist to localStorage.
const STORAGE_KEY = "macos-portfolio:settings";
const listeners = new Set<() => void>();
let current: Settings = DEFAULT_SETTINGS;
let loaded = false;

function read(): Settings {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) current = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
    } catch {
      current = DEFAULT_SETTINGS;
    }
  }
  return current;
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...read(), ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Private mode or storage full: keep the change for this visit only.
  }
  listeners.forEach((listener) => listener());
}

export function resetSettings() {
  updateSettings(DEFAULT_SETTINGS);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** Current settings. The server render uses the defaults; the browser then switches to the saved values. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_SETTINGS);
}

// ─── System dark mode (for "Auto") ───────────────────────────────────────────
const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");
const subscribeSystemDark = (listener: () => void) => {
  const query = darkQuery();
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

/** True when the desktop should render dark, resolving "Auto" against the system setting. */
export function useIsDark(): boolean {
  const { appearance } = useSettings();
  const systemDark = useSyncExternalStore(subscribeSystemDark, () => darkQuery().matches, () => false);
  return appearance === "dark" || (appearance === "auto" && systemDark);
}

/** Settings right now, outside React (for event handlers and one-off checks after mount). */
export const getSettings = (): Settings => read();
/** Calls `listener` whenever a setting changes, outside React. Returns a function that stops it. */
export const onSettingsChange = subscribe;
