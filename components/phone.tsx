"use client";

// The portfolio on a phone, dressed as an iPhone: the status bar with the Dynamic Island and its alerts, the Lock
// Screen, the Home Screen (the welcome greeting and widgets, pages you swipe between, a Dock), Spotlight search
// (tap the Search pill or pull the Home Screen down), and the home indicator that leads back home.
// Only the phone layout uses this file; the laptop view never renders it.

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type TouchEvent, type UIEvent, type WheelEvent } from "react";
import { Camera, Flashlight, Lock, Search } from "lucide-react";
import CalendarWidget from "@/components/widgets/calendar-widget";
import ClockWidget from "@/components/widgets/clock-widget";
import { useBattery } from "@/components/widgets/use-battery";
import { useClock } from "@/components/widgets/use-clock";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { useSettings } from "@/lib/settings";
import { PHONE_APPS, getApp, type AppDefinition, type AppId } from "@/constants/apps";

export type PhoneTone = "light" | "dark";

/** The Dock. On iOS, apps in the Dock don't also appear on the Home Screen pages. */
const DOCK: AppId[] = ["finder", "safari", "spotify", "contact"];
/** What Spotlight suggests before you type, like Siri Suggestions. */
const SUGGESTIONS: AppId[] = ["contact", "finder", "notes", "terminal"];
/** Names that are different on an iPhone. */
const PHONE_LABELS: Partial<Record<AppId, string>> = { "system-settings": "Settings" };
/** Apps that stay dark in Light appearance, so the status bar and home indicator over them are white. */
const DARK_APPS: AppId[] = ["calculator", "spotify", "terminal", "player"];

/** White glyphs over the Home Screen and dark apps, black over light ones, like iOS. */
export const phoneTone = (appId: AppId | null, dark: boolean): PhoneTone =>
  !appId || dark || DARK_APPS.includes(appId) ? "light" : "dark";

const labelFor = (app: AppDefinition) => PHONE_LABELS[app.id] ?? app.desktopLabel ?? app.name;

const apps = (ids: AppId[]) => ids.map(getApp).filter((app): app is AppDefinition => Boolean(app));

/** Hours and minutes without AM/PM, as the status bar and Lock Screen show them. */
export function shortTime(date: Date) {
  const cycle = new Intl.DateTimeFormat([], { hour: "numeric" }).resolvedOptions().hourCycle ?? "h12";
  const hours = cycle === "h12" || cycle === "h11" ? date.getHours() % 12 || 12 : String(date.getHours()).padStart(2, "0");
  return `${hours}:${String(date.getMinutes()).padStart(2, "0")}`;
}

// ─── App icons ───────────────────────────────────────────────────────────────
type Tile = { background?: string; scale?: number; glyph?: string; /** The shape the glyph is cut from, when the app's own icon (laptop) is in full colour. */ mask?: string };

/** iOS icons fill their rounded square. The macOS artwork here sits in the middle 80% of its image, so
 *  the tile zooms it to fill (CSS default); a few logos and glyphs sit on a tile of their own instead. */
const TILES: Partial<Record<AppId, Tile>> = {
  contact: { background: "#a27c4b", scale: 1.2 },
  spotify: { background: "#000", scale: 0.72 },
  resume: { background: "#fff", glyph: "#e5322d", mask: "/img/icons/sf-icons/pdf.svg" },
};

export function AppIcon({ app }: { app: AppDefinition }) {
  const tile = TILES[app.id] ?? {};
  const style = { background: tile.background, "--icon-scale": tile.scale } as CSSProperties;
  if (tile.glyph) {
    const mask = `url("${tile.mask ?? app.icon}")`;
    return (
      <span className="phone-icon-tile" style={style}>
        <span className="phone-icon-glyph" style={{ background: tile.glyph, maskImage: mask, WebkitMaskImage: mask }} />
      </span>
    );
  }
  return (
    <span className="phone-icon-tile" style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={app.icon} alt="" draggable={false} />
    </span>
  );
}

function AppButton({ app, onOpen, showLabel = true }: { app: AppDefinition; onOpen: (id: AppId) => void; showLabel?: boolean }) {
  return (
    <button type="button" className="phone-app" data-phone-app={app.id} onClick={() => onOpen(app.id)} aria-label={showLabel ? undefined : labelFor(app)}>
      <AppIcon app={app} />
      {showLabel && <span className="phone-app-label">{labelFor(app)}</span>}
    </button>
  );
}

// ─── Status bar ──────────────────────────────────────────────────────────────
function SignalGlyph() {
  return (
    <svg className="phone-signal" viewBox="0 0 17 11" aria-hidden="true">
      {[4, 6.3, 8.6, 11].map((height, index) => <rect key={height} x={index * 4.6} y={11 - height} width="3" height={height} rx="1" fill="currentColor" />)}
    </svg>
  );
}

