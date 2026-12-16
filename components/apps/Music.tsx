"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import {
  AudioLines,
  Clock,
  Disc3,
  ListMusic,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  type LucideProps,
} from "lucide-react";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";
import { TRACKS, type Track } from "@/constants/music";
import { announcePlayback, usePauseWhenOthersPlay } from "@/lib/player";
import { useSettings } from "@/lib/settings";

type View = "recent" | "songs" | "albums";
type RepeatMode = "off" | "all" | "one";

const VIEWS: { id: View; label: string; icon: ComponentType<LucideProps> }[] = [
  { id: "recent", label: "Recently Added", icon: Clock },
  { id: "songs", label: "Songs", icon: Music2 },
  { id: "albums", label: "Albums", icon: Disc3 },
];

const time = (seconds: number) => {
  if (!Number.isFinite(seconds)) return "–:––";
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** Reads each file's length once, so the song list can show durations before anything plays. */
function useDurations(tracks: Track[]) {
  const [durations, setDurations] = useState<Record<string, number>>({});
  useEffect(() => {
    const probes = tracks.map((track) => {
      const audio = new Audio();
      audio.preload = "metadata";
      audio.onloadedmetadata = () => setDurations((current) => ({ ...current, [track.id]: audio.duration }));
      audio.src = track.src;
      return audio;
    });
    return () => probes.forEach((audio) => { audio.onloadedmetadata = null; audio.src = ""; });
  }, [tracks]);
  return durations;
}

export default function Music() {
  const { mobile } = useWindow();
  const { volume: systemVolume } = useSettings();
  const audioRef = useRef<HTMLAudioElement>(null);

  const [view, setView] = useState<View>("recent");
  const [query, setQuery] = useState("");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const durations = useDurations(TRACKS);

  const current = TRACKS.find((track) => track.id === currentId) ?? null;
  const duration = current ? durations[current.id] ?? NaN : NaN;

  const visibleTracks = useMemo(() => {
    const text = query.trim().toLowerCase();
    return text ? TRACKS.filter((track) => `${track.title} ${track.artist} ${track.album}`.toLowerCase().includes(text)) : TRACKS;
  }, [query]);

  const albums = useMemo(() => {
    const byAlbum = new Map<string, Track>();
    for (const track of visibleTracks) if (!byAlbum.has(track.album)) byAlbum.set(track.album, track);
    return [...byAlbum.values()];
  }, [visibleTracks]);

  // The app's own volume, scaled by the system volume from Control Center / System Settings.
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume * (systemVolume / 100);
  }, [volume, systemVolume]);

  // A video starting in the Player pauses the song, as the Now Playing control on a Mac would.
  const pauseForOthers = useCallback(() => audioRef.current?.pause(), []);
  usePauseWhenOthersPlay("music", pauseForOthers);

  const play = (track: Track) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (track.id !== currentId) {
      audio.src = track.src;
      setCurrentId(track.id);
      setPosition(0);
    }
    void audio.play().catch(() => setPlaying(false));
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!current) { if (TRACKS[0]) play(TRACKS[0]); return; }
    if (audio.paused) void audio.play().catch(() => setPlaying(false));
    else audio.pause();
  };

  const step = (direction: 1 | -1) => {
    const audio = audioRef.current;
    if (!audio || TRACKS.length === 0) return;
    // Like macOS: "back" restarts the song unless it has only just started.
    if (direction === -1 && audio.currentTime > 3) { audio.currentTime = 0; return; }
    const index = TRACKS.findIndex((track) => track.id === currentId);
    const next = shuffle && TRACKS.length > 1
      ? TRACKS.filter((track) => track.id !== currentId)[Math.floor(Math.random() * (TRACKS.length - 1))]
      : TRACKS[(index + direction + TRACKS.length) % TRACKS.length];
    play(next);
  };

  const onEnded = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const last = TRACKS.findIndex((track) => track.id === currentId) === TRACKS.length - 1;
    if (repeat === "one" || (repeat === "all" && TRACKS.length === 1)) { audio.currentTime = 0; void audio.play(); }
    else if (repeat === "all" || shuffle || !last) step(1);
  };

  const seek = (value: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(duration)) return;
    audio.currentTime = value;
    setPosition(value);
  };

  const cycleRepeat = () => setRepeat((mode) => (mode === "off" ? "all" : mode === "all" ? "one" : "off"));
  const progress = Number.isFinite(duration) && duration > 0 ? (position / duration) * 100 : 0;
  const title = query ? "Search Results" : VIEWS.find((item) => item.id === view)?.label;

  return (
    <>
      <audio
        ref={audioRef}
        preload="none"
        onPlay={() => { setPlaying(true); announcePlayback("music"); }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onEnded={onEnded}
      />

      <WindowTitlebar className="music-titlebar">
        <div className="music-toolbar">
          <div className="music-transport">
            <button type="button" className={`music-tool${shuffle ? " is-on" : ""}`} onClick={() => setShuffle((value) => !value)} aria-label="Shuffle" aria-pressed={shuffle}><Shuffle size={15} /></button>
            <button type="button" className="music-tool" onClick={() => step(-1)} aria-label="Previous"><SkipBack size={18} fill="currentColor" /></button>
            <button type="button" className="music-tool is-play" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Play size={22} fill="currentColor" strokeWidth={0} />}
            </button>
            <button type="button" className="music-tool" onClick={() => step(1)} aria-label="Next"><SkipForward size={18} fill="currentColor" /></button>
            <button type="button" className={`music-tool${repeat !== "off" ? " is-on" : ""}`} onClick={cycleRepeat} aria-label={`Repeat: ${repeat}`}>
              {repeat === "one" ? <Repeat1 size={15} /> : <Repeat size={15} />}
            </button>
          </div>

          {/* The "LCD" in the middle of the toolbar. */}
          <div className="music-lcd">
            {current ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={current.cover} alt="" />
                <div className="music-lcd-text">
                  <strong>{current.title}</strong>
                  <span>{current.artist} — {current.album}</span>
                </div>
                <div className="music-lcd-progress">
                  <span>{time(position)}</span>
                  <input type="range" min={0} max={Number.isFinite(duration) ? duration : 0} step={0.1} value={position} onChange={(event) => seek(Number(event.target.value))} aria-label="Playback position" style={{ "--fill": `${progress}%` } as React.CSSProperties} />
                  <span>-{time((Number.isFinite(duration) ? duration : 0) - position)}</span>
                </div>
              </>
            ) : (
              <div className="music-lcd-empty"><AudioLines size={22} /></div>
            )}
          </div>

          {!mobile && (
            <div className="music-volume">
              <Volume1 size={14} />
              <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(event) => setVolume(Number(event.target.value))} aria-label="Volume" style={{ "--fill": `${volume * 100}%` } as React.CSSProperties} />
              <Volume2 size={14} />
            </div>
          )}
        </div>
      </WindowTitlebar>

      <div className="music-layout">
        {!mobile && (
          <aside className="music-sidebar">
            <label className="music-search">
              <Search size={13} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search your library" />
            </label>
            <h4>Library</h4>
            {VIEWS.map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.id} type="button" className={`music-nav${view === item.id && !query ? " is-selected" : ""}`} onClick={() => { setView(item.id); setQuery(""); }}>
                  <Icon size={15} />{item.label}
                </button>
              );
            })}
            <h4>Playlists</h4>
            <button type="button" className="music-nav" onClick={() => { setView("songs"); setQuery(""); }}>
              <ListMusic size={15} />Adwaith&apos;s Mix
            </button>
          </aside>
        )}

        <main className="music-content">
          <h1>{title}</h1>

          {visibleTracks.length === 0 && <p className="music-empty">No results for “{query}”.</p>}

          {!query && view !== "songs" && visibleTracks.length > 0 && (
            <div className="music-grid">
              {(view === "albums" ? albums : visibleTracks).map((track) => (
                <button key={track.id} type="button" className="music-card" onClick={() => play(track)}>
                  <span className="music-card-art">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={track.cover} alt="" />
                    <span className="music-card-play">{current?.id === track.id && playing ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} />}</span>
                  </span>
                  <strong>{view === "albums" ? track.album : track.title}</strong>
                  <small>{track.artist}</small>
                </button>
              ))}
            </div>
          )}

          {(query || view === "songs") && visibleTracks.length > 0 && (
            <table className="music-table">
              <thead>
                <tr><th>Title</th><th>Artist</th>{!mobile && <th>Album</th>}<th className="is-time"><Clock size={12} /></th></tr>
              </thead>
              <tbody>
                {visibleTracks.map((track) => {
                  const isCurrent = current?.id === track.id;
                  return (
                    <tr
                      key={track.id}
                      className={`${selectedId === track.id ? "is-selected" : ""}${isCurrent ? " is-current" : ""}`}
                      onClick={() => { setSelectedId(track.id); if (mobile) play(track); }}
                      onDoubleClick={() => play(track)}
                    >
                      <td>
                        <span className="music-song">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={track.cover} alt="" />
                          {isCurrent && playing ? <AudioLines size={14} className="music-playing-icon" /> : null}
                          {track.title}
                        </span>
                      </td>
                      <td>{track.artist}</td>
                      {!mobile && <td>{track.album}</td>}
                      <td className="is-time">{time(durations[track.id] ?? NaN)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </main>
      </div>
    </>
  );
}
