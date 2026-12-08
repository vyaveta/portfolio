"use client";

// Notification Center and Control Center on a phone, as on an iPhone. Pull down from the top left for
// Notification Center (the Lock Screen with your notifications) and from the top right for Control
// Center. Swipe up, tap an empty spot, press Back or Escape to put either away. Phone only: the laptop
// keeps the macOS versions.

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { Antenna, Bluetooth, Calculator, Camera, Contrast, Flashlight, LockOpen, Moon, Play, Plane, SkipBack, SkipForward, Sun, SunMoon, Timer, Volume1, Volume2, VolumeX, Wifi, X } from "lucide-react";
import type { DesktopNotification } from "@/components/notification-center";
import { AppIcon, HomeIndicator, LockClock, PhoneStatusBar, reducedMotion, useLiftGesture } from "@/components/phone";
import { useClock } from "@/components/widgets/use-clock";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { updateSettings, useIsDark, useSettings } from "@/lib/settings";
import { getApp, type AppId } from "@/constants/apps";

/** A full-screen panel (`ref`, which takes focus): it animates away before `onClose`, and Back and Escape
 *  close it too. */
function usePanel(ref: RefObject<HTMLElement | null>, onClose: () => void, exitMs: number) {
  const leavingRef = useRef(false);
  const timers = useRef<number[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [handingOff, setHandingOff] = useState(false);

  /** Starts the exit, then after `delay` runs `next` (opening an app, say) or else `onClose`. */
  const close = (next?: () => void, delay = exitMs) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    if (next) setHandingOff(true);
    const then = next ?? onClose;
    if (reducedMotion()) { then(); return; }
    timers.current.push(window.setTimeout(then, delay));
  };

  // Back closes the panel. One leaving to open an app keeps its Back press until the app opens and
  // takes it over, rather than giving it up and the app asking for a new one.
  usePhoneBack(!leaving || handingOff, () => close(), BACK_LEVEL.overlay);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, [ref]);

  const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
  return { leaving, close, onKeyDown };
}

// ─── Notification Center ─────────────────────────────────────────────────────
/** "now", "5m ago", "2h ago", then the day, as iOS dates notifications. */
function ago(time: number, now: number) {
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(time).toLocaleDateString(undefined, { weekday: "short" });
}

/** A notification: tap to open its app, swipe it left to clear it. */
function CoverNotification({ item, now, onOpen, onDismiss }: { item: DesktopNotification; now: number; onOpen: () => void; onDismiss: () => void }) {
  const app = item.appId ? getApp(item.appId as AppId) : undefined;
  const swipe = useRef<{ x: number; y: number; id: number; dx: number; sideways: boolean } | null>(null);
  const swiped = useRef(false);
  const [gone, setGone] = useState(false);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId, dx: 0, sideways: false };
    swiped.current = false;
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const start = swipe.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (!start.sideways) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(event.clientY - start.y)) return;
      start.sideways = true;
      swiped.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.swiping = "";
    }
    start.dx = dx;
    // Left follows the finger; right only gives a little.
    event.currentTarget.style.setProperty("--swipe", `${dx < 0 ? dx : dx / 4}px`);
  };
  const onPointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const start = swipe.current;
    swipe.current = null;
    const element = event.currentTarget;
    delete element.dataset.swiping;
    element.style.removeProperty("--swipe");
    if (start?.sideways && start.dx < -90) {
      setGone(true);
      window.setTimeout(onDismiss, reducedMotion() ? 0 : 200);
    }
  };

  return (
    <button
      type="button"
      className={`phone-note${gone ? " is-gone" : ""}`}
      onClick={() => { if (!swiped.current) onOpen(); }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {app ? <AppIcon app={app} /> : <img src={item.icon} alt="" />}
      <span className="phone-note-text">
        <span className="phone-note-head"><strong>{item.title}</strong><time>{ago(item.createdAt, now)}</time></span>
        <span className="phone-note-body">{item.message}</span>
      </span>
    </button>
  );
}

