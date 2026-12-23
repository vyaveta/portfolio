"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { getApp, MENU_BAR_HEIGHT, type AppId } from "@/constants/apps";
import { MAX_DESKTOPS, publishDesktops } from "@/lib/desktops";
import { centerGeometry, tileGeometry, type Tile } from "@/lib/tiling";

export type Geometry = { x: number; y: number; width: number; height: number };

export type WindowState = Geometry & {
  id: string;
  appId: AppId;
  openedAt: number;
  minimized: boolean;
  maximized: boolean;
  /** The desktop it is on: 0 is Desktop 1. */
  desktop: number;
  /** Where it was before it was tiled, to go back to. Gone once it's moved or resized by hand. */
  before?: Geometry;
};

type State = {
  /** Stacking order: the last window is on top. */
  windows: WindowState[];
  /** A window on the desktop being shown, or nothing. */
  focusedId: string | null;
  /** How many desktops there are, and which one is showing (0 is Desktop 1). */
  desktops: number;
  desktop: number;
  /** True for a moment after switching desktops, while the one just left has its windows slide away. */
  sliding: boolean;
};

type Viewport = { width: number; height: number };

type Action =
  | { type: "open"; window: Omit<WindowState, "desktop"> }
  | { type: "focus"; id: string }
  | { type: "close"; id: string }
  | { type: "closeAll" }
  | { type: "minimize"; id: string }
  | { type: "restore"; id: string }
  | { type: "toggleMaximize"; id: string }
  | { type: "setGeometry"; id: string; geometry: Partial<Geometry> }
  | { type: "tile"; id: string; geometry: Geometry }
  | { type: "untile"; id: string }
  | { type: "blur" }
  | { type: "clampAll"; viewport: Viewport }
  | { type: "switchDesktop"; index: number }
  | { type: "addDesktop"; show: boolean }
  | { type: "removeDesktop"; index: number }
  | { type: "moveWindow"; id: string; desktop: number | "new" }
  | { type: "endSlide" };

const START: State = { windows: [], focusedId: null, desktops: 1, desktop: 0, sliding: false };

const STORAGE_PREFIX = "macos-portfolio:window:";
const CASCADE_STEP = 26;

const viewport = (): Viewport => ({ width: window.innerWidth, height: window.innerHeight });

/** Keep a window reachable: below the menu bar, inside the screen, with part of the title bar visible. */
export function clampGeometry(geometry: Geometry, view: Viewport): Geometry {
  const width = Math.min(geometry.width, view.width - 16);
  const height = Math.min(geometry.height, view.height - MENU_BAR_HEIGHT - 16);
  const x = Math.min(Math.max(geometry.x, 100 - width), view.width - 100);
  const y = Math.min(Math.max(geometry.y, MENU_BAR_HEIGHT), view.height - 48);
  return { x, y, width, height };
}

/** The window that should have focus on a desktop: its top one that isn't minimized. */
const topOn = (windows: WindowState[], desktop: number, excludeId?: string) =>
  [...windows].reverse().find((item) => item.desktop === desktop && !item.minimized && item.id !== excludeId)?.id ?? null;

const bringToFront = (windows: WindowState[], id: string, patch: Partial<WindowState> = {}) => {
  const target = windows.find((item) => item.id === id);
  if (!target) return windows;
  return [...windows.filter((item) => item.id !== id), { ...target, ...patch }];
};

