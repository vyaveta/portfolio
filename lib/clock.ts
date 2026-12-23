// Clock app state: world clocks, alarms, the stopwatch and the timer.
// It lives outside the Clock window (and is saved to localStorage), so alarms and timers keep running
// with the app closed. components/clock-service.tsx checks it every second and rings when one is due.

import { useSyncExternalStore } from "react";
import { DEFAULT_TUNE_ID } from "@/lib/tunes";

export type Alarm = {
  id: string;
  hour: number;
  minute: number;
  label: string;
  enabled: boolean;
  /** Days it repeats on, 0 = Sunday. Empty: rings once, then turns itself off. */
  days: number[];
  tuneId: string;
  snooze: boolean;
  /** When a snoozed alarm rings again (ms). */
  snoozeUntil?: number;
  /** The minute it last rang ("2026-12-03 07:30"), so it rings once per minute even across reloads. */
  lastRang?: string;
};

export type Timer = {
  state: "idle" | "running" | "paused";
  /** Length the timer was set to (ms). */
  duration: number;
  /** When a running timer ends (ms since epoch). */
  endsAt: number;
  /** Time left while paused (ms). */
  remaining: number;
  tuneId: string;
};

export type Stopwatch = {
  running: boolean;
  /** When the current run started (ms since epoch). */
  startedAt: number;
  /** Time from earlier runs, before the last Stop (ms). */
  elapsed: number;
  /** Total elapsed time at each Lap press (ms). */
  laps: number[];
};

/** What's ringing right now. Not saved: a reload silences it. */
export type Ringing = { kind: "alarm" | "timer"; id: string; title: string; subtitle: string; tuneId: string; canSnooze: boolean };

export type ClockState = { cities: string[]; alarms: Alarm[]; timer: Timer; stopwatch: Stopwatch; ringing: Ringing | null };

export const SNOOZE_MINUTES = 9;

export const CITIES: { zone: string; name: string }[] = [
  { zone: "Asia/Kolkata", name: "Kochi" },
  { zone: "Asia/Dubai", name: "Dubai" },
  { zone: "Asia/Singapore", name: "Singapore" },
  { zone: "Asia/Tokyo", name: "Tokyo" },
  { zone: "Australia/Sydney", name: "Sydney" },
  { zone: "Europe/London", name: "London" },
  { zone: "Europe/Paris", name: "Paris" },
  { zone: "Europe/Berlin", name: "Berlin" },
  { zone: "America/New_York", name: "New York" },
  { zone: "America/Chicago", name: "Chicago" },
  { zone: "America/Los_Angeles", name: "Cupertino" },
  { zone: "America/Sao_Paulo", name: "São Paulo" },
  { zone: "America/Toronto", name: "Toronto" },
  { zone: "Pacific/Auckland", name: "Auckland" },
];

export const cityName = (zone: string) => CITIES.find((city) => city.zone === zone)?.name ?? zone.split("/").pop()!.replace(/_/g, " ");

const DEFAULT_STATE: ClockState = {
  cities: ["Asia/Kolkata", "America/Los_Angeles", "Europe/London", "Asia/Tokyo"],
  alarms: [
    { id: "alarm-weekday", hour: 7, minute: 0, label: "Alarm", enabled: false, days: [1, 2, 3, 4, 5], tuneId: DEFAULT_TUNE_ID, snooze: true },
  ],
  timer: { state: "idle", duration: 5 * 60_000, endsAt: 0, remaining: 5 * 60_000, tuneId: DEFAULT_TUNE_ID },
  stopwatch: { running: false, startedAt: 0, elapsed: 0, laps: [] },
  ringing: null,
};

// ─── Store ───────────────────────────────────────────────────────────────────
const STORAGE_KEY = "macos-portfolio:clock";
const listeners = new Set<() => void>();
let current: ClockState = DEFAULT_STATE;
let loaded = false;

function read(): ClockState {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) current = { ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<ClockState>), ringing: null };
    } catch {
      current = DEFAULT_STATE;
    }
  }
  return current;
}

export function updateClock(change: Partial<ClockState> | ((state: ClockState) => Partial<ClockState>)) {
  const state = read();
  current = { ...state, ...(typeof change === "function" ? change(state) : change) };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ringing: null }));
  } catch {
    // Storage blocked: keep the change for this visit.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const useClockState = (): ClockState => useSyncExternalStore(subscribe, read, () => DEFAULT_STATE);
export const getClockState = read;

// ─── Alarms ──────────────────────────────────────────────────────────────────
export const newAlarm = (): Alarm => {
  const now = new Date();
  return { id: `alarm-${now.getTime().toString(36)}`, hour: now.getHours(), minute: now.getMinutes(), label: "Alarm", enabled: true, days: [], tuneId: DEFAULT_TUNE_ID, snooze: true };
};

export const saveAlarm = (alarm: Alarm) =>
  updateClock(({ alarms }) => ({
    alarms: (alarms.some((item) => item.id === alarm.id) ? alarms.map((item) => (item.id === alarm.id ? alarm : item)) : [...alarms, alarm])
      .sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute)),
  }));

export const deleteAlarm = (id: string) => updateClock(({ alarms }) => ({ alarms: alarms.filter((item) => item.id !== id) }));

