"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { DOCK_RESERVED_HEIGHT, MENU_BAR_HEIGHT, WINDOW_Z_BASE, type AppDefinition, type AppId } from "@/constants/apps";
import { clampGeometry, useWindowManager, type Geometry, type WindowState } from "@/components/window-manager/store";
import { HomeIndicator, type PhoneTone } from "@/components/phone";
import TileMenu from "@/components/window-manager/tile-menu";
import { reducedMotion } from "@/lib/motion";
import { tileAt, tileGeometry, type Tile } from "@/lib/tiling";
import { entranceOf, takePicture } from "@/lib/phone-apps";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";

gsap.registerPlugin(useGSAP);

type TitlebarHandlers = {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  onDoubleClick: (event: React.MouseEvent<HTMLElement>) => void;
};

type WindowContextValue = {
  id: string;
  app: AppDefinition;
  focused: boolean;
  maximized: boolean;
  minimized: boolean;
  /** Rendered full screen on a phone, without traffic lights. */
  mobile: boolean;
  /** Phones only: replace this app with another, as iOS does when one app opens another. On the desktop apps
   *  open windows through the window manager instead. */
  switchToApp?: (appId: AppId) => void;
  close: () => void;
  minimize: () => void;
  toggleMaximize: () => void;
  titlebarHandlers: TitlebarHandlers | null;
};

const WindowContext = createContext<WindowContextValue | null>(null);

/** Window state for the app rendered inside it: focus, zoom, and the close/minimize actions. */
export function useWindow() {
  const context = useContext(WindowContext);
  if (!context) throw new Error("useWindow must be used inside a <Window>");
  return context;
}

/** Opens another app from inside one: a window on the laptop, and on a phone the app that takes this one's
 *  place, as in iOS. */
export function useOpenApp(): (appId: AppId) => void {
  const { openApp } = useWindowManager();
  const { switchToApp } = useWindow();
  return switchToApp ?? openApp;
}

const NO_DRAG = "button, input, select, textarea, a, [contenteditable='true'], [data-no-drag]";

// ─── Traffic lights ──────────────────────────────────────────────────────────
/** The green button. A click zooms the window; resting on it opens a menu of places to tile it. */
function ZoomButton() {
  const { id, toggleMaximize, maximized } = useWindow();
  const ref = useRef<HTMLButtonElement>(null);
  const timer = useRef(0);
  /** Where the button was when the menu opened under it. */
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const after = (ms: number, then: () => void) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(then, ms); };
  const stay = () => window.clearTimeout(timer.current);
  const dismiss = () => { stay(); setAnchor(null); };
  const label = maximized ? "Restore" : "Zoom";
  return (
    <>
      <button
        ref={ref}
        className="green"
        aria-label={label}
        onClick={() => { dismiss(); toggleMaximize(); }}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") after(anchor ? 0 : 480, () => setAnchor(ref.current?.getBoundingClientRect() ?? null)); }}
        onPointerLeave={() => after(260, () => setAnchor(null))}
      >
        <svg viewBox="0 0 8 8" aria-hidden="true" className="filled"><path d="M1.8 6.2V2.6l3.6 3.6zM6.2 1.8v3.6L2.6 1.8z" /></svg>
      </button>
      {/* In the page's body, since the window would clip it. */}
      {anchor && createPortal(<TileMenu id={id} anchor={anchor} onStay={stay} onLeave={() => after(260, () => setAnchor(null))} onDone={dismiss} />, document.body)}
    </>
  );
}

export function TrafficLights() {
  const { close, minimize, mobile } = useWindow();
  if (mobile) return null;
  return (
    <div className="app-window-controls" data-no-drag>
      <button className="red" onClick={close} aria-label="Close" title="Close">
        <svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1.6 1.6l4.8 4.8M6.4 1.6L1.6 6.4" /></svg>
      </button>
      <button className="yellow" onClick={minimize} aria-label="Minimize" title="Minimize">
        <svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1.2 4h5.6" /></svg>
      </button>
      <ZoomButton />
    </div>
  );
}

// ─── Title bar ───────────────────────────────────────────────────────────────
type WindowTitlebarProps = {
  /** Centered title. Defaults to the app name. Ignored when children are given. */
  title?: string;
  className?: string;
  style?: CSSProperties;
  /** Custom toolbar content placed after the traffic lights. */
  children?: ReactNode;
};

export function WindowTitlebar({ title, className = "", style, children }: WindowTitlebarProps) {
  const { app, titlebarHandlers, mobile } = useWindow();
  return (
    <header className={`app-window-titlebar ${className}`} style={style} {...(titlebarHandlers ?? {})}>
      {/* On a phone the home indicator at the bottom leads back home, so the bar is just the title. */}
      {!mobile && <TrafficLights />}
      {children ?? <strong>{title ?? app.name}</strong>}
      {!children && <span className="app-window-spacer" />}
    </header>
  );
}