/** Showing a desktop: which one, and whether that is a change (so the one being left slides away). */
const showing = (state: State, desktop: number): Pick<State, "desktop" | "sliding"> =>
  desktop === state.desktop ? { desktop: state.desktop, sliding: state.sliding } : { desktop, sliding: true };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "open":
      // A new window opens on the desktop you are looking at.
      return { ...state, windows: [...state.windows, { ...action.window, desktop: state.desktop }], focusedId: action.window.id };
    case "focus": {
      const target = state.windows.find((item) => item.id === action.id);
      if (!target) return state;
      if (state.focusedId === action.id && state.windows.at(-1)?.id === action.id && target.desktop === state.desktop) return state;
      // Bringing forward a window that is on another desktop takes you there, as clicking its Dock icon does on a Mac.
      return { ...state, ...showing(state, target.desktop), windows: bringToFront(state.windows, action.id), focusedId: action.id };
    }
    case "close": {
      const windows = state.windows.filter((item) => item.id !== action.id);
      return { ...state, windows, focusedId: state.focusedId === action.id ? topOn(windows, state.desktop) : state.focusedId };
    }
    case "closeAll":
      // Shutting down or restarting ends the session, desktops included.
      return START;
    case "minimize": {
      const windows = state.windows.map((item) => (item.id === action.id ? { ...item, minimized: true } : item));
      return { ...state, windows, focusedId: state.focusedId === action.id ? topOn(windows, state.desktop, action.id) : state.focusedId };
    }
    case "restore": {
      const target = state.windows.find((item) => item.id === action.id);
      if (!target) return state;
      return { ...state, ...showing(state, target.desktop), windows: bringToFront(state.windows, action.id, { minimized: false }), focusedId: action.id };
    }
    case "toggleMaximize":
      return {
        ...state,
        windows: state.windows.map((item) => (item.id === action.id ? { ...item, maximized: !item.maximized } : item)),
        focusedId: action.id,
      };
    case "setGeometry":
      return {
        ...state,
        windows: state.windows.map((item) => (item.id === action.id ? { ...item, ...action.geometry, maximized: false, before: undefined } : item)),
      };
    case "tile":
      return {
        ...state,
        windows: state.windows.map((item) => {
          if (item.id !== action.id) return item;
          const { x, y, width, height } = item;
          return { ...item, ...action.geometry, maximized: false, minimized: false, before: item.before ?? { x, y, width, height } };
        }),
      };
    case "untile":
      return {
        ...state,
        windows: state.windows.map((item) => (item.id === action.id && item.before ? { ...item, ...item.before, maximized: false, before: undefined } : item)),
      };
    case "blur":
      return state.focusedId === null ? state : { ...state, focusedId: null };
    case "clampAll":
      return {
        ...state,
        windows: state.windows.map((item) => ({ ...item, ...clampGeometry(item, action.viewport) })),
      };
    case "switchDesktop": {
      const desktop = Math.min(Math.max(Math.round(action.index), 0), state.desktops - 1);
      if (desktop === state.desktop) return state;
      return { ...state, desktop, sliding: true, focusedId: topOn(state.windows, desktop) };
    }
    case "addDesktop": {
      if (state.desktops >= MAX_DESKTOPS) return state;
      const added = { ...state, desktops: state.desktops + 1 };
      // The new desktop is the last one, and nothing is on it yet.
      return action.show ? { ...added, desktop: state.desktops, sliding: true, focusedId: null } : added;
    }
    case "removeDesktop": {
      const { index } = action;
      if (state.desktops <= 1 || index < 0 || index >= state.desktops) return state;
      // Its windows move to the desktop before it (the first desktop's go to the next one), and later desktops shift down.
      const into = index > 0 ? index - 1 : 1;
      const shift = (desktop: number) => (desktop > index ? desktop - 1 : desktop);
      const windows = state.windows.map((item) => ({ ...item, desktop: shift(item.desktop === index ? into : item.desktop) }));
      const desktop = shift(state.desktop === index ? into : state.desktop);
      const keepsFocus = windows.some((item) => item.id === state.focusedId && item.desktop === desktop && !item.minimized);
      return { ...state, windows, desktops: state.desktops - 1, desktop, focusedId: keepsFocus ? state.focusedId : topOn(windows, desktop) };
    }
    case "moveWindow": {
      const target = state.windows.find((item) => item.id === action.id);
      if (!target) return state;
      let desktops = state.desktops;
      let to: number;
      if (action.desktop === "new") {
        if (desktops >= MAX_DESKTOPS) return state;
        to = desktops;
        desktops += 1;
      } else {
        to = Math.min(Math.max(Math.round(action.desktop), 0), desktops - 1);
      }
      if (to === target.desktop) return state;
      const windows = state.windows.map((item) => (item.id === action.id ? { ...item, desktop: to } : item));
      // A window sent away stops being the one in front of you.
      const focusedId = state.focusedId === action.id && to !== state.desktop ? topOn(windows, state.desktop) : state.focusedId;
      return { ...state, windows, desktops, focusedId };
    }
    case "endSlide":
      return state.sliding ? { ...state, sliding: false } : state;
  }
}

