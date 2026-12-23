"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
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
import { cycleRepeat, pauseMusic, playTrack, seekMusic, setMusicVolume, songTime, stepTrack, toggleMusic, toggleShuffle, useMusic } from "@/lib/music";

type View = "recent" | "songs" | "albums";

const VIEWS: { id: View; label: string; icon: ComponentType<LucideProps> }[] = [
  { id: "recent", label: "Recently Added", icon: Clock },
  { id: "songs", label: "Songs", icon: Music2 },
  { id: "albums", label: "Albums", icon: Disc3 },
];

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

/** The player itself lives in lib/music.ts: closing this window doesn't stop the song. */
export default function Music() {
  const { mobile } = useWindow();
  const { track: current, playing, position, duration: loaded, volume, shuffle, repeat } = useMusic();

  const [view, setView] = useState<View>("recent");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const durations = useDurations(TRACKS);

  const duration = current ? loaded || (durations[current.id] ?? NaN) : NaN;

  const visibleTracks = useMemo(() => {
    const text = query.trim().toLowerCase();
    return text ? TRACKS.filter((track) => `${track.title} ${track.artist} ${track.album}`.toLowerCase().includes(text)) : TRACKS;
  }, [query]);

  const albums = useMemo(() => {
    const byAlbum = new Map<string, Track>();
    for (const track of visibleTracks) if (!byAlbum.has(track.album)) byAlbum.set(track.album, track);
    return [...byAlbum.values()];
  }, [visibleTracks]);

  const toggleTrack = (track: Track) => (current?.id === track.id && playing ? pauseMusic() : playTrack(track));
  const progress = Number.isFinite(duration) && duration > 0 ? (position / duration) * 100 : 0;
  const title = query ? "Search Results" : VIEWS.find((item) => item.id === view)?.label;

  return (
    <>
      <WindowTitlebar className="music-titlebar">
        <div className="music-toolbar">
          <div className="music-transport">
            <button type="button" className={`music-tool${shuffle ? " is-on" : ""}`} onClick={toggleShuffle} aria-label="Shuffle" aria-pressed={shuffle}><Shuffle size={15} /></button>
            <button type="button" className="music-tool" onClick={() => stepTrack(-1)} aria-label="Previous"><SkipBack size={18} fill="currentColor" /></button>
            <button type="button" className="music-tool is-play" onClick={toggleMusic} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Play size={22} fill="currentColor" strokeWidth={0} />}
            </button>
            <button type="button" className="music-tool" onClick={() => stepTrack(1)} aria-label="Next"><SkipForward size={18} fill="currentColor" /></button>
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
                  <span>{songTime(position)}</span>
                  <input type="range" min={0} max={Number.isFinite(duration) ? duration : 0} step={0.1} value={position} onChange={(event) => seekMusic(Number(event.target.value))} aria-label="Playback position" style={{ "--fill": `${progress}%` } as React.CSSProperties} />
                  <span>-{songTime((Number.isFinite(duration) ? duration : 0) - position)}</span>
                </div>
              </>
            ) : (
              <div className="music-lcd-empty"><AudioLines size={22} /></div>
            )}
          </div>

          {!mobile && (
            <div className="music-volume">
              <Volume1 size={14} />
              <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(event) => setMusicVolume(Number(event.target.value))} aria-label="Volume" style={{ "--fill": `${volume * 100}%` } as React.CSSProperties} />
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
                <button key={track.id} type="button" className="music-card" onClick={() => toggleTrack(track)}>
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
                      onClick={() => { setSelectedId(track.id); if (mobile) toggleTrack(track); }}
                      onDoubleClick={() => playTrack(track)}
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
                      <td className="is-time">{songTime(durations[track.id] ?? NaN)}</td>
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