// ─── Desktop window ──────────────────────────────────────────────────────────
type ResizeDirection = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";
const RESIZE_DIRECTIONS: ResizeDirection[] = ["n", "s", "e", "w", "nw", "ne", "sw", "se"];

type Interaction =
  // `held` until it has moved a little: a zoomed or tiled window goes back to its own size once it's really dragged.
  | { kind: "drag"; pointerId: number; startX: number; startY: number; origin: Geometry; held: boolean }
  | { kind: "resize"; pointerId: number; startX: number; startY: number; origin: Geometry; direction: ResizeDirection };

type WindowProps = { win: WindowState; app: AppDefinition; stackIndex: number; children: ReactNode };

export function Window({ win, app, stackIndex, children }: WindowProps) {
  const wm = useWindowManager();
  const wmRef = useRef(wm);
  useEffect(() => { wmRef.current = wm; });

  const ref = useRef<HTMLElement>(null);
  /** Unclipped twin of the window that carries the resize handles, so they can reach past the rounded corners. */
  const frameRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<Interaction | null>(null);
  const liveGeometryRef = useRef<Geometry>(win);
  const busyRef = useRef(false);
  const wasMinimizedRef = useRef(win.minimized);
  const [interacting, setInteracting] = useState(false);
  const [snap, setSnap] = useState<Tile | null>(null);
  const snapRef = useRef<Tile | null>(null);

  const focused = wm.focusedId === win.id;
  const minSize = app.minSize ?? { width: 320, height: 220 };

  // Open animation
  useGSAP(() => {
    if (!ref.current || reducedMotion()) return;
    // Opacity only (not visibility), so app content can take keyboard focus while the window fades in.
    gsap.fromTo(ref.current, { opacity: 0, scale: 0.94, y: 12 }, { opacity: 1, scale: 1, y: 0, duration: 0.28, ease: "power3.out", clearProps: "transform,opacity,visibility" });
  }, { scope: ref });

  const dockIconOffset = () => {
    const element = ref.current;
    const icon = document.querySelector<HTMLElement>(`#dock [data-app-id="${app.id}"]`);
    if (!element || !icon) return null;
    const bounds = element.getBoundingClientRect();
    const iconBounds = icon.getBoundingClientRect();
    return {
      x: iconBounds.left + iconBounds.width / 2 - (bounds.left + bounds.width / 2),
      y: iconBounds.top + iconBounds.height / 2 - (bounds.top + bounds.height / 2),
    };
  };

  // Restore-from-Dock animation
  useEffect(() => {
    const element = ref.current;
    if (wasMinimizedRef.current && !win.minimized && element) {
      const offset = dockIconOffset();
      if (offset && !reducedMotion()) {
        gsap.fromTo(element,
          { x: offset.x, y: offset.y, scale: 0.06, opacity: 0, visibility: "visible" },
          { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.34, ease: "power2.out", clearProps: "transform,opacity,visibility" });
      } else {
        gsap.set(element, { clearProps: "transform,opacity,visibility" });
      }
      busyRef.current = false;
    }
    wasMinimizedRef.current = win.minimized;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.minimized]);

  // Animated close & minimize, also used by menus and keyboard shortcuts.
  useEffect(() => {
    const close = () => {
      const element = ref.current;
      if (busyRef.current) return;
      busyRef.current = true;
      // Hidden tabs pause animation frames, so skip the animation there or the window would never close.
      if (!element || reducedMotion() || document.hidden) { wmRef.current.commitClose(win.id); return; }
      // macOS close: a short fade with a slight shrink, no movement.
      gsap.to(element, { opacity: 0, scale: 0.95, duration: 0.18, ease: "power1.out", onComplete: () => wmRef.current.commitClose(win.id) });
    };
    const minimize = () => {
      const element = ref.current;
      if (busyRef.current) return;
      busyRef.current = true;
      const offset = dockIconOffset();
      if (!element || !offset || reducedMotion() || document.hidden) { wmRef.current.commitMinimize(win.id); return; }
      // macOS "Scale effect": the whole window shrinks smoothly into its Dock icon.
      gsap.to(element, {
        x: offset.x,
        y: offset.y,
        scale: 0.06,
        opacity: 0,
        duration: 0.34,
        ease: "power2.in",
        onComplete: () => {
          gsap.set(element, { visibility: "hidden" });
          wmRef.current.commitMinimize(win.id);
        },
      });
    };
    return wmRef.current.registerControls(win.id, { close, minimize });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.id]);

  // ── Drag & resize (written straight to the DOM, committed on release) ──
  const applyLive = (geometry: Geometry) => {
    liveGeometryRef.current = geometry;
    for (const element of [ref.current, frameRef.current]) {
      if (!element) continue;
      element.style.left = `${geometry.x}px`;
      element.style.top = `${geometry.y}px`;
      element.style.width = `${geometry.width}px`;
      element.style.height = `${geometry.height}px`;
    }
  };

  const setSnapTarget = (target: Tile | null) => {
    if (snapRef.current === target) return;
    snapRef.current = target;
    setSnap(target);
  };

  const beginInteraction = (event: ReactPointerEvent<HTMLElement>, interaction: Interaction) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    interactionRef.current = interaction;
    liveGeometryRef.current = interaction.origin;
    setInteracting(true);
  };

  const endInteraction = (event: ReactPointerEvent<HTMLElement>) => {
    const interaction = interactionRef.current;
    if (!interaction || interaction.pointerId !== event.pointerId) return;
    interactionRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setInteracting(false);
    const target = snapRef.current;
    setSnapTarget(null);
    if (interaction.kind === "drag" && interaction.held) return;
    if (target === "fill") {
      if (!win.maximized) wm.toggleMaximize(win.id);
    } else if (target) {
      // Going back later puts it where this drag began.
      const { x, y, width, height } = interaction.origin;
      wm.setGeometry(win.id, { x, y, width, height });
      wm.tileWindow(win.id, target);
    } else {
      wm.setGeometry(win.id, liveGeometryRef.current);
    }
  };

  const titlebarHandlers: TitlebarHandlers = {
    onPointerDown: (event) => {
      if (event.button !== 0 || (event.target as HTMLElement).closest(NO_DRAG)) return;
      event.preventDefault();
      beginInteraction(event, {
        kind: "drag", pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, held: true,
        origin: { x: win.x, y: win.y, width: win.width, height: win.height },
      });
    },
    onPointerMove: (event) => {
      const interaction = interactionRef.current;
      if (!interaction || interaction.kind !== "drag" || interaction.pointerId !== event.pointerId) return;
      const view = { width: window.innerWidth, height: window.innerHeight };
      if (interaction.held) {
        if (Math.hypot(event.clientX - interaction.startX, event.clientY - interaction.startY) < 4) return;
        interaction.held = false;
        if (win.maximized || win.before) {
          // Dragging a zoomed or tiled window gives it its own size back, under the pointer, like macOS.
          const from = win.maximized ? { x: 0, width: view.width } : win;
          const size = win.before ?? win;
          const ratio = (interaction.startX - from.x) / from.width;
          interaction.origin = { width: size.width, height: size.height, x: interaction.startX - size.width * ratio, y: win.maximized ? MENU_BAR_HEIGHT : win.y };
          wm.setGeometry(win.id, interaction.origin);
        }
      }
      applyLive(clampGeometry({
        ...interaction.origin,
        x: interaction.origin.x + event.clientX - interaction.startX,
        y: interaction.origin.y + event.clientY - interaction.startY,
      }, view));
      setSnapTarget(tileAt(event.clientX, event.clientY));
    },
    onPointerUp: endInteraction,
    onPointerCancel: endInteraction,
    onDoubleClick: (event) => {
      if (!(event.target as HTMLElement).closest(NO_DRAG)) wm.toggleMaximize(win.id);
    },
  };

  const startResize = (event: ReactPointerEvent<HTMLElement>, direction: ResizeDirection) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (!focused) wm.focusWindow(win.id);
    beginInteraction(event, { kind: "resize", pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, origin: { x: win.x, y: win.y, width: win.width, height: win.height }, direction });
  };

  const moveResize = (event: ReactPointerEvent<HTMLElement>) => {
    const interaction = interactionRef.current;
    if (!interaction || interaction.kind !== "resize" || interaction.pointerId !== event.pointerId) return;
    const { origin, direction } = interaction;
    const dx = event.clientX - interaction.startX;
    const dy = event.clientY - interaction.startY;
    let { x, y, width, height } = origin;
    if (direction.includes("e")) width = Math.max(minSize.width, origin.width + dx);
    if (direction.includes("w")) { width = Math.max(minSize.width, origin.width - dx); x = origin.x + origin.width - width; }
    if (direction.includes("s")) height = Math.max(minSize.height, origin.height + dy);
    if (direction.includes("n")) {
      height = Math.max(minSize.height, origin.height - dy);
      y = origin.y + origin.height - height;
      if (y < MENU_BAR_HEIGHT) { height -= MENU_BAR_HEIGHT - y; y = MENU_BAR_HEIGHT; }
    }
    applyLive({ x, y, width, height });
  };

  const style: CSSProperties = win.maximized
    ? { left: 0, top: MENU_BAR_HEIGHT, width: "100vw", height: `calc(100dvh - ${MENU_BAR_HEIGHT + DOCK_RESERVED_HEIGHT}px)`, zIndex: WINDOW_Z_BASE + stackIndex}
    : { left: win.x, top: win.y, width: win.width, height: win.height, zIndex: WINDOW_Z_BASE + stackIndex};

  const className = [
    "app-window",
    app.windowClassName,
    focused ? "is-focused" : "is-inactive",
    win.maximized && "is-maximized",
    win.minimized && "is-minimized",
    interacting && "is-interacting",
  ].filter(Boolean).join(" ");

  const context: WindowContextValue = {
    id: win.id,
    app,
    focused,
    maximized: win.maximized,
    minimized: win.minimized,
    mobile: false,
    close: () => wm.closeWindow(win.id),
    minimize: () => wm.minimizeWindow(win.id),
    toggleMaximize: () => wm.toggleMaximize(win.id),
    titlebarHandlers,
  };

  return (
    <WindowContext.Provider value={context}>
      <section
        ref={ref}
        className={className}
        style={style}
        aria-label={`${app.name} window`}
        aria-hidden={win.minimized || undefined}
        onPointerDownCapture={() => { if (!focused) wm.focusWindow(win.id); }}
        onContextMenu={(event) => event.stopPropagation()}
      >
        {children}
      </section>
      {!win.maximized && !win.minimized && (
        <div ref={frameRef} className="window-resize-frame" style={style} aria-hidden="true">
          {RESIZE_DIRECTIONS.map((direction) => (
            <div
              key={direction}
              className={`resize-handle ${direction}`}
              onPointerDown={(event) => startResize(event, direction)}
              onPointerMove={moveResize}
              onPointerUp={endInteraction}
              onPointerCancel={endInteraction}
            />
          ))}
        </div>
      )}
      {snap && <div className="window-snap-preview" style={(() => { const g = tileGeometry(snap, app.minSize); return { left: g.x, top: g.y, width: g.width, height: g.height }; })()} />}
    </WindowContext.Provider>
  );
}

