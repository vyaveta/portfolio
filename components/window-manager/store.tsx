"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import { getApp, MENU_BAR_HEIGHT, type AppId } from "@/constants/apps";

export type Geometry = { x: number; y: number; width: number; height: number };

export type WindowState = Geometry & {
  id: string;
  appId: AppId;
  openedAt: number;
  minimized: boolean;
  maximized: boolean;
};

type State = {
  /** Stacking order: the last window is on top. */
  windows: WindowState[];
  focusedId: string | null;
};

type Viewport = { width: number; height: number };

type Action =
  | { type: "open"; window: WindowState }
  | { type: "focus"; id: string }
  | { type: "close"; id: string }
  | { type: "closeAll" }
  | { type: "minimize"; id: string }
  | { type: "restore"; id: string }
  | { type: "toggleMaximize"; id: string }
  | { type: "setGeometry"; id: string; geometry: Partial<Geometry> }
  | { type: "blur" }
  | { type: "clampAll"; viewport: Viewport };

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

const topVisible = (windows: WindowState[], excludeId?: string) =>
  [...windows].reverse().find((item) => !item.minimized && item.id !== excludeId)?.id ?? null;

const bringToFront = (windows: WindowState[], id: string, patch: Partial<WindowState> = {}) => {
  const target = windows.find((item) => item.id === id);
  if (!target) return windows;
  return [...windows.filter((item) => item.id !== id), { ...target, ...patch }];
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "open":
      return { windows: [...state.windows, action.window], focusedId: action.window.id };
    case "focus":
      if (state.focusedId === action.id && state.windows.at(-1)?.id === action.id) return state;
      return { windows: bringToFront(state.windows, action.id), focusedId: action.id };
    case "close": {
      const windows = state.windows.filter((item) => item.id !== action.id);
      return { windows, focusedId: state.focusedId === action.id ? topVisible(windows) : state.focusedId };
    }
    case "closeAll":
      return { windows: [], focusedId: null };
    case "minimize": {
      const windows = state.windows.map((item) => (item.id === action.id ? { ...item, minimized: true } : item));
      return { windows, focusedId: state.focusedId === action.id ? topVisible(windows, action.id) : state.focusedId };
    }
    case "restore":
      return { windows: bringToFront(state.windows, action.id, { minimized: false }), focusedId: action.id };
    case "toggleMaximize":
      return {
        windows: state.windows.map((item) => (item.id === action.id ? { ...item, maximized: !item.maximized } : item)),
        focusedId: action.id,
      };
    case "setGeometry":
      return {
        ...state,
        windows: state.windows.map((item) => (item.id === action.id ? { ...item, ...action.geometry, maximized: false } : item)),
      };
    case "blur":
      return state.focusedId === null ? state : { ...state, focusedId: null };
    case "clampAll":
      return {
        ...state,
        windows: state.windows.map((item) => ({ ...item, ...clampGeometry(item, action.viewport) })),
      };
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
  blur: () => void;
  isRunning: (appId: AppId) => boolean;
  /** Used by <Window>: register its animated controls, and commit state once an animation ends. */
  registerControls: (id: string, controls: WindowControls) => () => void;
  commitClose: (id: string) => void;
  commitMinimize: (id: string) => void;
};

const WindowManagerContext = createContext<WindowManager | null>(null);

export function WindowManagerProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { windows: [], focusedId: null });
  const stateRef = useRef(state);
  const controlsRef = useRef(new Map<string, WindowControls>());
  useEffect(() => { stateRef.current = state; }, [state]);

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
      const { x, y, width, height } = item;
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
    blur: () => dispatch({ type: "blur" }),
    isRunning: (appId) => state.windows.some((item) => item.appId === appId),
    registerControls: (id, controls) => {
      controlsRef.current.set(id, controls);
      return () => { controlsRef.current.delete(id); };
    },
    commitClose: (id) => dispatch({ type: "close", id }),
    commitMinimize: (id) => dispatch({ type: "minimize", id }),
  }), [state, openApp]);

  return <WindowManagerContext.Provider value={value}>{children}</WindowManagerContext.Provider>;
}

export function useWindowManager() {
  const context = useContext(WindowManagerContext);
  if (!context) throw new Error("useWindowManager must be used inside <WindowManagerProvider>");
  return context;
}