function WifiGlyph() {
  return (
    <svg className="phone-wifi" viewBox="0 0 16 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      <path d="M1.4 4.4a9.4 9.4 0 0 1 13.2 0" />
      <path d="M3.7 6.8a6.1 6.1 0 0 1 8.6 0" />
      <path d="M8 11.2 5.7 8.8a3.3 3.3 0 0 1 4.6 0Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function BatteryGlyph({ level, charging }: { level: number; charging: boolean }) {
  const fill = charging ? "#34c759" : level <= 20 ? "#ff3b30" : "currentColor";
  return (
    <svg className="phone-battery" viewBox="0 0 27 13" role="img" aria-label={`Battery ${level}%${charging ? ", charging" : ""}`}>
      <rect x="0.5" y="0.5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" strokeOpacity="0.4" />
      <rect x="2" y="2" width={Math.max(1.5, (20 * level) / 100)} height="9" rx="2.2" fill={fill} />
      <path d="M25 4.4v4.2c.9-.3 1.5-1.1 1.5-2.1S25.9 4.7 25 4.4Z" fill="currentColor" fillOpacity="0.45" />
    </svg>
  );
}

function StatusSide({ className, label, onClick, children }: { className: string; label: string; onClick?: () => void; children: ReactNode }) {
  if (!onClick) return <div className={className}>{children}</div>;
  return <button type="button" className={className} onClick={onClick} aria-label={label}>{children}</button>;
}

/** The top of the screen: time, the Dynamic Island, then signal, Wi-Fi and battery. Tap or pull down the
 *  left side for Notification Center and the right side for Control Center. */
export function PhoneStatusBar({ tone, showTime = true, onNotifications, onControl }: {
  tone: PhoneTone;
  showTime?: boolean;
  onNotifications?: () => void;
  onControl?: () => void;
}) {
  const now = useClock();
  const { wifi } = useSettings();
  const battery = useBattery();
  const pull = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    pull.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const from = pull.current;
    pull.current = null;
    const y = event.changedTouches[0]?.clientY;
    if (!from || y === undefined || y - from.y < 30) return;
    (from.x < window.innerWidth / 2 ? onNotifications : onControl)?.();
  };

  return (
    <header className={`phone-status is-${tone}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <StatusSide className="phone-status-side" label="Open Notification Center" onClick={onNotifications}>
        {showTime && <time>{shortTime(now)}</time>}
      </StatusSide>
      <span className="phone-island" aria-hidden="true" />
      <StatusSide className="phone-status-side" label="Open Control Center" onClick={onControl}>
        <SignalGlyph />
        {wifi && <WifiGlyph />}
        <BatteryGlyph level={battery?.level ?? 100} charging={battery?.charging ?? false} />
      </StatusSide>
    </header>
  );
}

// ─── Home Screen ─────────────────────────────────────────────────────────────
/** The row of apps on the first page, under the greeting and widgets. The rest are a page to the right. */
const FIRST_PAGE: AppId[] = ["terminal", "resume", "github", "linkedin"];

const WELCOME = [
  { text: "Hola, I’m Adwaith! Welcome to my", className: "phone-welcome-subtitle" },
  { text: "Portfolio.", className: "phone-welcome-title" },
];

/** The laptop's greeting, over the wallpaper at the top of the first page. Its letters swell in a wave as
 *  it appears, and again when it's tapped. */
function PhoneWelcome() {
  const [wave, setWave] = useState(0);
  return (
    <h1 className="phone-welcome" onClick={() => setWave((count) => count + 1)}>
      <span className="sr-only">{WELCOME.map((line) => line.text).join(" ")}</span>
      {WELCOME.map((line) => (
        <span key={`${line.text}-${wave}`} className={`phone-welcome-line ${line.className}`} aria-hidden="true">
          {[...line.text].map((char, index) => <span key={index} style={{ "--i": index } as CSSProperties}>{char}</span>)}
        </span>
      ))}
    </h1>
  );
}

/** The Home Screen: pages you swipe between, the Spotlight pill (which shows the page dots while you
 *  swipe, as on iOS) and the Dock. Pull down on a page for Spotlight. */
export function PhoneHome({ hidden, onOpen, onSearch }: { hidden: boolean; onOpen: (id: AppId) => void; onSearch: () => void }) {
  const pages = [apps(FIRST_PAGE), PHONE_APPS.filter((app) => !DOCK.includes(app.id) && !FIRST_PAGE.includes(app.id))];
  const [page, setPage] = useState(0);
  const [paging, setPaging] = useState(false);
  const timers = useRef({ settle: 0, wheel: 0 });
  const pull = useRef<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    const pending = timers.current;
    return () => window.clearTimeout(pending.settle);
  }, []);

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const pager = event.currentTarget;
    setPage(Math.round(pager.scrollLeft / pager.clientWidth));
    setPaging(true);
    window.clearTimeout(timers.current.settle);
    timers.current.settle = window.setTimeout(() => setPaging(false), 900);
  };

  // A mouse wheel turns the pages too. (Touch and trackpads scroll sideways by themselves.)
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaY) < 20 || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    if (event.timeStamp - timers.current.wheel < 450) return;
    timers.current.wheel = event.timeStamp;
    const pager = event.currentTarget;
    pager.scrollBy({ left: Math.sign(event.deltaY) * pager.clientWidth, behavior: reducedMotion() ? "auto" : "smooth" });
  };

  // Pulling down on a page opens Spotlight; a sideways pull is a page turn instead.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    pull.current = event.isPrimary && event.button === 0 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const from = pull.current;
    if (!from || from.id !== event.pointerId) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) > 30 && Math.abs(dx) > dy) pull.current = null;
    else if (dy > 56) { pull.current = null; onSearch(); }
  };
  const endPull = () => { pull.current = null; };

  return (
    <section className="phone-home" aria-label="Home Screen" inert={hidden} aria-hidden={hidden || undefined}>
      <div
        className="phone-pages"
        onScroll={onScroll}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPull}
        onPointerCancel={endPull}
      >
        {pages.map((list, index) => (
          <div key={index} className="phone-home-page" role="group" aria-label={`Page ${index + 1} of ${pages.length}`}>
            {index === 0 && (
              <>
                <PhoneWelcome />
                {/* Two small widgets, each the size of four icons, with its name underneath like iOS. */}
                <div className="nc-widgets phone-widgets">
                  <div className="phone-widget"><CalendarWidget compact onOpen={() => onOpen("calendar")} /><span>Calendar</span></div>
                  <div className="phone-widget"><ClockWidget compact /><span>Clock</span></div>
                </div>
              </>
            )}
            <div className="phone-grid">
              {list.map((app) => <AppButton key={app.id} app={app} onOpen={onOpen} />)}
            </div>
          </div>
        ))}
      </div>
      <button type="button" className={`phone-search-pill${paging ? " is-paging" : ""}`} onClick={onSearch} aria-label="Search">
        <span className="phone-search-pill-label"><Search size={12} strokeWidth={2.8} />Search</span>
        <span className="phone-page-dots" aria-hidden="true">
          {pages.map((_, index) => <i key={index} className={index === page ? "is-current" : undefined} />)}
        </span>
      </button>
      <nav className="phone-dock" aria-label="Dock">
        {apps(DOCK).map((app) => <AppButton key={app.id} app={app} onOpen={onOpen} showLabel={false} />)}
      </nav>
    </section>
  );
}

// ─── Dynamic Island alerts ───────────────────────────────────────────────────
/** The Dynamic Island growing to show a short message, as iOS does for Silent Mode, then shrinking back. */
export function PhoneIslandAlert({ icon, text, onDone }: { icon: ReactNode; text: string; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; });
  useEffect(() => {
    const timers = [window.setTimeout(() => setLeaving(true), 2600), window.setTimeout(() => doneRef.current(), 2950)];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);
  return (
    <div className={`phone-island-alert${leaving ? " is-leaving" : ""}`} role="status">
      <span className="phone-island-alert-icon" aria-hidden="true">{icon}</span>
      <span>{text}</span>
    </div>
  );
}

// ─── Spotlight ───────────────────────────────────────────────────────────────
export function PhoneSearch({ onClose, onOpen }: { onClose: () => void; onOpen: (id: AppId) => void }) {
  const [query, setQuery] = useState("");
  usePhoneBack(true, onClose, BACK_LEVEL.overlay);
  const text = query.trim().toLowerCase();
  const results = text
    ? PHONE_APPS.filter((app) => `${labelFor(app)} ${app.name}`.toLowerCase().includes(text))
    : apps(SUGGESTIONS);

  return (
    <div className="phone-search" role="dialog" aria-modal="true" aria-label="Search" onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
      <div className="phone-search-bar">
        <label>
          <Search size={16} strokeWidth={2.4} />
          <input
            type="search"
            value={query}
            placeholder="Search"
            aria-label="Search apps"
            enterKeyHint="go"
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && results[0]) onOpen(results[0].id); }}
          />
        </label>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
      <h2>{text ? "Apps" : "Siri Suggestions"}</h2>
      {results.length > 0
        ? <div className="phone-search-grid">{results.map((app) => <AppButton key={app.id} app={app} onOpen={onOpen} />)}</div>
        : <p className="phone-search-empty">No Results</p>}
    </div>
  );
}

// ─── Lock Screen ─────────────────────────────────────────────────────────────
export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A screen you push up and away, like the Lock Screen and Notification Center: it follows the finger
 * (through --lift, which its CSS turns into a transform) and `onLift` runs once it's pushed far enough.
 * A tap on an empty spot runs `onTap`. Drags that start on a control (a button, link, field or slider, or
 * the home indicator, which has a swipe of its own) are left to it.
 */
export function useLiftGesture(onLift: () => void, onTap?: () => void, enabled = true) {
  const drag = useRef<{ y: number; id: number } | null>(null);
  const end = (event: PointerEvent<HTMLElement>, act: boolean) => {
    const start = drag.current;
    drag.current = null;
    const element = event.currentTarget;
    delete element.dataset.dragging;
    element.style.removeProperty("--lift");
    if (!act || start?.id !== event.pointerId) return;
    const lift = start.y - event.clientY;
    if (lift > 60) onLift();
    else if (Math.abs(lift) < 8) onTap?.();
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!enabled || event.button !== 0 || (event.target as HTMLElement).closest("button, a, input, [role='slider'], .phone-home-zone")) return;
      drag.current = { y: event.clientY, id: event.pointerId };
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "";
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const start = drag.current;
      if (start?.id === event.pointerId) event.currentTarget.style.setProperty("--lift", `${Math.max(0, start.y - event.clientY)}px`);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => end(event, true),
    // A scroll that takes over the touch (in Notification Center's list) cancels the drag.
    onPointerCancel: (event: PointerEvent<HTMLElement>) => end(event, false),
  };
}

/** The date over the big clock, on the Lock Screen and in Notification Center. */
export function LockClock() {
  const now = useClock();
  return (
    <div className="phone-lock-clock">
      <p>{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
      <time>{shortTime(now)}</time>
    </div>
  );
}

/** Swipe up (or tap) to unlock. The screen follows the finger and slides away over the Home Screen. */
export function PhoneLockScreen({ onReveal, onUnlock }: { onReveal: () => void; onUnlock: (appId?: AppId) => void }) {
  const [torch, setTorch] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const unlock = (appId?: AppId) => {
    if (leaving) return;
    onReveal();
    if (reducedMotion()) { onUnlock(appId); return; }
    setLeaving(true);
    window.setTimeout(() => onUnlock(appId), 420);
  };
  // A swipe up unlocks, as on an iPhone. So does a tap, since that's all a mouse does easily.
  const gesture = useLiftGesture(() => unlock(), () => unlock(), !leaving);

  return (
    <section className={`phone-lock${leaving ? " is-leaving" : ""}`} aria-label="Lock Screen" {...gesture}>
      <PhoneStatusBar tone="light" showTime={false} />
      <Lock className="phone-lock-padlock" size={15} strokeWidth={2.6} aria-hidden="true" />
      <LockClock />
      <div className="phone-lock-controls">
        <button type="button" className={torch ? "is-on" : undefined} aria-label="Flashlight" aria-pressed={torch} onClick={() => setTorch((on) => !on)}>
          <Flashlight size={21} strokeWidth={2} />
        </button>
        <button type="button" aria-label="Open Gallery" onClick={() => unlock("photos")}><Camera size={21} strokeWidth={2} /></button>
      </div>
      <button type="button" className="phone-lock-hint" onClick={() => unlock()}>Swipe up to open</button>
      <span className="phone-home-indicator" aria-hidden="true" />
    </section>
  );
}

// ─── Home indicator ──────────────────────────────────────────────────────────
/** The bar along the bottom of an open app: swipe up from it, or click it, to go back to the Home Screen
 *  (or, in Notification Center, to put it away). */
export function HomeIndicator({ tone, onHome, label = "Go to Home Screen", hint = "Swipe up to go Home" }: {
  tone: PhoneTone; onHome: () => void; label?: string; hint?: string;
}) {
  const start = useRef<{ y: number; id: number; onBar: boolean } | null>(null);
  return (
    <div
      className={`phone-home-zone is-${tone}`}
      onPointerDown={(event) => {
        start.current = { y: event.clientY, id: event.pointerId, onBar: (event.target as HTMLElement).classList.contains("phone-home-indicator") };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const from = start.current;
        if (from?.id === event.pointerId && from.y - event.clientY > 24) { start.current = null; onHome(); }
      }}
      onPointerUp={(event) => {
        // Pointer capture sends the click to this zone rather than the bar, so a tap on the bar is handled here.
        const from = start.current;
        start.current = null;
        if (from?.onBar && from.id === event.pointerId && Math.abs(from.y - event.clientY) < 8) onHome();
      }}
      onPointerCancel={() => { start.current = null; }}
    >
      <button type="button" className="phone-home-indicator" onClick={onHome} aria-label={label} title={hint} />
    </div>
  );
}