// ─── Phone: full-screen app ──────────────────────────────────────────────────
const homeIcon = (appId: string) => document.querySelector<HTMLElement>(`.phone-home [data-phone-app="${appId}"] .phone-icon-tile`);

/** The transform that shrinks this full-screen app onto its Home Screen icon, or null if it can't be seen there. */
function iconPose(appId: string, element: HTMLElement) {
  const box = homeIcon(appId)?.getBoundingClientRect();
  return box?.width && box.left >= 0 && box.right <= window.innerWidth ? poseOn(box, box.width * 0.225, element) : null;
}

/** Turns the Home Screen to the page this app's icon is on, out of sight behind the app, so it has somewhere to go. */
function turnToIcon(appId: string) {
  const page = homeIcon(appId)?.closest<HTMLElement>(".phone-home-page");
  page?.parentElement?.scrollTo({ left: page.offsetLeft, behavior: "instant" });
}

/** The transform that shrinks a full-screen app onto a rounded box somewhere on the screen. */
function poseOn(box: DOMRect, radius: number, element: HTMLElement) {
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  const scale = box.width / width;
  // The scale is uniform, so the app keeps its proportions; the clip trims the tall shrunken screen to
  // the box.
  const trim = Math.max(0, (height - box.height / scale) / 2);
  return {
    x: box.left + box.width / 2 - width / 2,
    y: box.top + box.height / 2 - height / 2,
    scale,
    clipPath: `inset(${trim}px 0px ${trim}px 0px round ${radius / scale}px)`,
  };
}

