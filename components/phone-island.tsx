"use client";

// The phone's Dynamic Island: the black pill around the camera, which grows to show what's going on. There's one island
// for the whole phone, above every screen, and it changes shape rather than being replaced:
//
//  - Idle, it's just the pill. Tap it and it gives a little, as on an iPhone.
//  - Something running in an app you've left (a song, a timer, the stopwatch, the flashlight) shows on either side of
//    the camera, and a second thing in a bubble of its own beside it.
//  - Tap or hold it to open it out, with controls. Swipe up or tap elsewhere to close it, and swipe it sideways to put
//    it away. (On an iPhone a tap opens the app and only holding opens the island, which few visitors would find.)
//  - An alarm or timer going off opens it by itself, and short alerts pass through it: Face ID as the phone unlocks,
//    Focus, the charger, Back at the Home Screen (lib/island.ts).
//
// As on iOS, an app that's open doesn't also show in the island: go Home and it appears there.

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ArrowLeft, Flag, Flashlight, Lock, Moon, Pause, Play, Repeat2, RotateCcw, Sun, SunDim, Timer as TimerIcon, X } from "lucide-react";
import { NowPlayingPanel, Waveform } from "@/components/now-playing";
import { useBattery } from "@/components/widgets/use-battery";
import { useNow } from "@/components/widgets/use-clock";
import type { AppId } from "@/constants/apps";
import {
  cancelTimer, clockLabel, lapStopwatch, pauseTimer, resetStopwatch, resumeTimer, snoozeRinging, startStopwatch, startTimer, stopRinging,
  stopStopwatch, stopwatchElapsed, timerLabel, timerLeft, useClockState, type ClockState, type Ringing,
} from "@/lib/clock";
import { showIslandAlert, useIslandAlert, type ShownAlert } from "@/lib/island";
import { useNowPlaying } from "@/lib/music";
import { growFrom } from "@/lib/phone-apps";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { requestPlace } from "@/lib/places";
import { getSettings, onSettingsChange } from "@/lib/settings";
import { setTorch, setTorchLevel, useTorch } from "@/lib/torch";

// ─── What's running ──────────────────────────────────────────────────────────
type ActivityKind = "music" | "timer" | "stopwatch" | "torch";

type Activity = {
  kind: ActivityKind;
  /** Different each time it starts, so one that was swiped away comes back when it's started again. */
  run: string;
  /** The app it belongs to, if it has one. */
  app: AppId | null;
  /** What it is, read out. */
  label: string;
};

/** Everything running, in the order the island shows it: the first beside the camera, the second in the bubble. */
export function useActivities(): Activity[] {
  const { track, playing, run } = useNowPlaying();
  const { timer, stopwatch } = useClockState();
  const torch = useTorch();
  const list: Activity[] = [];
  if (track) list.push({ kind: "music", run: `music-${run}`, app: "music", label: `${playing ? "Now playing" : "Paused"}: ${track.title}, ${track.artist}` });
  if (timer.state !== "idle") list.push({ kind: "timer", run: `timer-${timer.endsAt}`, app: "clock", label: timer.state === "paused" ? "Timer paused" : "Timer running" });
  if (stopwatch.running || stopwatch.elapsed > 0) list.push({ kind: "stopwatch", run: `stopwatch-${stopwatch.startedAt}`, app: "clock", label: stopwatch.running ? "Stopwatch running" : "Stopwatch stopped" });
  if (torch.on) list.push({ kind: "torch", run: `torch-${torch.run}`, app: null, label: "Flashlight on" });
  return list;
}

// ─── Shapes ──────────────────────────────────────────────────────────────────
type Shape = { width: string; height: number; radius: number };

/** The camera's own width: content sits on either side of it. */
const CAMERA = 122;
const pill = (width: number, height = 35): Shape => ({ width: `${width}px`, height, radius: height / 2 });
const card = (height: number, radius: number): Shape => ({ width: "min(100vw - 20px, 371px)", height, radius });

/** Room for the two sides of a compact activity. A timer over an hour long has more digits to fit. */
function compactShape(kind: ActivityKind, clock: ClockState, now: number): Shape {
  const long = kind === "timer" ? clock.timer.duration >= 3_600_000 : kind === "stopwatch" && stopwatchElapsed(clock.stopwatch, now) >= 3_600_000;
  const side = kind === "music" ? 36 : kind === "torch" ? 32 : long ? 62 : 48;
  return pill(CAMERA + side * 2);
}