/** The Lock Screen pulled down over whatever is open, with the notifications along the bottom. */
export function PhoneNotificationCenter({ notifications, onClose, onOpenApp, onDismiss, onClear }: {
  notifications: DesktopNotification[];
  onClose: () => void;
  onOpenApp: (appId: AppId) => void;
  onDismiss: (ids: string[]) => void;
  onClear: () => void;
}) {
  const now = useClock().getTime();
  const [torch, setTorch] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const panel = usePanel(ref, onClose, 380);
  const gesture = useLiftGesture(() => panel.close(), () => panel.close(), !panel.leaving);
  // The sheet slides up, and the app opens as it goes.
  const open = (appId: AppId) => panel.close(() => onOpenApp(appId), 200);

  return (
    <section
      ref={ref}
      className={`phone-cover${panel.leaving ? " is-leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Notification Center"
      tabIndex={-1}
      onKeyDown={panel.onKeyDown}
      {...gesture}
    >
      <PhoneStatusBar tone="light" showTime={false} />
      <LockOpen className="phone-lock-padlock" size={15} strokeWidth={2.6} aria-hidden="true" />
      <LockClock />
      <div className="phone-cover-list">
        {notifications.length > 0 ? (
          <>
            <div className="phone-cover-header">
              <h2>Notification Center</h2>
              {/* As on iOS: the first tap turns the × into "Clear", the second clears. */}
              <button
                type="button"
                className={`phone-cover-clear${confirmClear ? " is-confirming" : ""}`}
                onClick={() => (confirmClear ? onClear() : setConfirmClear(true))}
                onBlur={() => setConfirmClear(false)}
                aria-label={confirmClear ? "Clear all notifications" : "Clear notifications"}
              >
                {confirmClear ? "Clear" : <X size={14} strokeWidth={2.8} />}
              </button>
            </div>
            {notifications.map((item) => (
              <CoverNotification
                key={item.id}
                item={item}
                now={now}
                onOpen={() => { if (item.appId) open(item.appId as AppId); }}
                onDismiss={() => onDismiss([item.id])}
              />
            ))}
          </>
        ) : (
          <p className="phone-cover-empty">No Older Notifications</p>
        )}
      </div>
      <div className="phone-lock-controls">
        <button type="button" className={torch ? "is-on" : undefined} aria-label="Flashlight" aria-pressed={torch} onClick={() => setTorch((on) => !on)}>
          <Flashlight size={21} strokeWidth={2} />
        </button>
        <button type="button" aria-label="Open Gallery" onClick={() => open("photos")}><Camera size={21} strokeWidth={2} /></button>
      </div>
      <HomeIndicator tone="light" onHome={() => panel.close()} label="Close Notification Center" hint="Swipe up to close" />
    </section>
  );
}

// ─── Control Center ──────────────────────────────────────────────────────────
/** Airplane Mode and Cellular Data have no setting of their own: they last for the visit. */
const radios = { airplane: false, cellular: true, before: { wifi: true, bluetooth: true } };

function Toggle({ label, icon, on, tone, onClick }: { label: string; icon: ReactNode; on: boolean; tone: "orange" | "green" | "blue"; onClick: () => void }) {
  return (
    <button type="button" className={`phone-cc-toggle tone-${tone}${on ? " is-on" : ""}`} aria-label={label} aria-pressed={on} onClick={onClick}>
      {icon}
    </button>
  );
}

function Round({ label, icon, on, onClick }: { label: string; icon: ReactNode; on?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`phone-cc-module phone-cc-round${on ? " is-on" : ""}`} aria-label={label} aria-pressed={on} onClick={onClick}>
      {icon}
    </button>
  );
}

/** A tall slider, filled from the bottom, that you drag up and down from wherever you touch it. */
function VerticalSlider({ label, icon, value, min, max, onChange }: {
  label: string; icon: ReactNode; value: number; min: number; max: number; onChange: (value: number) => void;
}) {
  const drag = useRef<{ y: number; value: number; id: number } | null>(null);
  const clamp = (next: number) => Math.round(Math.min(max, Math.max(min, next)));
  const step = (max - min) / 10;
  return (
    <div
      className="phone-cc-module phone-cc-slider"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      style={{ "--fill": (value - min) / (max - min) } as CSSProperties}
      onPointerDown={(event) => {
        drag.current = { y: event.clientY, value, id: event.pointerId };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.id !== event.pointerId) return;
        const height = event.currentTarget.offsetHeight;
        onChange(clamp(start.value + ((start.y - event.clientY) / height) * (max - min)));
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onKeyDown={(event) => {
        const delta = event.key === "ArrowUp" || event.key === "ArrowRight" ? step : event.key === "ArrowDown" || event.key === "ArrowLeft" ? -step : 0;
        if (!delta) return;
        event.preventDefault();
        onChange(clamp(value + delta));
      }}
    >
      <span className="phone-cc-slider-icon" aria-hidden="true">{icon}</span>
    </div>
  );
}

function volumeIcon(volume: number) {
  if (volume === 0) return <VolumeX size={22} strokeWidth={2.2} />;
  if (volume < 50) return <Volume1 size={22} strokeWidth={2.2} />;
  return <Volume2 size={22} strokeWidth={2.2} />;
}

/** iOS Control Center over a blur of the screen: connectivity, media, appearance, brightness and volume,
 *  Focus, and shortcuts along the bottom. */
export function PhoneControlCenter({ onClose, onOpenApp }: { onClose: () => void; onOpenApp: (appId: AppId) => void }) {
  const settings = useSettings();
  const dark = useIsDark();
  const [airplane, setAirplane] = useState(radios.airplane);
  const [cellular, setCellular] = useState(radios.cellular);
  const [torch, setTorch] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const panel = usePanel(ref, onClose, 260);
  const gesture = useLiftGesture(() => panel.close(), () => panel.close(), !panel.leaving);
  const open = (appId: AppId) => panel.close(() => onOpenApp(appId), 120);

  // Like iOS, Airplane Mode turns Wi-Fi and Bluetooth off, and puts them back as they were.
  const toggleAirplane = () => {
    const next = !airplane;
    radios.airplane = next;
    setAirplane(next);
    if (next) {
      radios.before = { wifi: settings.wifi, bluetooth: settings.bluetooth };
      updateSettings({ wifi: false, bluetooth: false });
    } else {
      updateSettings(radios.before);
    }
  };
  const toggleCellular = () => {
    radios.cellular = !cellular;
    setCellular(!cellular);
  };

  return (
    <section
      ref={ref}
      className={`phone-cc${panel.leaving ? " is-leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Control Center"
      tabIndex={-1}
      onKeyDown={panel.onKeyDown}
      {...gesture}
    >
      <PhoneStatusBar tone="light" showTime={false} />
      <div className="phone-cc-grid">
        <div className="phone-cc-module phone-cc-connectivity" role="group" aria-label="Connectivity">
          <Toggle label="Airplane Mode" tone="orange" on={airplane} onClick={toggleAirplane} icon={<Plane size={22} strokeWidth={2.2} />} />
          <Toggle label="Cellular Data" tone="green" on={cellular && !airplane} onClick={toggleCellular} icon={<Antenna size={22} strokeWidth={2.2} />} />
          <Toggle label="Wi-Fi" tone="blue" on={settings.wifi} onClick={() => updateSettings({ wifi: !settings.wifi })} icon={<Wifi size={22} strokeWidth={2.4} />} />
          <Toggle label="Bluetooth" tone="blue" on={settings.bluetooth} onClick={() => updateSettings({ bluetooth: !settings.bluetooth })} icon={<Bluetooth size={22} strokeWidth={2.4} />} />
        </div>
        <button type="button" className="phone-cc-module phone-cc-media" onClick={() => open("music")} aria-label="Not Playing. Open Music">
          <strong>Not Playing</strong>
          <span className="phone-cc-media-controls" aria-hidden="true">
            <SkipBack size={20} fill="currentColor" />
            <Play size={24} fill="currentColor" />
            <SkipForward size={20} fill="currentColor" />
          </span>
        </button>
        <Round label="Dark Mode" on={dark} onClick={() => updateSettings({ appearance: dark ? "light" : "dark" })} icon={<Contrast size={24} strokeWidth={2.2} />} />
        <Round label="Night Shift" on={settings.nightShift} onClick={() => updateSettings({ nightShift: !settings.nightShift })} icon={<SunMoon size={24} strokeWidth={2.2} />} />
        <VerticalSlider label="Brightness" min={20} max={100} value={settings.brightness} onChange={(brightness) => updateSettings({ brightness })} icon={<Sun size={22} strokeWidth={2.4} />} />
        <VerticalSlider label="Volume" min={0} max={100} value={settings.volume} onChange={(volume) => updateSettings({ volume })} icon={volumeIcon(settings.volume)} />
        <button
          type="button"
          className={`phone-cc-module phone-cc-focus${settings.focusMode ? " is-on" : ""}`}
          aria-pressed={settings.focusMode}
          onClick={() => updateSettings({ focusMode: !settings.focusMode })}
        >
          <span className="phone-cc-focus-icon"><Moon size={20} strokeWidth={2.2} fill={settings.focusMode ? "currentColor" : "none"} /></span>
          <span className="phone-cc-focus-label"><strong>{settings.focusMode ? "Do Not Disturb" : "Focus"}</strong>{settings.focusMode && <small>On</small>}</span>
        </button>
        <Round label="Flashlight" on={torch} onClick={() => setTorch((on) => !on)} icon={<Flashlight size={24} strokeWidth={2.2} />} />
        <Round label="Timer: open Clock" onClick={() => open("clock")} icon={<Timer size={24} strokeWidth={2.2} />} />
        <Round label="Open Calculator" onClick={() => open("calculator")} icon={<Calculator size={24} strokeWidth={2.2} />} />
        <Round label="Camera: open Gallery" onClick={() => open("photos")} icon={<Camera size={24} strokeWidth={2.2} />} />
      </div>
    </section>
  );
}
