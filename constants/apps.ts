// Single source of truth for every app on the desktop.
// Dock, desktop icons, Spotlight, Launchpad, mobile home and the window manager all read this list.

export type AppId =
  | "finder"
  | "launchpad"
  | "safari"
  | "photos"
  | "contact"
  | "terminal"
  | "spotify"
  | "notes"
  | "calculator"
  | "resume"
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
  defaultSize: { width: number; height: number };
  minSize?: { width: number; height: number };
  /** Extra class on the window element, used by the app's own CSS. */
  windowClassName?: string;
};

const standard = { width: 900, height: 600 };

export const APPS: AppDefinition[] = [
  { id: "finder", name: "Finder", desktopLabel: "Portfolio", icon: "/img/icons/finder.png", dock: 1, onDesktop: true, defaultSize: standard, minSize: { width: 600, height: 400 }, windowClassName: "finder-window" },
  { id: "launchpad", name: "Launchpad", icon: "/img/icons/launchpad.png", dock: 2, system: true, defaultSize: standard },
  { id: "safari", name: "Articles", icon: "/img/icons/safari.png", dock: 3, onDesktop: true, defaultSize: standard, minSize: { width: 520, height: 360 }, windowClassName: "safari-window" },
  { id: "photos", name: "Gallery", icon: "/img/icons/photos.png", dock: 4, onDesktop: true, defaultSize: { width: 720, height: 480 } },
  { id: "contact", name: "Contact", icon: "/images/contact.png", dock: 5, onDesktop: true, defaultSize: { width: 720, height: 480 } },
  { id: "terminal", name: "Skills", icon: "/img/icons/terminal.png", dock: 6, defaultSize: { width: 720, height: 480 }, minSize: { width: 420, height: 260 }, windowClassName: "terminal-window" },
  { id: "spotify", name: "Spotify", icon: "/img/icons/spotify.png", dock: 7, onDesktop: true, defaultSize: standard, minSize: { width: 480, height: 360 }, windowClassName: "spotify-window" },
  { id: "notes", name: "Notes", icon: "/img/icons/notes.png", dock: 8, onDesktop: true, defaultSize: { width: 850, height: 550 }, minSize: { width: 600, height: 400 }, windowClassName: "notes-window" },
  { id: "calculator", name: "Calculator", icon: "/img/icons/calculator.png", dock: 9, defaultSize: { width: 380, height: 540 }, minSize: { width: 300, height: 420 }, windowClassName: "calculator-window" },
  { id: "resume", name: "Resume", icon: "/img/icons/sf-icons/pdf.svg", defaultSize: { width: 720, height: 480 } },
  { id: "system-settings", name: "System Settings", icon: "/img/icons/settings.png", defaultSize: { width: 720, height: 480 } },
  { id: "app-store", name: "App Store", icon: "/img/icons/app-store.png", defaultSize: { width: 720, height: 480 } },
  { id: "trash", name: "Trash", icon: "/images/trash.png", dock: 100, system: true, defaultSize: standard },
];

export const getApp = (id: string) => APPS.find((app) => app.id === id);

/** Apps that open a window: what Spotlight, Launchpad and the mobile home screen list. */
export const LAUNCHABLE_APPS = APPS.filter((app) => !app.system);

export const DOCK_APPS = APPS.filter((app) => app.dock !== undefined).sort((a, b) => a.dock! - b.dock!);

export const DESKTOP_APPS = APPS.filter((app) => app.onDesktop);

// ─── Desktop layout (px) ─────────────────────────────────────────────────────
export const MENU_BAR_HEIGHT = 32;
/** Space kept free above the bottom edge for the Dock when a window is zoomed. */
export const DOCK_RESERVED_HEIGHT = 88;
/** Windows stack from this z-index upward; the Dock (50) and menu bar (100) stay on top. */
export const WINDOW_Z_BASE = 20;