const OPEN_SHAPE: Record<ActivityKind, Shape> = {
  music: card(178, 40),
  timer: card(84, 42),
  stopwatch: card(84, 42),
  torch: card(84, 42),
};

const ALERT_SHAPE: Record<ShownAlert["kind"], Shape> = {
  "face-id": { width: "112px", height: 112, radius: 34 },
  focus: pill(226, 37),
  charging: pill(258, 37),
  "low-battery": pill(298, 37),
  exit: pill(264, 44),
};

// ─── Compact ─────────────────────────────────────────────────────────────────
function Cover() {
  const { track } = useNowPlaying();
  // eslint-disable-next-line @next/next/no-img-element
  return track ? <img className="phone-island-cover" src={track.cover} alt="" draggable={false} /> : null;
}

/** An orange ring that empties as the timer runs down. */
function TimerRing({ left }: { left: number }) {
  return (
    <svg className="phone-island-ring" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8" />
      <circle cx="10" cy="10" r="8" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - left} />
    </svg>
  );
}

/** One activity at its smallest: `full` has a part on each side of the camera, otherwise it's just what fits in the bubble. */
function CompactView({ kind, clock, now, full }: { kind: ActivityKind; clock: ClockState; now: number; full: boolean }) {
  const { playing } = useNowPlaying();
  const { timer, stopwatch } = clock;
  const left = timerLeft(timer, now) / Math.max(1, timer.duration);
  const start: Record<ActivityKind, ReactNode> = {
    music: <Cover />,
    timer: <TimerRing left={Math.min(1, left)} />,
    stopwatch: <TimerIcon className="phone-island-orange" size={18} strokeWidth={2.4} />,
    torch: <Flashlight className="phone-island-blue" size={18} strokeWidth={2.4} fill="currentColor" />,
  };
  if (!full) return start[kind];
  return (
    <>
      <span className="phone-island-side">{start[kind]}</span>
      <span className="phone-island-side is-end">
        {kind === "music" && <Waveform playing={playing} />}
        {kind === "timer" && <time className={timer.state === "paused" ? "is-paused" : undefined}>{timerLabel(timer, now)}</time>}
        {kind === "stopwatch" && <time className={stopwatch.running ? undefined : "is-paused"}>{clockLabel(stopwatchElapsed(stopwatch, now))}</time>}
      </span>
    </>
  );
}

// ─── Open ────────────────────────────────────────────────────────────────────
function Round({ label, tone, onClick, autoFocus, children }: { label: string; tone?: "orange" | "blue" | "red"; onClick: () => void; autoFocus?: boolean; children: ReactNode }) {
  return <button type="button" className={`phone-island-round${tone ? ` is-${tone}` : ""}`} onClick={onClick} aria-label={label} autoFocus={autoFocus}>{children}</button>;
}

function Readout({ title, time, onClick }: { title: string; time: string; onClick: () => void }) {
  return (
    <button type="button" className="phone-island-readout" onClick={onClick} aria-label={`${title}, ${time}. Open Clock`}>
      <span>{title}</span><time>{time}</time>
    </button>
  );
}

function ClockOpen({ kind, clock, now, onOpenApp, onDone }: { kind: "timer" | "stopwatch"; clock: ClockState; now: number; onOpenApp: (id: AppId) => void; onDone?: () => void }) {
  const { timer, stopwatch } = clock;
  const openClock = () => { requestPlace("clock", kind === "timer" ? "timers" : "stopwatch"); onOpenApp("clock"); };
  if (kind === "timer") {
    const paused = timer.state === "paused";
    return (
      <div className="phone-island-row">
        <Round label={paused ? "Resume" : "Pause"} tone="orange" onClick={paused ? resumeTimer : pauseTimer}>
          {paused ? <Play size={22} fill="currentColor" strokeWidth={0} /> : <Pause size={22} fill="currentColor" strokeWidth={0} />}
        </Round>
        <Round label="Cancel timer" onClick={() => { cancelTimer(); onDone?.(); }}><X size={22} strokeWidth={2.6} /></Round>
        <Readout title="Timer" time={timerLabel(timer, now)} onClick={openClock} />
      </div>
    );
  }
  return (
    <div className="phone-island-row">
      <Round label={stopwatch.running ? "Stop" : "Start"} tone="orange" onClick={stopwatch.running ? stopStopwatch : startStopwatch}>
        {stopwatch.running ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Play size={22} fill="currentColor" strokeWidth={0} />}
      </Round>
      {stopwatch.running
        ? <Round label="Lap" onClick={lapStopwatch}><Flag size={20} strokeWidth={2.4} /></Round>
        : <Round label="Reset" onClick={() => { resetStopwatch(); onDone?.(); }}><RotateCcw size={20} strokeWidth={2.6} /></Round>}
      <Readout title={stopwatch.laps.length ? `Lap ${stopwatch.laps.length + 1}` : "Stopwatch"} time={clockLabel(stopwatchElapsed(stopwatch, now))} onClick={openClock} />
    </div>
  );
}