function loadGeometry(appId: AppId): Geometry | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + appId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Geometry;
    return [parsed.x, parsed.y, parsed.width, parsed.height].every(Number.isFinite) ? parsed : null;
  } catch {
    return null;
  }
}

/** Animated close/minimize, registered by each mounted <Window>. */
export type WindowControls = { close: () => void; minimize: () => void };

type WindowManager = {
  windows: WindowState[];
  focusedId: string | null;
  focusedWindow: WindowState | null;
  /** Opens the app, or brings its window forward (restoring it if minimized). Returns true if it was launched fresh. */
  openApp: (appId: AppId) => boolean;
  focusWindow: (id: string) => void;
  closeWindow: (id: string) => void;
  closeAll: () => void;
  minimizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  toggleMaximize: (id: string) => void;
  setGeometry: (id: string, geometry: Partial<Geometry>) => void;
  /** Tiles a window against the edges of the screen, remembering where it was; `untileWindow` puts it back. */
  tileWindow: (id: string, tile: Tile) => void;
  untileWindow: (id: string) => void;
  /** Moves a window to the middle of the screen, at its own size: a tiled one gets the size it had before. */
  centerWindow: (id: string) => void;
  blur: () => void;
  isRunning: (appId: AppId) => boolean;
  /** Mission Control (F3): every window shrunk side by side, to pick one. */
  missionControl: boolean;
  setMissionControl: (open: boolean) => void;
  /** Desktops: how many there are, which one is showing (0 is Desktop 1), and whether the last switch is still sliding. */
  desktops: number;
  desktop: number;
  sliding: boolean;
  switchDesktop: (index: number) => void;
  /** Adds a desktop after the last one, and goes to it if `show` is set. */
  addDesktop: (show?: boolean) => void;
  /** Closes a desktop: its windows move to the one before it. */
  removeDesktop: (index: number) => void;
  /** Sends a window to a desktop, or to a new one. */
  moveWindow: (id: string, desktop: number | "new") => void;
  /** Used by <Window>: register its animated controls, and commit state once an animation ends. */
  registerControls: (id: string, controls: WindowControls) => () => void;
  commitClose: (id: string) => void;
  commitMinimize: (id: string) => void;
};

const WindowManagerContext = createContext<WindowManager | null>(null);

