"use client";

// The portfolio on a phone, dressed as an iPhone: the status bar with the Dynamic Island, the Lock Screen,
// the Home Screen with widgets and a Dock, Spotlight search, and the home indicator that leads back home.
// Only the phone layout uses this file; the laptop view never renders it.

import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type TouchEvent } from "react";
import { Camera, Flashlight, Lock, Search } from "lucide-react";
import CalendarWidget from "@/components/widgets/calendar-widget";
import ClockWidget from "@/components/widgets/clock-widget";
import { useBattery } from "@/components/widgets/use-battery";
import { useClock } from "@/components/widgets/use-clock";
import { useSettings } from "@/lib/settings";
import { LAUNCHABLE_APPS, getApp, type AppDefinition, type AppId } from "@/constants/apps";

export type PhoneTone = "light" | "dark";

/** The Dock. On iOS, apps in the Dock don't also appear on the Home Screen pages. */
const DOCK: AppId[] = ["finder", "safari", "spotify", "contact"];
/** What Spotlight suggests before you type, like Siri Suggestions. */
const SUGGESTIONS: AppId[] = ["contact", "finder", "notes", "terminal"];
/** Names that are different on an iPhone. */
const PHONE_LABELS: Partial<Record<AppId, string>> = { "system-settings": "Settings" };
/** Apps that stay dark in Light appearance, so the status bar and home indicator over them are white. */
const DARK_APPS: AppId[] = ["calculator", "spotify", "terminal"];

/** White glyphs over the Home Screen and dark apps, black over light ones, like iOS. */
export const phoneTone = (appId: AppId | null, dark: boolean): PhoneTone =>
  !appId || dark || DARK_APPS.includes(appId) ? "light" : "dark";

const labelFor = (app: AppDefinition) => PHONE_LABELS[app.id] ?? app.desktopLabel ?? app.name;

const apps = (ids: AppId[]) => ids.map(getApp).filter((app): app is AppDefinition => Boolean(app));

/** Hours and minutes without AM/PM, as the status bar and Lock Screen show them. */
function shortTime(date: Date) {
  const cycle = new Intl.DateTimeFormat([], { hour: "numeric" }).resolvedOptions().hourCycle ?? "h12";
  const hours = cycle === "h12" || cycle === "h11" ? date.getHours() % 12 || 12 : String(date.getHours()).padStart(2, "0");
  return `${hours}:${String(date.getMinutes()).padStart(2, "0")}`;
}

// ─── App icons ───────────────────────────────────────────────────────────────
type Tile = { background?: string; scale?: number; glyph?: string };

/** iOS icons fill their rounded square. The macOS artwork here sits in the middle 80% of its image, so
 *  the tile zooms it to fill (CSS default); a few logos and glyphs sit on a tile of their own instead. */
const TILES: Partial<Record<AppId, Tile>> = {
  contact: { background: "#a27c4b", scale: 1.2 },
  spotify: { background: "#000", scale: 0.72 },
  resume: { background: "#fff", glyph: "#e5322d" },
};

function AppIcon({ app }: { app: AppDefinition }) {
  const tile = TILES[app.id] ?? {};
  const style = { background: tile.background, "--icon-scale": tile.scale } as CSSProperties;
  if (tile.glyph) {
    const mask = `url("${app.icon}")`;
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
export function PhoneHome({ hidden, onOpen, onSearch }: { hidden: boolean; onOpen: (id: AppId) => void; onSearch: () => void }) {
  const pageApps = LAUNCHABLE_APPS.filter((app) => !DOCK.includes(app.id));
  return (
    <section className="phone-home" aria-label="Home Screen" inert={hidden} aria-hidden={hidden || undefined}>
      <div className="phone-home-page">
        {/* Two small widgets, each the size of four icons, with its name underneath like iOS. */}
        <div className="nc-widgets phone-widgets">
          <div className="phone-widget"><CalendarWidget compact /><span>Calendar</span></div>
          <div className="phone-widget"><ClockWidget compact /><span>Clock</span></div>
        </div>
        <div className="phone-grid">
          {pageApps.map((app) => <AppButton key={app.id} app={app} onOpen={onOpen} />)}
        </div>
      </div>
      <button type="button" className="phone-search-pill" onClick={onSearch}><Search size={12} strokeWidth={2.8} />Search</button>
      <nav className="phone-dock" aria-label="Dock">
        {apps(DOCK).map((app) => <AppButton key={app.id} app={app} onOpen={onOpen} showLabel={false} />)}
      </nav>
    </section>
  );
}

// ─── Spotlight ───────────────────────────────────────────────────────────────
export function PhoneSearch({ onClose, onOpen }: { onClose: () => void; onOpen: (id: AppId) => void }) {
  const [query, setQuery] = useState("");
  const text = query.trim().toLowerCase();
  const results = text
    ? LAUNCHABLE_APPS.filter((app) => `${labelFor(app)} ${app.name}`.toLowerCase().includes(text))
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
/** Swipe up (or tap) to unlock. The screen follows the finger and slides away over the Home Screen. */
export function PhoneLockScreen({ onReveal, onUnlock }: { onReveal: () => void; onUnlock: (appId?: AppId) => void }) {
  const now = useClock();
  const [torch, setTorch] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const drag = useRef<{ y: number; id: number } | null>(null);

  const unlock = (appId?: AppId) => {
    if (leaving) return;
    onReveal();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { onUnlock(appId); return; }
    setLeaving(true);
    window.setTimeout(() => onUnlock(appId), 420);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (leaving || (event.target as HTMLElement).closest("button")) return;
    drag.current = { y: event.clientY, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.dataset.dragging = "";
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current;
    if (start?.id === event.pointerId) event.currentTarget.style.setProperty("--lift", `${Math.max(0, start.y - event.clientY)}px`);
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current;
    drag.current = null;
    const element = event.currentTarget;
    delete element.dataset.dragging;
    element.style.removeProperty("--lift");
    if (start?.id !== event.pointerId) return;
    // A swipe up unlocks, as on an iPhone. So does a tap, since that's all a mouse does easily.
    const lift = start.y - event.clientY;
    if (lift > 60 || Math.abs(lift) < 8) unlock();
  };

  return (
    <section
      className={`phone-lock${leaving ? " is-leaving" : ""}`}
      aria-label="Lock Screen"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <PhoneStatusBar tone="light" showTime={false} />
      <Lock className="phone-lock-padlock" size={15} strokeWidth={2.6} aria-hidden="true" />
      <div className="phone-lock-clock">
        <p>{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
        <time>{shortTime(now)}</time>
      </div>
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
/** The bar along the bottom of an open app: swipe up from it, or click it, to go back to the Home Screen. */
export function HomeIndicator({ tone, onHome }: { tone: PhoneTone; onHome: () => void }) {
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
      <button type="button" className="phone-home-indicator" onClick={onHome} aria-label="Go to Home Screen" title="Swipe up to go Home" />
    </div>
  );
}