function TorchOpen({ onDone }: { onDone: () => void }) {
  const { level } = useTorch();
  return (
    <div className="phone-island-row">
      <Round label="Turn off flashlight" tone="blue" onClick={() => { setTorch(false); onDone(); }}><Flashlight size={22} strokeWidth={2.2} fill="currentColor" /></Round>
      <div className="phone-island-beam">
        <SunDim size={18} strokeWidth={2.4} aria-hidden="true" />
        <input
          type="range" min={10} max={100} value={Math.round(level * 100)} aria-label="Flashlight brightness"
          onChange={(event) => setTorchLevel(Number(event.target.value) / 100)}
          style={{ "--fill": `${((level * 100 - 10) / 90) * 100}%` } as CSSProperties}
        />
        <Sun size={20} strokeWidth={2.4} aria-hidden="true" />
      </div>
    </div>
  );
}

/** What's running, as cards on the Lock Screen and in Notification Center. (The flashlight has its button there.) */
export function LiveActivities({ onOpenApp }: { onOpenApp: (id: AppId) => void }) {
  const clock = useClockState();
  const now = useNow(clock.timer.state === "running" || clock.stopwatch.running);
  const running = useActivities();
  if (!running.some((item) => item.kind !== "torch")) return null;
  return (
    <div className="phone-live-list">
      {running.map(({ kind, label }) => kind !== "torch" && (
        <div key={kind} className="phone-live" role="group" aria-label={label}>
          {kind === "music" ? <NowPlayingPanel onOpen={() => onOpenApp("music")} /> : <ClockOpen kind={kind} clock={clock} now={now} onOpenApp={onOpenApp} />}
        </div>
      ))}
    </div>
  );
}

/** An alarm or timer going off. */
function RingingOpen({ ringing, duration, onDone }: { ringing: Ringing; duration: number; onDone: () => void }) {
  const stop = () => { stopRinging(); onDone(); };
  return (
    <div className="phone-island-row is-ringing">
      <div className="phone-island-ringing-text"><span>{ringing.title}</span><strong>{ringing.subtitle}</strong></div>
      {ringing.kind === "timer" && <Round label="Repeat timer" tone="orange" onClick={() => { stop(); startTimer(duration); }}><Repeat2 size={22} strokeWidth={2.6} /></Round>}
      {ringing.canSnooze && <button type="button" className="phone-island-pill-button is-orange" onClick={() => { snoozeRinging(); onDone(); }}>Snooze</button>}
      <Round label="Stop" onClick={stop} autoFocus><X size={22} strokeWidth={2.6} /></Round>
    </div>
  );
}

// ─── Alerts ──────────────────────────────────────────────────────────────────
/** Face ID: the glyph draws itself, then turns into a tick. */
function FaceId() {
  return (
    <svg className="phone-face-id" viewBox="0 0 64 64" aria-hidden="true">
      <g className="is-face">
        <path d="M6 19v-5a8 8 0 0 1 8-8h5M45 6h5a8 8 0 0 1 8 8v5M58 45v5a8 8 0 0 1-8 8h-5M19 58h-5a8 8 0 0 1-8-8v-5" pathLength="1" />
        <path d="M22 23v5M42 23v5M33 23v11a3 3 0 0 1-3 3h-1M23 43c5 5 13 5 18 0" pathLength="1" />
      </g>
      <g className="is-tick">
        <circle cx="32" cy="32" r="25" pathLength="1" />
        <path d="m21 33 8 8 14-17" pathLength="1" />
      </g>
    </svg>
  );
}

function BatteryLevel({ level, low }: { level: number; low?: boolean }) {
  return (
    <span className={`phone-island-battery${low ? " is-low" : ""}`}>
      {level}%<i><b style={{ width: `${Math.max(8, level)}%` }} /></i>
    </span>
  );
}

