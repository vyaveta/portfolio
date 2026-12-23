// Single source of truth for every app on the desktop.
// Dock, desktop icons, Spotlight, Launchpad, mobile home and the window manager all read this list.

import { PROFILE } from "@/constants/profile";

export type AppId =
  | "finder"
  | "launchpad"
  | "safari"
  | "photos"
  | "contact"
  | "github"
  | "linkedin"
  | "terminal"
  | "spotify"
  | "music"
  | "siri"
  | "notes"
  | "calculator"
  | "clock"
  | "calendar"
  | "resume"
  | "player"
  | "mission-control"
  | "system-settings"
  | "app-store"
  | "trash";

export type AppDefinition = {
  id: AppId;
  /** App name: shown in the menu bar, Dock tooltip, Spotlight and Launchpad. */
  name: string;
  /** Label under the desktop icon, when it differs from `name`. */
  desktopLabel?: string;
  icon: string;
  /** Position in the Dock (left to right). Omit to keep the app out of the Dock. */
  dock?: number;
  onDesktop?: boolean;
  /** Not a window (Launchpad, Trash): hidden from Spotlight/Launchpad lists. */
  system?: boolean;
  /** Works on windows (Mission Control), so a phone, which has none, leaves it off its Home Screen and search. */
  desktopOnly?: boolean;
  defaultSize: { width: number; height: number };
  minSize?: { width: number; height: number };
  /** A link, not a window: opening the app opens this address in a new tab. */
  url?: string;
  /** Extra class on the window element, used by the app's own CSS. */
  windowClassName?: string;
};

const standard = { width: 900, height: 600 };

export const APPS: AppDefinition[] = [
  { id: "finder", name: "Finder", desktopLabel: "Portfolio", icon: "/img/icons/finder.png", dock: 1, onDesktop: true, defaultSize: standard, minSize: { width: 600, height: 400 }, windowClassName: "finder-window" },
  { id: "launchpad", name: "Launchpad", icon: "/img/icons/launchpad.png", dock: 2, system: true, defaultSize: standard },
  { id: "safari", name: "Articles", icon: "/img/icons/safari.png", dock: 3, onDesktop: true, defaultSize: standard, minSize: { width: 520, height: 360 }, windowClassName: "safari-window" },
  { id: "photos", name: "Gallery", icon: "/img/icons/photos.png", dock: 4, onDesktop: true, defaultSize: { width: 940, height: 600 }, minSize: { width: 560, height: 380 }, windowClassName: "gallery-window" },
  { id: "contact", name: "Contacts", desktopLabel: "Contact", icon: "/images/contact.png", dock: 5, onDesktop: true, defaultSize: { width: 760, height: 560 }, minSize: { width: 620, height: 460 }, windowClassName: "contacts-window" },
  // Links to Adwaith's profiles: clicking opens the real site in a new tab.
  { id: "github", name: "GitHub", icon: "/img/icons/github.png", url: PROFILE.github, dock: 5.2, onDesktop: true, defaultSize: standard },
  { id: "linkedin", name: "LinkedIn", icon: "/img/icons/linkedin.svg", url: PROFILE.linkedin, dock: 5.4, onDesktop: true, defaultSize: standard },
  { id: "terminal", name: "Skills", icon: "/img/icons/terminal.png", dock: 6, defaultSize: { width: 720, height: 480 }, minSize: { width: 420, height: 260 }, windowClassName: "terminal-window" },
  { id: "spotify", name: "Spotify", icon: "/img/icons/spotify.png", dock: 7, onDesktop: true, defaultSize: standard, minSize: { width: 480, height: 360 }, windowClassName: "spotify-window" },
  { id: "music", name: "Music", icon: "/img/icons/music.png", dock: 7.5, onDesktop: true, defaultSize: { width: 1000, height: 640 }, minSize: { width: 780, height: 460 }, windowClassName: "music-window" },
  // Siri is an overlay, not a window: os-experience opens it like Launchpad.
  { id: "siri", name: "Siri", icon: "/img/icons/siri.png", dock: 7.8, defaultSize: standard },
  { id: "notes", name: "Notes", icon: "/img/icons/notes.png", dock: 8, onDesktop: true, defaultSize: { width: 940, height: 580 }, minSize: { width: 760, height: 420 }, windowClassName: "notes-window" },
  // Not on the desktop: its two columns of icons are full, and the Calendar widget there opens it.
  { id: "calendar", name: "Calendar", icon: "/img/icons/calendar.png", dock: 8.5, defaultSize: { width: 1000, height: 660 }, minSize: { width: 640, height: 440 }, windowClassName: "calendar-window" },
  { id: "calculator", name: "Calculator", icon: "/img/icons/calculator.png", dock: 9, defaultSize: { width: 260, height: 410 }, minSize: { width: 240, height: 380 }, windowClassName: "calculator-window" },
  { id: "clock", name: "Clock", icon: "/img/icons/clock.png", dock: 9.5, onDesktop: true, defaultSize: { width: 760, height: 540 }, minSize: { width: 600, height: 440 }, windowClassName: "clock-window" },
  // The iPhone Home Screen paints the plain glyph in sf-icons/pdf.svg on a white tile instead (TILES in components/phone-icon.tsx).
  { id: "resume", name: "Resume", icon: "/img/icons/pdf-file.svg", defaultSize: { width: 760, height: 640 }, minSize: { width: 440, height: 360 } },
  // Opened from Finder, Resume, the desktop or Siri to watch a video; Spotlight and Launchpad find it too. Not in the Dock.
  { id: "player", name: "Player", icon: "/img/icons/player.svg", defaultSize: { width: 960, height: 540 }, minSize: { width: 480, height: 300 }, windowClassName: "player-window" },
  // An overlay over the windows, not a window: os-experience opens it with F3, like Launchpad with F4.
  { id: "mission-control", name: "Mission Control", icon: "/img/icons/mission-control.svg", desktopOnly: true, defaultSize: standard },
  { id: "system-settings", name: "System Settings", icon: "/img/icons/settings.png", dock: 10, defaultSize: { width: 800, height: 560 }, minSize: { width: 680, height: 440 }, windowClassName: "settings-window" },
  { id: "app-store", name: "App Store", icon: "/img/icons/app-store.png", dock: 2.5, defaultSize: { width: 1020, height: 660 }, minSize: { width: 680, height: 440 }, windowClassName: "store-window" },
  { id: "trash", name: "Trash", icon: "/images/trash.png", dock: 100, system: true, defaultSize: standard },
];

export const getApp = (id: string) => APPS.find((app) => app.id === id);

/** Apps that open a window: what Spotlight, Launchpad and the mobile home screen list. */
export const LAUNCHABLE_APPS = APPS.filter((app) => !app.system);

/** What a phone's Home Screen and search list: the apps that work without windows. */
export const PHONE_APPS = LAUNCHABLE_APPS.filter((app) => !app.desktopOnly);

export const DOCK_APPS = APPS.filter((app) => app.dock !== undefined).sort((a, b) => a.dock! - b.dock!);

export const DESKTOP_APPS = APPS.filter((app) => app.onDesktop);

// ─── Desktop layout (px) ─────────────────────────────────────────────────────
export const MENU_BAR_HEIGHT = 32;
/** Space kept free above the bottom edge for the Dock when a window is zoomed. */
export const DOCK_RESERVED_HEIGHT = 88;
/** Windows stack from this z-index upward; the Dock (50) and menu bar (100) stay on top. */
export const WINDOW_Z_BASE = 20;
