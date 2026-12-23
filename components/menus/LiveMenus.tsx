"use client";

// What's going on, at the right of the Mac's menu bar: the song playing, and the timer and stopwatch while they run.
// Each is a button there and a small menu under it.

import { Timer as TimerIcon } from "lucide-react";
import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover } from "@/components/menus/base";
import { NowPlayingPanel, Waveform } from "@/components/now-playing";
import { useNow } from "@/components/widgets/use-clock";
import {
  cancelTimer, clockLabel, lapStopwatch, pauseTimer, resetStopwatch, resumeTimer, startStopwatch, stopStopwatch, stopwatchElapsed, timerLabel, useClockState,
} from "@/lib/clock";
import type { AppId } from "@/constants/apps";
import { useNowPlaying } from "@/lib/music";
import { requestPlace } from "@/lib/places";

export type LiveMenuName = "music" | "timer" | "stopwatch";

/** A button in the bar: TopBar opens its menu, and gives it these. */
type BarButton = (name: LiveMenuName) => { className: string; "aria-expanded": boolean; onClick: (event: React.MouseEvent<HTMLButtonElement>) => void; onPointerEnter: (event: React.PointerEvent<HTMLButtonElement>) => void };

export function LiveItems({ button }: { button: BarButton }) {
  const { track, playing } = useNowPlaying();
  const { timer, stopwatch } = useClockState();
  const timing = timer.state !== "idle";
  const now = useNow(timer.state === "running" || stopwatch.running);
  return (
    <>
      {timing && (
        <button type="button" {...button("timer")} aria-label={`Timer, ${timerLabel(timer, now)} left`}>
          <TimerIcon size={14} strokeWidth={2.2} /><span className={`bar-time${timer.state === "paused" ? " is-paused" : ""}`}>{timerLabel(timer, now)}</span>
        </button>
      )}
      {stopwatch.running && (
        <button type="button" {...button("stopwatch")} aria-label={`Stopwatch, ${clockLabel(stopwatchElapsed(stopwatch, now))}`}>
          <span className="bar-time">{clockLabel(stopwatchElapsed(stopwatch, now))}</span>
        </button>
      )}
      {track && <button type="button" {...button("music")} aria-label={`Now Playing: ${track.title}`}><Waveform playing={playing} /></button>}
    </>
  );
}

export function LiveMenu({ name, left, onClose, onOpenApp }: { name: LiveMenuName; left: number; onClose: () => void; onOpenApp: (id: AppId) => void }) {
  const { track } = useNowPlaying();
  const { timer, stopwatch } = useClockState();
  const now = useNow(timer.state === "running" || stopwatch.running);
  const run = (action: () => void) => () => { onClose(); action(); };

  if (name === "music") {
    if (!track) return null;
    return <div className="mac-menu-popover bar-music" style={{ left }} role="dialog" aria-label="Now Playing"><NowPlayingPanel onOpen={run(() => onOpenApp("music"))} /></div>;
  }
  const isTimer = name === "timer";
  if (isTimer ? timer.state === "idle" : !stopwatch.running && !stopwatch.elapsed) return null;
  const openClock = () => { requestPlace("clock", isTimer ? "timers" : "stopwatch"); onOpenApp("clock"); };
  return (
    <MenuPopover className="bar-live" style={{ left }}>
      <p className="bar-live-time"><span>{isTimer ? "Timer" : "Stopwatch"}</span>{isTimer ? timerLabel(timer, now) : clockLabel(stopwatchElapsed(stopwatch, now))}</p>
      <MenuDivider />
      <MenuItemGroup>
        {isTimer ? (
          <>
            {timer.state === "running" ? <MenuItem onClick={pauseTimer}>Pause</MenuItem> : <MenuItem onClick={resumeTimer}>Resume</MenuItem>}
            <MenuItem onClick={run(cancelTimer)}>Cancel Timer</MenuItem>
          </>
        ) : (
          <>
            {stopwatch.running ? <MenuItem onClick={stopStopwatch}>Stop</MenuItem> : <MenuItem onClick={startStopwatch}>Start</MenuItem>}
            {stopwatch.running ? <MenuItem onClick={lapStopwatch}>Lap</MenuItem> : <MenuItem onClick={run(resetStopwatch)}>Reset</MenuItem>}
          </>
        )}
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup><MenuItem onClick={run(openClock)}>Open Clock</MenuItem></MenuItemGroup>
    </MenuPopover>
  );
}
