"use client";

// Mission Control (F3): every open window shrinks into a tidy grid so you can see them all and pick one, the way
// macOS shows them. The windows themselves do the moving, not pictures of them, so a video keeps playing and a
// timer keeps counting. <WindowLayer> wraps each window in a box that this file's layout scales into its slot,
// and the layer drawn here sits on top to catch the clicks and name each window.
//
// The strip along the top is the desktops (Spaces): a small picture of each, with its windows in it. Click one to
// go there, drag a window onto one to send it there, or onto "+" to give it a desktop of its own.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { DOCK_RESERVED_HEIGHT, MENU_BAR_HEIGHT, getApp } from "@/constants/apps";
import { arrange, dragSlot, shrinkInto, thumbSize, type Held, type Rect, type Slot } from "@/lib/mission-control";
import { MAX_DESKTOPS } from "@/lib/desktops";
import { useWindowManager, type WindowState } from "@/components/window-manager/store";

type View = { width: number; height: number };

const readView = (): View => ({ width: window.innerWidth, height: window.innerHeight });

/** The size of the browser window, kept current while it is resized. */
function useView(): View {
  const [view, setView] = useState(readView);
  useEffect(() => {
    const onResize = () => setView(readView());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return view;
}

/** Where a window sits on the desktop: the same numbers <Window> puts on its element. */
function restingFrame(win: WindowState, view: View): Rect {
  return win.maximized
    ? { x: 0, y: MENU_BAR_HEIGHT, width: view.width, height: view.height - MENU_BAR_HEIGHT - DOCK_RESERVED_HEIGHT }
    : { x: win.x, y: win.y, width: win.width, height: win.height };
}

/** The strip of desktops along the top, names included. Shorter on a short screen. */
const stripHeight = (view: View) => (view.height < 640 ? 88 : 120);

/** How long a window takes to shrink into the desktop it was dropped on, before it moves there. */
const DROP_MS = 340;

/** A window being dragged: where the pointer is, how it holds the window, and which desktop it is over. */
export type Drag = Held & {
  id: string;
  /** The desktop (or "new", for the "+" tile) under the pointer. */
  over: number | "new" | null;
  /** Set once it is let go over a desktop: the picture of that desktop, which the window shrinks into. */
  drop?: Rect;
};

export type Overview = {
  open: boolean;
  view: View;
  /** How many desktops there are, and which one is showing. */
  desktops: number;
  desktop: number;
  /** The windows shown: those on this desktop that aren't minimized, in the order they were opened. */
  shown: WindowState[];
  /** Where each one rests on the desktop. */
  frames: Map<string, Rect>;
  /** Where each one goes in Mission Control (the dragged one is wherever it has been dragged to). */
  slots: Map<string, Slot>;
  drag: Drag | null;
  setDrag: (drag: Drag | null) => void;
};

const NO_WINDOWS: WindowState[] = [];
const NO_FRAMES = new Map<string, Rect>();
const NO_SLOTS = new Map<string, Slot>();

/** The layout of Mission Control: empty while it's closed. */
export function useOverview(): Overview {
  const { windows, missionControl, desktops, desktop, moveWindow } = useWindowManager();
  const view = useView();

  // A drag belongs to one visit to Mission Control: opening or leaving it starts afresh.
  const [drag, setDrag] = useState<Drag | null>(null);
  const [wasOpen, setWasOpen] = useState(missionControl);
  if (wasOpen !== missionControl) {
    setWasOpen(missionControl);
    setDrag(null);
  }

  const layout = useMemo(() => {
    if (!missionControl) return { shown: NO_WINDOWS, frames: NO_FRAMES, slots: NO_SLOTS };
    const shown = windows.filter((win) => !win.minimized && win.desktop === desktop).sort((a, b) => a.openedAt - b.openedAt);
    const frames = new Map(shown.map((win) => [win.id, restingFrame(win, view)]));
    // Between the strip of desktops and the Dock, with a margin at the sides.
    const top = MENU_BAR_HEIGHT + stripHeight(view) + 8;
    const area: Rect = { x: 56, y: top, width: Math.max(160, view.width - 112), height: Math.max(120, view.height - top - DOCK_RESERVED_HEIGHT - 6) };
    const slots = arrange(shown.map((win) => ({ id: win.id, width: frames.get(win.id)!.width, height: frames.get(win.id)!.height })), area);
    return { shown, frames, slots };
  }, [windows, missionControl, view, desktop]);

  // The window being dragged leaves its slot to follow the pointer, or to shrink into the desktop it was dropped on.
  const slots = useMemo(() => {
    const resting = drag && layout.slots.get(drag.id);
    const frame = drag && layout.frames.get(drag.id);
    if (!drag || !resting || !frame) return layout.slots;
    const next = new Map(layout.slots);
    next.set(drag.id, drag.drop ? shrinkInto(frame, drag.drop) : dragSlot(frame, drag, resting.scale, MENU_BAR_HEIGHT + stripHeight(view)));
    return next;
  }, [layout, drag, view]);

  // Once the window has shrunk into the desktop's picture, it goes there.
  const dropped = drag?.drop ? drag : null;
  useEffect(() => {
    if (!dropped) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      if (dropped.over !== null) moveWindow(dropped.id, dropped.over);
      setDrag(null);
    }, reduced ? 0 : DROP_MS);
    return () => window.clearTimeout(timer);
  }, [dropped, moveWindow]);

  return { open: missionControl, view, desktops, desktop, ...layout, slots, drag, setDrag };
}