function alertText(alert: ShownAlert): string {
  switch (alert.kind) {
    case "face-id": return "Unlocked";
    case "focus": return `Do Not Disturb ${alert.on ? "on" : "off"}`;
    case "charging": return `Charging, ${alert.level} percent`;
    case "low-battery": return `Low battery, ${alert.level} percent`;
    case "exit": return "Go back again to exit";
  }
}

function AlertView({ alert }: { alert: ShownAlert }) {
  switch (alert.kind) {
    case "face-id": return <FaceId />;
    case "focus": return (
      <>
        <span className="phone-island-side"><Moon className={alert.on ? "phone-island-purple" : "phone-island-grey"} size={18} fill="currentColor" strokeWidth={0} /></span>
        <span className={`phone-island-side is-end ${alert.on ? "phone-island-purple" : "phone-island-grey"}`}>{alert.on ? "On" : "Off"}</span>
      </>
    );
    case "charging": return <><span className="phone-island-side">Charging</span><span className="phone-island-side is-end"><BatteryLevel level={alert.level} /></span></>;
    case "low-battery": return <><span className="phone-island-side">Low Battery</span><span className="phone-island-side is-end"><BatteryLevel level={alert.level} low /></span></>;
    case "exit": return <><span className="phone-island-alert-icon"><ArrowLeft size={16} strokeWidth={2.8} /></span><span className="phone-island-message">{alertText(alert)}</span></>;
  }
}

/** Watches for things that show an alert wherever they were changed from: Focus, and the charger. */
function useSystemAlerts() {
  const battery = useBattery();
  const level = battery?.level;
  const charging = battery?.charging;
  const last = useRef<{ charging?: boolean; level?: number }>({});

  useEffect(() => {
    let focus = getSettings().focusMode;
    return onSettingsChange(() => {
      const next = getSettings().focusMode;
      if (next === focus) return;
      focus = next;
      showIslandAlert({ kind: "focus", on: next });
    });
  }, []);

  useEffect(() => {
    const before = last.current;
    last.current = { charging, level };
    if (level === undefined || before.level === undefined) return;
    if (charging && before.charging === false) showIslandAlert({ kind: "charging", level });
    // iOS warns at 20% and again at 10%.
    else if (!charging && [20, 10].some((mark) => level <= mark && before.level! > mark)) showIslandAlert({ kind: "low-battery", level }, 3200);
  }, [charging, level]);
}

/** The flashlight's light, over the whole screen but under the island. */
export function TorchGlow() {
  const { on, level } = useTorch();
  return on ? <div className="phone-torch" style={{ "--beam": level } as CSSProperties} aria-hidden="true" /> : null;
}

// ─── The island ──────────────────────────────────────────────────────────────
type PhoneIslandProps = {
  /** At the Lock Screen: the island holds the padlock, and what's running is on the Lock Screen instead. */
  locked: boolean;
  /** Notification Center is down, which lists what's running itself. */
  covered: boolean;
  openApp: AppId | null;
  onOpenApp: (id: AppId) => void;
};

