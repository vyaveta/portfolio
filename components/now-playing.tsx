"use client";

// The pieces of a Now Playing control: the moving bars, the scrubber and the transport buttons. The Dynamic Island, the
// phone's Lock Screen and Control Center, and the Mac's menu bar and Control Center are all built from these, and all
// drive the one player in lib/music.ts.

import type { CSSProperties } from "react";
import { FastForward, Pause, Play, Rewind } from "lucide-react";
import { seekMusic, songTime, stepTrack, toggleMusic, useMusic, useNowPlaying } from "@/lib/music";

/** The bars that dance while a song plays, and lie flat when it's paused. */
export function Waveform({ playing }: { playing: boolean }) {
  return (
    <span className={`np-wave${playing ? " is-playing" : ""}`} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((index) => <i key={index} style={{ "--i": index } as CSSProperties} />)}
    </span>
  );
}

/** How far into the song it is, with the time gone and the time left. Drag it to move. */
export function Scrubber() {
  const { position, duration } = useMusic();
  const fill = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  return (
    <div className="np-scrubber">
      <time>{songTime(position)}</time>
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.1}
        value={Math.min(position, duration || 1)}
        disabled={!duration}
        onChange={(event) => seekMusic(Number(event.target.value))}
        aria-label="Playback position"
        aria-valuetext={`${songTime(position)} of ${songTime(duration)}`}
        style={{ "--fill": `${fill}%` } as CSSProperties}
      />
      <time>-{songTime(Math.max(0, duration - position))}</time>
    </div>
  );
}

/** The song that's playing, with its artwork. Tapping it opens Music. */
export function SongButton({ onOpen, wave = true }: { onOpen: () => void; wave?: boolean }) {
  const { track, playing } = useNowPlaying();
  if (!track) return null;
  return (
    <button type="button" className="np-song" onClick={onOpen} aria-label={`${track.title}, ${track.artist}. Open Music`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={track.cover} alt="" draggable={false} />
      <span><strong>{track.title}</strong><small>{track.artist}</small></span>
      {wave && <Waveform playing={playing} />}
    </button>
  );
}

/** Everything about the song playing: what it is, how far in, and the controls. */
export function NowPlayingPanel({ onOpen }: { onOpen: () => void }) {
  const { track } = useNowPlaying();
  if (!track) return null;
  return (
    <div className="np-panel">
      <SongButton onOpen={onOpen} />
      <Scrubber />
      <Transport />
    </div>
  );
}

/** Back, play or pause, and forward. */
export function Transport({ size = 26 }: { size?: number }) {
  const { playing } = useNowPlaying();
  return (
    <div className="np-transport" role="group" aria-label="Playback">
      <button type="button" onClick={() => stepTrack(-1)} aria-label="Previous"><Rewind size={size} fill="currentColor" strokeWidth={0} /></button>
      <button type="button" className="is-main" onClick={toggleMusic} aria-label={playing ? "Pause" : "Play"}>
        {playing ? <Pause size={size * 1.25} fill="currentColor" strokeWidth={0} /> : <Play size={size * 1.25} fill="currentColor" strokeWidth={0} />}
      </button>
      <button type="button" onClick={() => stepTrack(1)} aria-label="Next"><FastForward size={size} fill="currentColor" strokeWidth={0} /></button>
    </div>
  );
}