/** An app on a phone: full screen, growing out of its Home Screen icon and shrinking back into it, like
 *  iOS. Swipe up from the home indicator along the bottom and it follows the finger: let go to go Home, or rest
 *  there for the app switcher (`onSwitcher`, told where on screen the app was let go of).
 *
 *  Closing it leaves it open in the background, hidden: its effects run again each time it comes back. */
export function MobileWindow({ app, tone, onClose, onOpenApp, onSwitcher, children }: {
  app: AppDefinition; tone: PhoneTone; onClose: () => void; onOpenApp: (appId: AppId) => void; onSwitcher: (box: DOMRect) => void; children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const leavingRef = useRef(false);
  const [leaving, setLeaving] = useState(false);

  useGSAP(() => {
    const element = ref.current;
    const entrance = entranceOf(app.id);
    // Hidden tabs pause animation frames: open straight away there rather than stay shrunk on the icon.
    if (!element || reducedMotion() || document.hidden || entrance?.from === null) return;
    const pose = entrance?.from ? poseOn(entrance.from.box, entrance.from.radius, element) : iconPose(app.id, element);
    if (!pose) {
      gsap.fromTo(element, { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.3, ease: "power3.out", clearProps: "transform,opacity" });
      return;
    }
    gsap.fromTo(element, pose, { x: 0, y: 0, scale: 1, clipPath: "inset(0px 0px 0px 0px round 0px)", duration: 0.52, ease: "expo.out", clearProps: "transform,clipPath" });
    gsap.fromTo(element, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: "power1.out", clearProps: "opacity" });
  }, { scope: ref });

  // As the app leaves the screen, however it does: its picture, for the app switcher.
  useLayoutEffect(() => {
    const element = ref.current;
    return () => { if (element) takePicture(app.id, element); };
  }, [app.id]);

  // A video would play on in the background: pause it, as iOS does.
  useEffect(() => {
    const element = ref.current;
    return () => {
      if (element && getComputedStyle(element).display === "none") element.querySelectorAll<HTMLMediaElement>("video, audio").forEach((media) => media.pause());
    };
  }, []);

  /** Hands over to whatever comes next, then puts the app back full size, ready for next time. In that order: it has to
   *  be hidden first, or it would flash up at full size. */
  const finish = (next: () => void) => {
    const element = ref.current; // Hiding it lets go of the ref.
    flushSync(() => { setLeaving(false); next(); });
    leavingRef.current = false;
    if (element) gsap.set(element, { clearProps: "transform,clipPath,opacity" });
  };

  const goHome = () => {
    const element = ref.current;
    if (leavingRef.current) return;
    leavingRef.current = true;
    turnToIcon(app.id);
    if (!element || reducedMotion() || document.hidden) { finish(onClose); return; }
    setLeaving(true);
    gsap.killTweensOf(element);
    const pose = iconPose(app.id, element);
    gsap.timeline({ onComplete: () => finish(onClose) })
      .to(element, { ...(pose ?? { scale: 0.88 }), duration: 0.42, ease: "expo.out" }, 0)
      .to(element, { opacity: 0, duration: 0.2, ease: "power1.in" }, pose ? 0.16 : 0);
  };

  /** The app in the hand: it shrinks as it's lifted, keeping its bottom edge under the finger. */
  const follow = (dx: number, lift: number) => {
    const element = ref.current;
    if (!element || reducedMotion()) return;
    const height = element.offsetHeight;
    const scale = 1 - Math.min(1, lift / height) * 0.62;
    gsap.killTweensOf(element);
    gsap.set(element, { x: dx * 0.6, y: (height / 2) * (1 - scale) - lift, scale, clipPath: `inset(0px 0px 0px 0px round ${Math.min(44, lift * 0.6) / scale}px)` });
  };
  const putBack = () => {
    if (ref.current) gsap.to(ref.current, { x: 0, y: 0, scale: 1, clipPath: "inset(0px 0px 0px 0px round 0px)", duration: 0.35, ease: "power3.out", clearProps: "transform,clipPath" });
  };
  const openSwitcher = () => {
    const element = ref.current;
    if (!element || leavingRef.current) return;
    const box = element.getBoundingClientRect();
    finish(() => onSwitcher(box));
  };
  // Back (Android's back gesture, or the browser's back swipe) goes home too, once the app's own pages are
  // closed. An app on its way home has no more Back to take.
  usePhoneBack(!leaving, goHome, BACK_LEVEL.app);

  const context: WindowContextValue = {
    id: `mobile-${app.id}`,
    app,
    focused: true,
    maximized: true,
    minimized: false,
    mobile: true,
    switchToApp: onOpenApp,
    close: goHome,
    minimize: goHome,
    toggleMaximize: () => {},
    titlebarHandlers: null,
  };
  return (
    <WindowContext.Provider value={context}>
      <section ref={ref} className={`app-window is-mobile is-focused ${app.windowClassName ?? ""}`} data-phone-window={app.id} aria-label={`${app.name} app`}>
        {children}
      </section>
      {/* Drawn by the "system", not the app: it stays put while the app zooms, and goes as soon as you head home. */}
      {!leaving && <HomeIndicator tone={tone} onHome={goHome} onLift={follow} onPutBack={putBack} onSwitcher={openSwitcher} hint="Swipe up to go Home. Hold for the app switcher" />}
    </WindowContext.Provider>
  );
}