/** The desktop under a point, and where its picture is, if it isn't the one already showing. */
function dropTarget(x: number, y: number, current: number): { over: number | "new"; rect: Rect } | null {
  for (const element of document.elementsFromPoint(x, y)) {
    if (!(element instanceof HTMLElement) || element.dataset.drop === undefined) continue;
    const over = element.dataset.drop === "new" ? "new" : Number(element.dataset.drop);
    if (over === current) return null;
    const box = element.getBoundingClientRect();
    return { over, rect: { x: box.left, y: box.top, width: box.width, height: box.height } };
  }
  return null;
}

/** The strip of desktops: a picture of each with its windows in it, and a "+" tile to add one. */
function DesktopStrip({ overview, onPick }: { overview: Overview; onPick: (index: number) => void }) {
  const wm = useWindowManager();
  const { view, desktops, desktop, drag } = overview;
  const height = stripHeight(view);
  const canAdd = desktops < MAX_DESKTOPS;
  // As tall as the strip leaves room for, shrinking when there are too many to fit across.
  const thumb = thumbSize(view, height - 40, desktops, canAdd);
  return (
    <div className="mc-spaces" style={{ top: MENU_BAR_HEIGHT, height, "--mc-thumb-w": `${thumb.width}px`, "--mc-thumb-h": `${thumb.height}px` } as CSSProperties}>
      {Array.from({ length: desktops }, (_, index) => {
        const here = index === desktop;
        const name = `Desktop ${index + 1}`;
        return (
          <div key={index} className={`mc-space${here ? " is-current" : ""}${drag?.over === index ? " is-over" : ""}`}>
            <button
              className="mc-space-pick"
              onClick={() => onPick(index)}
              aria-label={here ? `${name}, the current desktop: go back to it` : `${name}: go to it`}
              aria-current={here || undefined}
            >
              <span className="mc-space-thumb" data-drop={index}>
                {/* Its windows, drawn to scale and in stacking order. */}
                {wm.windows.filter((win) => win.desktop === index && !win.minimized).map((win) => {
                  const frame = restingFrame(win, view);
                  const app = getApp(win.appId);
                  return (
                    <span
                      key={win.id}
                      className="mc-mini"
                      style={{
                        left: `${(frame.x / view.width) * 100}%`,
                        top: `${(frame.y / view.height) * 100}%`,
                        width: `${(frame.width / view.width) * 100}%`,
                        height: `${(frame.height / view.height) * 100}%`,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {app && <img src={app.icon} alt="" draggable={false} />}
                    </span>
                  );
                })}
              </span>
              <span className="mc-space-name">{name}</span>
            </button>
            {desktops > 1 && (
              <button className="mc-space-x" onClick={() => wm.removeDesktop(index)} aria-label={`Close ${name}`}>
                <svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1.6 1.6l4.8 4.8M6.4 1.6L1.6 6.4" /></svg>
              </button>
            )}
          </div>
        );
      })}
      {canAdd && (
        <button className={`mc-space-add${drag?.over === "new" ? " is-over" : ""}`} data-drop="new" onClick={() => wm.addDesktop()} aria-label="Add a desktop">
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9" /></svg>
        </button>
      )}
    </div>
  );
}

/** A press on a window that may turn into a drag. */
type Grab = { id: string; pointerId: number; x: number; y: number; u: number; v: number; moved: boolean };

/** The layer over the windows: the strip of desktops, each window's name and close button, and the clicks. */
export function MissionControlOverlay({ overview }: { overview: Overview }) {
  const wm = useWindowManager();
  const { open, shown, slots, drag, setDrag } = overview;
  const layerRef = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const swallowClick = useRef(false);
  const close = () => wm.setMissionControl(false);
  const choose = (id: string) => { wm.focusWindow(id); close(); };
  const pick = (index: number) => { wm.switchDesktop(index); close(); };

  // Take the keyboard, so typing doesn't reach the app behind. It goes to the layer, not to a window's button:
  // opened with Return from Spotlight, the same keypress would land on the button and pick that window at once.
  useEffect(() => {
    if (open) layerRef.current?.focus({ preventScroll: true });
  }, [open]);

  // ← → ↑ ↓ move between the windows; Return (on a focused one) picks it, and Escape (handled by the desktop) leaves.
  // With Ctrl held the arrows change desktop instead, which the desktop handles.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const hits = [...(layerRef.current?.querySelectorAll<HTMLButtonElement>(".mc-hit") ?? [])];
    if (!hits.length) return;
    const at = hits.indexOf(document.activeElement as HTMLButtonElement);
    hits[at < 0 ? (step > 0 ? 0 : hits.length - 1) : (at + step + hits.length) % hits.length].focus();
  };

  // Dragging a window: it follows the pointer, and over a desktop's picture that desktop lights up. Let go there and
  // the window moves to it; let go anywhere else and it slides back.
  const onPress = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    grab.current = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, u: (event.clientX - box.left) / box.width, v: (event.clientY - box.top) / box.height, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const press = grab.current;
    if (!press || press.pointerId !== event.pointerId) return;
    // A press that hardly moves is a click, not a drag.
    if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6) return;
    if (!press.moved) grab.current = { ...press, moved: true };
    setDrag({ id: press.id, x: event.clientX, y: event.clientY, u: press.u, v: press.v, over: dropTarget(event.clientX, event.clientY, overview.desktop)?.over ?? null });
  };
  const onRelease = (event: PointerEvent<HTMLButtonElement>) => {
    const press = grab.current;
    if (!press || press.pointerId !== event.pointerId) return;
    grab.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!press.moved) return;
    // The click that follows a drag isn't a choice.
    swallowClick.current = true;
    window.setTimeout(() => { swallowClick.current = false; }, 0);
    const target = dropTarget(event.clientX, event.clientY, overview.desktop);
    setDrag(target ? { id: press.id, x: event.clientX, y: event.clientY, u: press.u, v: press.v, over: target.over, drop: target.rect } : null);
  };
  const onAbort = (event: PointerEvent<HTMLButtonElement>) => {
    if (grab.current?.pointerId !== event.pointerId) return;
    grab.current = null;
    setDrag(null);
  };

  return (
    <>
      <div className={`mc-backdrop${open ? " is-open" : ""}`} aria-hidden="true" />
      {open && (
        <div
          ref={layerRef}
          className="mc-layer"
          role="dialog"
          aria-label="Mission Control"
          tabIndex={-1}
          onKeyDown={onKeyDown}
          onPointerDown={(event) => { if (event.target === event.currentTarget) close(); }}
        >
          <DesktopStrip overview={overview} onPick={pick} />
          {shown.map((win) => {
            const slot = slots.get(win.id);
            const app = getApp(win.appId);
            if (!slot || !app) return null;
            const held = drag?.id === win.id ? (drag.drop ? " is-dropping" : " is-dragging") : "";
            return (
              <div key={win.id} className={`mc-item${held}`} style={{ left: slot.x, top: slot.y, width: slot.width, height: slot.height, "--mc-scale": slot.scale } as CSSProperties}>
                <button
                  className="mc-hit"
                  onClick={() => { if (!swallowClick.current) choose(win.id); }}
                  onPointerDown={(event) => onPress(event, win.id)}
                  onPointerMove={onDrag}
                  onPointerUp={onRelease}
                  onPointerCancel={onAbort}
                  aria-label={`${app.name} window`}
                >
                  <span className="mc-label">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={app.icon} alt="" draggable={false} />
                    {app.name}
                  </span>
                </button>
                <button className="mc-close" onClick={() => wm.closeWindow(win.id)} aria-label={`Close ${app.name}`}>
                  <svg viewBox="0 0 8 8" aria-hidden="true"><path d="M1.6 1.6l4.8 4.8M6.4 1.6L1.6 6.4" /></svg>
                </button>
              </div>
            );
          })}
          {!shown.length && <p className="mc-empty">No open windows</p>}
        </div>
      )}
    </>
  );
}