export default function PhoneIsland({ locked, covered, openApp, onOpenApp }: PhoneIslandProps) {
  const clock = useClockState();
  const alert = useIslandAlert();
  const running = useActivities();
  const now = useNow(clock.timer.state === "running" || clock.stopwatch.running);
  const [open, setOpen] = useState<ActivityKind | null>(null);
  const [putAway, setPutAway] = useState<string[]>([]);
  const [nudged, setNudged] = useState(false);
  const pillRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; id: number; hold: number } | null>(null);
  useSystemAlerts();

  const { ringing } = clock;
  const shown = locked || covered ? [] : running.filter((item) => (!item.app || item.app !== openApp) && !putAway.includes(item.run));
  // Whatever it was open for has ended, or its own app is on screen now.
  if (open && !shown.some((item) => item.kind === open)) setOpen(null);
  const expanded = !ringing && !alert && open ? shown.find((item) => item.kind === open) : undefined;
  const [first, second] = shown;
  const quiet = !ringing && !alert && !expanded;
  const compact = quiet ? first : undefined;
  const bubble = compact ? second : undefined;

  const mode = ringing ? "ringing" : alert ? alert.kind : expanded ? `open-${expanded.kind}` : compact ? `compact-${compact.kind}` : locked ? "locked" : "idle";
  const shape = ringing ? card(84, 42)
    : alert ? ALERT_SHAPE[alert.kind]
      : expanded ? OPEN_SHAPE[expanded.kind]
        : compact ? compactShape(compact.kind, clock, now)
          : pill(locked ? CAMERA + 60 : CAMERA);

  const collapse = () => setOpen(null);
  const expand = (kind: ActivityKind) => { navigator.vibrate?.(8); setOpen(kind); };
  const launch = (id: AppId) => { growFrom(id, pillRef.current); collapse(); onOpenApp(id); };
  // Back closes an open island before anything else.
  usePhoneBack(Boolean(expanded), collapse, BACK_LEVEL.overlay);

  // An open island takes the keyboard, so Escape closes it and Tab goes to its controls.
  const isOpen = Boolean(expanded);
  useEffect(() => {
    if (!isOpen) return;
    pillRef.current?.focus({ preventScroll: true });
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [isOpen]);

  // The time and the battery sit beside the pill, so the status bar has to know how wide it is. An open island covers them.
  const covers = Boolean(ringing || expanded);
  const besideIt = covers || alert?.kind === "face-id" ? null : bubble ? `calc(${shape.width} + 43px)` : shape.width;
  useEffect(() => {
    const root = document.documentElement;
    if (besideIt) root.style.setProperty("--phone-island-w", besideIt);
    root.toggleAttribute("data-island-open", covers);
  }, [besideIt, covers]);
  useEffect(() => () => {
    document.documentElement.style.removeProperty("--phone-island-w");
    document.documentElement.removeAttribute("data-island-open");
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // A slider inside keeps its own drags.
    if (event.button !== 0 || (event.target as HTMLElement).closest("input")) return;
    if (quiet && !compact) { setNudged(true); return; }
    const hold = compact ? window.setTimeout(() => { press.current = null; expand(compact.kind); }, 320) : 0;
    press.current = { x: event.clientX, y: event.clientY, id: event.pointerId, hold };
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = press.current;
    press.current = null;
    if (start?.id !== event.pointerId) return;
    window.clearTimeout(start.hold);
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (compact) {
      if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) setPutAway((list) => [...list, compact.run]);
      else expand(compact.kind);
    } else if (expanded && dy < -24) collapse();
  };
  const onPointerCancel = () => {
    window.clearTimeout(press.current?.hold);
    press.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!compact || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    expand(compact.kind);
  };

  // What the pill is to a screen reader depends on what it's showing.
  const semantics = compact ? { role: "button", tabIndex: 0, "aria-expanded": false, "aria-label": `${compact.label}. Show controls` }
    : expanded ? { role: "dialog", tabIndex: -1, "aria-label": expanded.label }
      : ringing ? { role: "alertdialog", "aria-label": `${ringing.title} ${ringing.subtitle}` }
        : {};

  return (
    <>
      <span className="sr-only" role="status">{alert ? alertText(alert) : ""}</span>
      {expanded && <div className="phone-island-scrim" onClick={collapse} aria-hidden="true" />}
      <div
        ref={pillRef}
        className={`phone-island-pill is-${mode}${covers ? " is-open" : ""}${nudged ? " is-nudged" : ""}${bubble ? " has-bubble" : ""}`}
        style={{ width: shape.width, height: shape.height, borderRadius: shape.radius }}
        {...semantics}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
        onAnimationEnd={(event) => { if (event.target === event.currentTarget) setNudged(false); }}
      >
        <div key={alert ? alert.id : mode} className="phone-island-content" style={{ width: shape.width, height: shape.height }}>
          {/* Laid out at its final size at once, so it doesn't reflow while the island grows. */}
          {ringing ? <RingingOpen ringing={ringing} duration={clock.timer.duration} onDone={collapse} />
            : alert ? <AlertView alert={alert} />
              : expanded?.kind === "music" ? <NowPlayingPanel onOpen={() => launch("music")} />
                : expanded?.kind === "torch" ? <TorchOpen onDone={collapse} />
                  : expanded?.kind === "timer" || expanded?.kind === "stopwatch" ? <ClockOpen kind={expanded.kind} clock={clock} now={now} onOpenApp={launch} onDone={collapse} />
                    : compact ? <CompactView kind={compact.kind} clock={clock} now={now} full />
                      : locked ? <span className="phone-island-side"><Lock size={15} strokeWidth={2.8} /></span>
                        : null}
        </div>
      </div>
      {bubble && (
        <button type="button" className="phone-island-bubble" onClick={() => expand(bubble.kind)} aria-label={`${bubble.label}. Show controls`}>
          <CompactView kind={bubble.kind} clock={clock} now={now} full={false} />
        </button>
      )}
    </>
  );
}