export function WindowManagerProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, START);
  const [missionControl, setMissionControl] = useState(false);
  const stateRef = useRef(state);
  const controlsRef = useRef(new Map<string, WindowControls>());
  useEffect(() => { stateRef.current = state; }, [state]);

  // Once the windows of the desktop just left have slid out of sight, they can be hidden for good. Switching again
  // restarts the wait.
  useEffect(() => {
    if (!state.sliding) return;
    const timer = window.setTimeout(() => dispatch({ type: "endSlide" }), 520);
    return () => window.clearTimeout(timer);
  }, [state.sliding, state.desktop]);

  // Siri answers questions about the desktops from this.
  useEffect(() => { publishDesktops(state.desktops, state.desktop); }, [state.desktops, state.desktop]);

  // A text box left focused in a window that has gone to another desktop would still be taking the keys.
  const shownRef = useRef(state.desktop);
  useEffect(() => {
    if (shownRef.current === state.desktop) return;
    shownRef.current = state.desktop;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest(".app-window")) active.blur();
  }, [state.desktop]);

  const switchDesktop = useCallback((index: number) => dispatch({ type: "switchDesktop", index }), []);
  const addDesktop = useCallback((show = false) => dispatch({ type: "addDesktop", show }), []);
  const removeDesktop = useCallback((index: number) => dispatch({ type: "removeDesktop", index }), []);
  const moveWindow = useCallback((id: string, desktop: number | "new") => dispatch({ type: "moveWindow", id, desktop }), []);

  // Keep windows on screen when the browser is resized.
  useEffect(() => {
    const onResize = () => dispatch({ type: "clampAll", viewport: viewport() });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Remember each app's last window position and size.
  useEffect(() => {
    for (const item of state.windows) {
      if (item.maximized || window.innerWidth <= 700) continue;
      // Tiled, it's the size it had before that counts.
      const { x, y, width, height } = item.before ?? item;
      localStorage.setItem(STORAGE_PREFIX + item.appId, JSON.stringify({ x, y, width, height }));
    }
  }, [state.windows]);

  const openApp = useCallback((appId: AppId) => {
    const current = stateRef.current;
    const existing = current.windows.find((item) => item.appId === appId);
    if (existing) {
      dispatch(existing.minimized ? { type: "restore", id: existing.id } : { type: "focus", id: existing.id });
      return false;
    }
    const app = getApp(appId);
    if (!app || app.url) return false;
    const view = viewport();
    const saved = loadGeometry(appId);
    const offset = (current.windows.length % 6) * CASCADE_STEP;
    const width = Math.min(app.defaultSize.width, view.width - 32);
    const height = Math.min(app.defaultSize.height, view.height - MENU_BAR_HEIGHT - 120);
    // A size saved while the browser was narrow can be smaller than the app allows: grow it back to the minimum.
    const geometry = saved ? {
      ...saved,
      width: Math.max(saved.width, app.minSize?.width ?? 0),
      height: Math.max(saved.height, app.minSize?.height ?? 0),
    } : {
      width,
      height,
      x: Math.round((view.width - width) / 2) + offset,
      y: Math.round(MENU_BAR_HEIGHT + (view.height - MENU_BAR_HEIGHT - 90 - height) / 2) + offset,
    };
    const openedAt = Date.now();
    const id = `${appId}-${openedAt.toString(36)}`;
    const placed = clampGeometry(geometry, view);
    // A freshly opened window starts fully on screen, even if its saved spot came from a bigger browser window.
    placed.x = Math.max(8, Math.min(placed.x, view.width - placed.width - 8));
    placed.y = Math.max(MENU_BAR_HEIGHT, Math.min(placed.y, view.height - placed.height - 8));
    dispatch({ type: "open", window: { id, appId, openedAt, minimized: false, maximized: false, ...placed } });
    return true;
  }, []);

  const value = useMemo<WindowManager>(() => ({
    windows: state.windows,
    focusedId: state.focusedId,
    focusedWindow: state.windows.find((item) => item.id === state.focusedId) ?? null,
    openApp,
    focusWindow: (id) => dispatch({ type: "focus", id }),
    closeWindow: (id) => {
      const controls = controlsRef.current.get(id);
      if (controls) controls.close();
      else dispatch({ type: "close", id });
    },
    closeAll: () => dispatch({ type: "closeAll" }),
    minimizeWindow: (id) => {
      const controls = controlsRef.current.get(id);
      if (controls) controls.minimize();
      else dispatch({ type: "minimize", id });
    },
    restoreWindow: (id) => dispatch({ type: "restore", id }),
    toggleMaximize: (id) => dispatch({ type: "toggleMaximize", id }),
    setGeometry: (id, geometry) => dispatch({ type: "setGeometry", id, geometry }),
    tileWindow: (id, tile) => {
      const app = getApp(state.windows.find((item) => item.id === id)?.appId ?? "");
      if (app) dispatch({ type: "tile", id, geometry: tileGeometry(tile, app.minSize) });
    },
    untileWindow: (id) => dispatch({ type: "untile", id }),
    centerWindow: (id) => {
      const item = state.windows.find((window) => window.id === id);
      if (item) dispatch({ type: "setGeometry", id, geometry: centerGeometry(item.before ?? item) });
    },
    blur: () => dispatch({ type: "blur" }),
    isRunning: (appId) => state.windows.some((item) => item.appId === appId),
    missionControl,
    setMissionControl,
    desktops: state.desktops,
    desktop: state.desktop,
    sliding: state.sliding,
    switchDesktop,
    addDesktop,
    removeDesktop,
    moveWindow,
    registerControls: (id, controls) => {
      controlsRef.current.set(id, controls);
      return () => { controlsRef.current.delete(id); };
    },
    commitClose: (id) => dispatch({ type: "close", id }),
    commitMinimize: (id) => dispatch({ type: "minimize", id }),
  }), [state, openApp, missionControl, switchDesktop, addDesktop, removeDesktop, moveWindow]);

  return <WindowManagerContext.Provider value={value}>{children}</WindowManagerContext.Provider>;
}

export function useWindowManager() {
  const context = useContext(WindowManagerContext);
  if (!context) throw new Error("useWindowManager must be used inside <WindowManagerProvider>");
  return context;
}
