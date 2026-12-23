"use client";

import { useEffect, useRef, useState } from "react";
import { AlarmClock, Globe, Hourglass, Pause, Play, Plus, Square, Timer as TimerIcon, X } from "lucide-react";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";
import { useClock } from "@/components/widgets/use-clock";
import {
  CITIES, cancelTimer, cityName, deleteAlarm, formatClockTime, lapStopwatch, newAlarm, pauseTimer, repeatSummary, resetStopwatch,
  resumeTimer, saveAlarm, startStopwatch, startTimer, stopStopwatch, stopwatchElapsed, timerLeft, toggleAlarm, updateClock, useClockState,
  type Alarm,
} from "@/lib/clock";
import { usePlaceRequest } from "@/lib/places";
import { playTune, useTunes } from "@/lib/tunes";
import PopUpButton from "@/components/popup-button";

type Tab = "world" | "alarms" | "stopwatch" | "timers";

const TABS: { id: Tab; label: string; icon: typeof Globe }[] = [
  { id: "world", label: "World Clock", icon: Globe },
  { id: "alarms", label: "Alarms", icon: AlarmClock },
  { id: "stopwatch", label: "Stopwatch", icon: TimerIcon },
  { id: "timers", label: "Timers", icon: Hourglass },
];

// ─── Shared bits ─────────────────────────────────────────────────────────────
/** Re-renders every animation frame while `active`: the stopwatch's hundredths. */
function useFrame(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    let frame = requestAnimationFrame(function loop() {
      setNow(Date.now());
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return now;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** 83_456 ms → "01:23.45" (stopwatch) */
function formatStopwatch(ms: number) {
  const hundredths = Math.floor(ms / 10) % 100;
  const seconds = Math.floor(ms / 1000) % 60;
  const minutes = Math.floor(ms / 60_000);
  return `${pad(minutes)}:${pad(seconds)}.${pad(hundredths)}`;
}

/** 3_725_000 ms → "1:02:05"; under an hour → "02:05" (timer) */
function formatCountdown(ms: number) {
  const total = Math.ceil(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = total % 60;
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`clock-toggle${checked ? " is-on" : ""}`}
      onClick={(event) => { event.stopPropagation(); onChange(!checked); }} />
  );
}

/** Sound picker with a preview button. Tunes added to public/tunes/ show up here by themselves. */
function TunePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const tunes = useTunes();
  const [previewing, setPreviewing] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const stop = () => { stopRef.current?.(); stopRef.current = null; setPreviewing(false); };
  useEffect(() => () => stopRef.current?.(), []);

  const toggle = () => {
    if (previewing) return stop();
    stopRef.current = playTune(value);
    setPreviewing(true);
    window.setTimeout(() => setPreviewing(false), 6000);
  };

  return (
    <div className="clock-tune">
      <PopUpButton value={value} ariaLabel="Sound" onChange={(id) => { stop(); onChange(id); }}
        items={tunes.map((tune) => ({ value: tune.id, label: tune.name, group: tune.group }))} />
      <button type="button" className="clock-icon-button" onClick={toggle} aria-label={previewing ? "Stop preview" : "Preview sound"} title={previewing ? "Stop" : "Preview"}>
        {previewing ? <Square size={11} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
      </button>
    </div>
  );
}

// ─── World Clock ─────────────────────────────────────────────────────────────
/** The time in a zone, as a local Date with the same wall-clock reading. */
const inZone = (now: Date, zone: string) => new Date(now.toLocaleString("en-US", { timeZone: zone }));

function AnalogFace({ date, size = 120 }: { date: Date; size?: number }) {
  const hours = date.getHours();
  const night = hours < 6 || hours >= 18;
  const minute = date.getMinutes() + date.getSeconds() / 60;
  const hourAngle = ((hours % 12) + minute / 60) * 30;
  const minuteAngle = minute * 6;
  const secondAngle = date.getSeconds() * 6;
  return (
    <svg className={`clock-face${night ? " is-night" : ""}`} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <circle cx="50" cy="50" r="48" className="clock-face-dial" />
      {Array.from({ length: 12 }, (_, index) => (
        <text key={index} x={50 + 37 * Math.sin((index + 1) * Math.PI / 6)} y={50 - 37 * Math.cos((index + 1) * Math.PI / 6)} className="clock-face-number">
          {index + 1}
        </text>
      ))}
      <line x1="50" y1="50" x2="50" y2="27" className="clock-face-hour" transform={`rotate(${hourAngle} 50 50)`} />
      <line x1="50" y1="50" x2="50" y2="15" className="clock-face-minute" transform={`rotate(${minuteAngle} 50 50)`} />
      <line x1="50" y1="58" x2="50" y2="12" className="clock-face-second" transform={`rotate(${secondAngle} 50 50)`} />
      <circle cx="50" cy="50" r="2.4" className="clock-face-pin" />
    </svg>
  );
}

function WorldClock({ adding, onDoneAdding }: { adding: boolean; onDoneAdding: () => void }) {
  const now = useClock();
  const { cities } = useClockState();
  const available = CITIES.filter((city) => !cities.includes(city.zone));

  return (
    <div className="clock-world">
      {adding && (
        <div className="clock-sheet-backdrop" onClick={onDoneAdding}>
          <div className="clock-sheet clock-city-picker" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Add a city">
            <h3>Choose a City</h3>
            <ul>
              {available.map((city) => (
                <li key={city.zone}>
                  <button type="button" onClick={() => { updateClock(({ cities: list }) => ({ cities: [...list, city.zone] })); onDoneAdding(); }}>
                    <span>{city.name}</span>
                    <small>{inZone(now, city.zone).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small>
                  </button>
                </li>
              ))}
              {available.length === 0 && <li className="clock-empty">Every city is already added.</li>}
            </ul>
            <div className="clock-sheet-buttons"><button type="button" className="clock-button" onClick={onDoneAdding}>Cancel</button></div>
          </div>
        </div>
      )}
      <div className="clock-world-grid">
        {cities.map((zone) => {
          const date = inZone(now, zone);
          const local = inZone(now, Intl.DateTimeFormat().resolvedOptions().timeZone);
          const diffMinutes = Math.round((date.getTime() - local.getTime()) / 60_000);
          const dayDiff = Math.round((new Date(date).setHours(0, 0, 0, 0) - new Date(local).setHours(0, 0, 0, 0)) / 86_400_000);
          const day = dayDiff === 0 ? "Today" : dayDiff > 0 ? "Tomorrow" : "Yesterday";
          const offset = diffMinutes === 0 ? "" : `, ${diffMinutes > 0 ? "+" : "−"}${Math.floor(Math.abs(diffMinutes) / 60)}${Math.abs(diffMinutes) % 60 ? `:${pad(Math.abs(diffMinutes) % 60)}` : ""} HRS`;
          return (
            <article key={zone} className="clock-city">
              <button type="button" className="clock-city-remove" aria-label={`Remove ${cityName(zone)}`}
                onClick={() => updateClock(({ cities: list }) => ({ cities: list.filter((item) => item !== zone) }))}>
                <X size={11} />
              </button>
              <AnalogFace date={date} />
              <strong>{cityName(zone)}</strong>
              <span>{day}{offset}</span>
              <time>{date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
            </article>
          );
        })}
      </div>
      {cities.length === 0 && <p className="clock-empty">No World Clocks. Click + to add a city.</p>}
    </div>
  );
}

// ─── Alarms ──────────────────────────────────────────────────────────────────
const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function AlarmEditor({ alarm, isNew, onClose }: { alarm: Alarm; isNew: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(alarm);
  const set = (patch: Partial<Alarm>) => setDraft((current) => ({ ...current, ...patch }));
  const time = `${pad(draft.hour)}:${pad(draft.minute)}`;

  return (
    <div className="clock-sheet-backdrop" onClick={onClose}>
      <form className="clock-sheet clock-alarm-editor" role="dialog" aria-label={isNew ? "Add Alarm" : "Edit Alarm"}
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => { event.preventDefault(); saveAlarm({ ...draft, enabled: true, snoozeUntil: undefined, lastRang: undefined }); onClose(); }}>
        <h3>{isNew ? "Add Alarm" : "Edit Alarm"}</h3>
        <input className="clock-time-input" type="time" value={time} required aria-label="Alarm time"
          onChange={(event) => { const [hour, minute] = event.target.value.split(":").map(Number); if (!Number.isNaN(hour)) set({ hour, minute }); }} />
        <div className="clock-form-rows">
          <div className="clock-form-row">
            <span>Repeat</span>
            <div className="clock-days" role="group" aria-label="Repeat on">
              {DAY_LETTERS.map((letter, day) => {
                const on = draft.days.includes(day);
                return (
                  <button key={day} type="button" className={on ? "is-on" : ""} aria-pressed={on} aria-label={DAY_LABELS[day]} title={DAY_LABELS[day]}
                    onClick={() => set({ days: on ? draft.days.filter((item) => item !== day) : [...draft.days, day] })}>
                    {letter}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="clock-form-row">
            <span>Label</span>
            <input value={draft.label} onChange={(event) => set({ label: event.target.value })} placeholder="Alarm" maxLength={40} />
          </label>
          <div className="clock-form-row">
            <span>Sound</span>
            <TunePicker value={draft.tuneId} onChange={(tuneId) => set({ tuneId })} />
          </div>
          <div className="clock-form-row">
            <span>Snooze</span>
            <Toggle checked={draft.snooze} onChange={(snooze) => set({ snooze })} label="Snooze" />
          </div>
        </div>
        <div className="clock-sheet-buttons">
          {!isNew && <button type="button" className="clock-button is-danger" onClick={() => { deleteAlarm(alarm.id); onClose(); }}>Delete</button>}
          <span className="clock-spacer" />
          <button type="button" className="clock-button" onClick={onClose}>Cancel</button>
          <button type="submit" className="clock-button is-primary">Save</button>
        </div>
      </form>
    </div>
  );
}

function Alarms({ editing, setEditing }: { editing: { alarm: Alarm; isNew: boolean } | null; setEditing: (value: { alarm: Alarm; isNew: boolean } | null) => void }) {
  const { alarms } = useClockState();
  return (
    <div className="clock-alarms">
      {alarms.length === 0 && <p className="clock-empty">No Alarms. Click + to add one.</p>}
      <ul className="clock-alarm-list">
        {alarms.map((alarm) => {
          const [time, period] = formatClockTime(alarm.hour, alarm.minute).split(/\s(?=[AP]M$)/i);
          const repeat = repeatSummary(alarm.days);
          return (
            <li key={alarm.id} className={alarm.enabled ? "" : "is-off"}>
              <button type="button" className="clock-alarm" onClick={() => setEditing({ alarm, isNew: false })} aria-label={`Edit alarm ${formatClockTime(alarm.hour, alarm.minute)}`}>
                <span className="clock-alarm-time">{time}{period && <small>{period}</small>}</span>
                <span className="clock-alarm-label">
                  {alarm.label || "Alarm"}{repeat ? `, ${repeat}` : ""}
                  {alarm.snoozeUntil && <em> · Snoozed until {new Date(alarm.snoozeUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</em>}
                </span>
              </button>
              <Toggle checked={alarm.enabled} onChange={(enabled) => toggleAlarm(alarm.id, enabled)} label={`Alarm ${formatClockTime(alarm.hour, alarm.minute)}`} />
            </li>
          );
        })}
      </ul>
      {editing && <AlarmEditor key={editing.alarm.id} alarm={editing.alarm} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </div>
  );
}

// ─── Stopwatch ───────────────────────────────────────────────────────────────
function Stopwatch() {
  const { stopwatch } = useClockState();
  const now = useFrame(stopwatch.running);
  const elapsed = stopwatchElapsed(stopwatch, stopwatch.running ? now : 0);
  // Lap times (not totals), newest first; the lap in progress is shown on top.
  const splits = stopwatch.laps.map((total, index) => total - (stopwatch.laps[index - 1] ?? 0));
  const fastest = splits.length > 1 ? Math.min(...splits) : -1;
  const slowest = splits.length > 1 ? Math.max(...splits) : -1;
  const started = elapsed > 0 || stopwatch.running;

  return (
    <div className="clock-stopwatch">
      <div className="clock-stopwatch-display">{formatStopwatch(elapsed)}</div>
      <div className="clock-round-buttons">
        <button type="button" className="clock-round" disabled={!started}
          onClick={stopwatch.running ? lapStopwatch : resetStopwatch}>
          {stopwatch.running || !started ? "Lap" : "Reset"}
        </button>
        <button type="button" className={`clock-round ${stopwatch.running ? "is-stop" : "is-start"}`}
          onClick={stopwatch.running ? stopStopwatch : startStopwatch}>
          {stopwatch.running ? "Stop" : "Start"}
        </button>
      </div>
      <ol className="clock-laps">
        {started && <li><span>Lap {splits.length + 1}</span><span>{formatStopwatch(elapsed - (stopwatch.laps.at(-1) ?? 0))}</span></li>}
        {splits.map((split, index) => ({ split, index })).reverse().map(({ split, index }) => (
          <li key={index} className={split === fastest ? "is-fastest" : split === slowest ? "is-slowest" : ""}>
            <span>Lap {index + 1}</span><span>{formatStopwatch(split)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ─── Timers ──────────────────────────────────────────────────────────────────
const PRESETS = [1, 3, 5, 10, 15, 30];

/**
 * One column of the macOS/iOS timer wheel: numbers scroll and snap into the centre band.
 * Scroll (wheel, trackpad or touch), click a number, or use the arrow keys.
 */
function WheelColumn({ value, max, label, onChange }: { value: number; max: number; label: string; onChange: (value: number) => void }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const settleRef = useRef(0);
  const firstRef = useRef(true);
  const clamp = (index: number) => Math.min(max, Math.max(0, index));
  /** Row height comes from the CSS (`--wheel-row`), which is taller on phones. */
  const rowHeight = () => scrollRef.current?.querySelector("button")?.offsetHeight || 36;

  // Follow the value when it changes from outside (a preset, the arrow keys): jump on first show, glide after.
  useEffect(() => {
    // Next frame, so the wheel has its styles and size before it scrolls.
    const frame = requestAnimationFrame(() => {
      const element = scrollRef.current;
      if (!element) return;
      const row = element.querySelector("button")?.offsetHeight || 36;
      if (Math.round(element.scrollTop / row) !== value) element.scrollTo({ top: value * row, behavior: firstRef.current ? "instant" : "smooth" });
      firstRef.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);

  useEffect(() => () => window.clearTimeout(settleRef.current), []);

  // Once scrolling stops, the number in the band becomes the value.
  const onScroll = () => {
    window.clearTimeout(settleRef.current);
    settleRef.current = window.setTimeout(() => {
      const element = scrollRef.current;
      if (!element) return;
      const index = clamp(Math.round(element.scrollTop / rowHeight()));
      if (index !== value) onChange(index);
    }, 120);
  };

  const step = (delta: number) => onChange(clamp(value + delta));

  return (
    <div className="clock-wheel-column">
      <div
        ref={scrollRef}
        className="clock-wheel-scroll"
        onScroll={onScroll}
        tabIndex={0}
        role="spinbutton"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp") { event.preventDefault(); step(-1); }
          if (event.key === "ArrowDown") { event.preventDefault(); step(1); }
        }}
      >
        {Array.from({ length: max + 1 }, (_, index) => (
          <button key={index} type="button" tabIndex={-1} className={`clock-wheel-item${index === value ? " is-selected" : ""}`} onClick={() => onChange(index)}>
            {index}
          </button>
        ))}
      </div>
      <span className="clock-wheel-label" aria-hidden="true">{label}</span>
    </div>
  );
}

function Timers() {
  const { timer } = useClockState();
  const now = useClock().getTime();
  const [parts, setParts] = useState(() => ({
    hours: Math.floor(timer.duration / 3_600_000),
    minutes: Math.floor(timer.duration / 60_000) % 60,
    seconds: Math.floor(timer.duration / 1000) % 60,
  }));
  const duration = (parts.hours * 3600 + parts.minutes * 60 + parts.seconds) * 1000;
  const setTune = (tuneId: string) => updateClock(({ timer: current }) => ({ timer: { ...current, tuneId } }));

  if (timer.state === "idle") {
    return (
      <div className="clock-timer">
        <div className="clock-timer-picker">
          <span className="clock-wheel-band" aria-hidden="true" />
          <WheelColumn value={parts.hours} max={23} label="hours" onChange={(hours) => setParts((current) => ({ ...current, hours }))} />
          <WheelColumn value={parts.minutes} max={59} label="min" onChange={(minutes) => setParts((current) => ({ ...current, minutes }))} />
          <WheelColumn value={parts.seconds} max={59} label="sec" onChange={(seconds) => setParts((current) => ({ ...current, seconds }))} />
        </div>
        <div className="clock-presets">
          {PRESETS.map((minutes) => (
            <button key={minutes} type="button" onClick={() => setParts({ hours: 0, minutes, seconds: 0 })}
              className={duration === minutes * 60_000 ? "is-on" : ""}>{minutes} min</button>
          ))}
        </div>
        <div className="clock-form-rows clock-timer-sound">
          <div className="clock-form-row"><span>When Timer Ends</span><TunePicker value={timer.tuneId} onChange={setTune} /></div>
        </div>
        <div className="clock-round-buttons">
          <button type="button" className="clock-round" disabled>Cancel</button>
          <button type="button" className="clock-round is-start" disabled={duration === 0} onClick={() => startTimer(duration)}>Start</button>
        </div>
      </div>
    );
  }

  // `now` ticks once a second, so cap at the time left when the timer was started or paused.
  const left = Math.min(timerLeft(timer, now), timer.remaining);
  const progress = timer.duration ? left / timer.duration : 0;
  const circumference = 2 * Math.PI * 46;
  const endsAt = new Date(now + left).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <div className="clock-timer">
      <div className="clock-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" className="clock-ring-track" />
          <circle cx="50" cy="50" r="46" className="clock-ring-progress" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - progress)} />
        </svg>
        <div className="clock-ring-text">
          <span className="clock-ring-time">{formatCountdown(left)}</span>
          <span className={`clock-ring-end${timer.state === "paused" ? " is-paused" : ""}`}><AlarmClock size={12} />{endsAt}</span>
        </div>
      </div>
      <div className="clock-round-buttons">
        <button type="button" className="clock-round" onClick={cancelTimer}>Cancel</button>
        {timer.state === "running"
          ? <button type="button" className="clock-round is-pause" onClick={pauseTimer}><Pause size={14} fill="currentColor" />Pause</button>
          : <button type="button" className="clock-round is-start" onClick={resumeTimer}><Play size={14} fill="currentColor" />Resume</button>}
      </div>
    </div>
  );
}

// ─── App ─────────────────────────────────────────────────────────────────────
export default function Clock() {
  const { mobile } = useWindow();
  const [tab, setTab] = useState<Tab>("world");
  // The Dynamic Island and the shortcuts on Clock's icon open it at a tab.
  usePlaceRequest("clock", (place) => { if (TABS.some((item) => item.id === place)) setTab(place as Tab); });
  const [addingCity, setAddingCity] = useState(false);
  const [editing, setEditing] = useState<{ alarm: Alarm; isNew: boolean } | null>(null);
  const canAdd = tab === "world" || tab === "alarms";
  const add = () => (tab === "world" ? setAddingCity(true) : setEditing({ alarm: newAlarm(), isNew: true }));

  const tabs = (
    <div className={mobile ? "clock-tabbar" : "clock-segmented"} role="tablist" aria-label="Clock views">
      {TABS.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-selected" : ""} onClick={() => setTab(id)}>
          {mobile && <Icon size={20} />}<span>{label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      <WindowTitlebar className="clock-titlebar">
        <div className="clock-toolbar">
          {!mobile && tabs}
          {mobile && <strong>{TABS.find((item) => item.id === tab)?.label}</strong>}
          <button type="button" className="clock-icon-button clock-add" onClick={add} disabled={!canAdd} aria-label={tab === "world" ? "Add city" : "Add alarm"} title={tab === "world" ? "Add City" : "Add Alarm"}>
            <Plus size={16} />
          </button>
        </div>
      </WindowTitlebar>
      <div className="clock-content" role="tabpanel">
        {tab === "world" && <WorldClock adding={addingCity} onDoneAdding={() => setAddingCity(false)} />}
        {tab === "alarms" && <Alarms editing={editing} setEditing={setEditing} />}
        {tab === "stopwatch" && <Stopwatch />}
        {tab === "timers" && <Timers />}
      </div>
      {mobile && tabs}
    </>
  );
}