export const toggleAlarm = (id: string, enabled: boolean) =>
  updateClock(({ alarms }) => ({ alarms: alarms.map((item) => (item.id === id ? { ...item, enabled, snoozeUntil: undefined } : item)) }));

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Every day", "Weekdays", "Weekends", "Mon, Wed" or "" for a one-off alarm. */
export function repeatSummary(days: number[]) {
  const set = [...new Set(days)].sort();
  if (set.length === 7) return "Every day";
  if (set.join() === "1,2,3,4,5") return "Weekdays";
  if (set.join() === "0,6") return "Weekends";
  if (set.length === 1) return `Every ${DAY_NAMES[set[0]]}`;
  return set.map((day) => DAY_NAMES[day].slice(0, 3)).join(", ");
}

// ─── Timer ───────────────────────────────────────────────────────────────────
export const timerLeft = (timer: Timer, now: number) =>
  timer.state === "running" ? Math.max(0, timer.endsAt - now) : timer.state === "paused" ? timer.remaining : timer.duration;

export const startTimer = (duration: number) =>
  updateClock(({ timer }) => ({ timer: { ...timer, state: "running", duration, endsAt: Date.now() + duration, remaining: duration } }));
export const pauseTimer = () =>
  updateClock(({ timer }) => ({ timer: { ...timer, state: "paused", remaining: Math.max(0, timer.endsAt - Date.now()) } }));
export const resumeTimer = () =>
  updateClock(({ timer }) => ({ timer: { ...timer, state: "running", endsAt: Date.now() + timer.remaining } }));
export const cancelTimer = () => updateClock(({ timer }) => ({ timer: { ...timer, state: "idle", remaining: timer.duration } }));

/** 299_000 ms → "4:59", 3_725_000 → "1:02:05": how a timer or the stopwatch reads in the Dynamic Island, on the Lock
 *  Screen and in the menu bar. */
export function clockLabel(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60) % 60;
  const seconds = String(total % 60).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** What a timer has left, rounded up to the second, so it reads 5:00 as it starts and 0:00 as it ends. */
export const timerLabel = (timer: Timer, now: number) => clockLabel(Math.ceil(Math.min(timer.duration, timerLeft(timer, now)) / 1000) * 1000);

// ─── Stopwatch ───────────────────────────────────────────────────────────────
export const stopwatchElapsed = (watch: Stopwatch, now: number) => watch.elapsed + (watch.running ? now - watch.startedAt : 0);

export const startStopwatch = () => updateClock(({ stopwatch }) => ({ stopwatch: { ...stopwatch, running: true, startedAt: Date.now() } }));
export const stopStopwatch = () =>
  updateClock(({ stopwatch }) => ({ stopwatch: { ...stopwatch, running: false, elapsed: stopwatchElapsed(stopwatch, Date.now()) } }));
export const lapStopwatch = () =>
  updateClock(({ stopwatch }) => ({ stopwatch: { ...stopwatch, laps: [...stopwatch.laps, stopwatchElapsed(stopwatch, Date.now())] } }));
export const resetStopwatch = () => updateClock({ stopwatch: { running: false, startedAt: 0, elapsed: 0, laps: [] } });

// ─── Ringing ─────────────────────────────────────────────────────────────────
const minuteKey = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()} ${date.getHours()}:${date.getMinutes()}`;

export const formatClockTime = (hour: number, minute: number) =>
  new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** Called every second by the clock service: starts ringing when an alarm or the timer is due. */
export function checkDue(now = new Date()): Ringing | null {
  const state = read();
  if (state.ringing) return null;
  const key = minuteKey(now);
  const time = now.getTime();

  if (state.timer.state === "running" && time >= state.timer.endsAt) {
    const ringing: Ringing = { kind: "timer", id: "timer", title: "Timer", subtitle: "Time's up", tuneId: state.timer.tuneId, canSnooze: false };
    updateClock(({ timer }) => ({ timer: { ...timer, state: "idle", remaining: timer.duration }, ringing }));
    return ringing;
  }

  for (const alarm of state.alarms) {
    if (!alarm.enabled) continue;
    const snoozeDue = alarm.snoozeUntil !== undefined && time >= alarm.snoozeUntil;
    const timeDue = alarm.hour === now.getHours() && alarm.minute === now.getMinutes() && alarm.lastRang !== key
      && (alarm.days.length === 0 || alarm.days.includes(now.getDay()));
    if (!snoozeDue && !timeDue) continue;

    const ringing: Ringing = { kind: "alarm", id: alarm.id, title: alarm.label || "Alarm", subtitle: formatClockTime(alarm.hour, alarm.minute), tuneId: alarm.tuneId, canSnooze: alarm.snooze };
    updateClock(({ alarms }) => ({
      ringing,
      alarms: alarms.map((item) => item.id !== alarm.id ? item : {
        ...item,
        lastRang: timeDue ? key : item.lastRang,
        snoozeUntil: undefined,
        // A one-off alarm turns off once it has rung (a snooze still brings it back).
        enabled: item.days.length > 0,
      }),
    }));
    return ringing;
  }
  return null;
}

export function stopRinging() {
  updateClock({ ringing: null });
}

export function snoozeRinging() {
  const { ringing } = read();
  if (!ringing || ringing.kind !== "alarm") return stopRinging();
  const until = Date.now() + SNOOZE_MINUTES * 60_000;
  updateClock(({ alarms }) => ({
    ringing: null,
    alarms: alarms.map((item) => (item.id === ringing.id ? { ...item, enabled: true, snoozeUntil: until } : item)),
  }));
}
