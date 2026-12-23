"use client";

// The Music app's player, kept apart from its window so a song plays on with Music closed. The Music window, the
// Dynamic Island, the phone's Lock Screen and Control Center, and the Mac's menu bar and Control Center all show and
// control this one player. So do the keyboard's media keys and the visitor's own lock screen (Media Session).

import { TRACKS, type Track } from "@/constants/music";
import { announcePlayback, onOthersPlaying } from "@/lib/player";
import { getSettings, onSettingsChange } from "@/lib/settings";
import { createStore, useStore } from "@/lib/store";

export type RepeatMode = "off" | "all" | "one";

export type MusicState = {
  track: Track | null;
  playing: boolean;
  /** Seconds into the song. */
  position: number;
  /** The song's length in seconds, or 0 until the file has said. */
  duration: number;
  /** Music's own volume, 0–1. The system volume scales it. */
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  /** Counts up each time playing starts or picks up again, so a song put away comes back when it's played again. */
  run: number;
  /** Paused a good while: the system puts the song away, as iOS and macOS do. Music itself still has it. */
  resting: boolean;
};

const REST_AFTER = 2 * 60_000;

const store = createStore<MusicState>({
  track: null, playing: false, position: 0, duration: 0, volume: 0.8, shuffle: false, repeat: "off", run: 0, resting: false,
});

/** Everything about the player. Changes several times a second while a song plays. */
export const useMusic = (): MusicState => useStore(store, (state) => state);
export const getMusic = store.get;

/** Just the song and whether it's playing, for things that needn't redraw as it moves along. `track` is null once the
 *  system has put the song away. */
export function useNowPlaying(): { track: Track | null; playing: boolean; run: number } {
  const track = useStore(store, (state) => (state.resting ? null : state.track));
  const playing = useStore(store, (state) => state.playing);
  const run = useStore(store, (state) => state.run);
  return { track, playing, run };
}

// ─── The audio itself ────────────────────────────────────────────────────────
let audio: HTMLAudioElement | null = null;
let restTimer = 0;

const failed = () => store.set({ playing: false });

/** Music's volume under the system's, from Control Center and System Settings. */
function applyVolume() {
  if (audio) audio.volume = Math.min(1, Math.max(0, store.get().volume * (getSettings().volume / 100)));
}

/** The one audio element, made the first time something plays. */
function player(): HTMLAudioElement {
  if (audio) return audio;
  const element = new Audio();
  audio = element;
  element.preload = "auto";

  applyVolume();
  onSettingsChange(applyVolume);

  element.addEventListener("play", () => {
    window.clearTimeout(restTimer);
    store.set(({ run }) => ({ playing: true, resting: false, run: run + 1 }));
    announcePlayback("music");
    tellSystem();
  });
  element.addEventListener("pause", () => {
    store.set({ playing: false });
    tellSystem();
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(() => store.set({ resting: true }), REST_AFTER);
  });
  element.addEventListener("timeupdate", () => store.set({ position: element.currentTime }));
  element.addEventListener("durationchange", () => {
    store.set({ duration: Number.isFinite(element.duration) ? element.duration : 0 });
    tellSystem();
  });
  element.addEventListener("ended", onEnded);
  element.addEventListener("error", failed);

  // A video starting in the Player pauses the song, as the Now Playing control on a Mac would.
  onOthersPlaying("music", pauseMusic);

  const session = navigator.mediaSession;
  if (session) {
    session.setActionHandler("play", resumeMusic);
    session.setActionHandler("pause", pauseMusic);
    session.setActionHandler("previoustrack", () => stepTrack(-1));
    session.setActionHandler("nexttrack", () => stepTrack(1));
    session.setActionHandler("seekto", ({ seekTime }) => { if (seekTime !== undefined) seekMusic(seekTime); });
  }
  return element;
}

/** Tells the visitor's own device what's playing, for its lock screen and media keys. */
function tellSystem() {
  const session = navigator.mediaSession;
  if (!session || !audio) return;
  const { track, playing, duration } = store.get();
  if (!track) { session.metadata = null; session.playbackState = "none"; return; }
  if (session.metadata?.title !== track.title) {
    session.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: track.album, artwork: [{ src: new URL(track.cover, window.location.href).href }] });
  }
  session.playbackState = playing ? "playing" : "paused";
  if (duration > 0) session.setPositionState?.({ duration, position: Math.min(duration, audio.currentTime), playbackRate: 1 });
}

function onEnded() {
  const { track, repeat, shuffle } = store.get();
  const last = TRACKS.findIndex((item) => item.id === track?.id) === TRACKS.length - 1;
  if (repeat === "one") { seekMusic(0); resumeMusic(); }
  else if (repeat === "all" || !last || (shuffle && TRACKS.length > 1)) stepTrack(1);
}

// ─── Controls ────────────────────────────────────────────────────────────────
/** Plays a song from the start, or picks it up again if it's the one already loaded. */
export function playTrack(track: Track) {
  const element = player();
  if (store.get().track?.id !== track.id) {
    element.src = track.src;
    store.set({ track, position: 0, duration: 0 });
  }
  void element.play().catch(failed);
}

export function resumeMusic() {
  const track = store.get().track ?? TRACKS[0];
  if (track) playTrack(track);
}

export function pauseMusic() {
  audio?.pause();
}

export function toggleMusic() {
  if (store.get().playing) pauseMusic();
  else resumeMusic();
}

/** The next song (1) or the one before (-1). */
export function stepTrack(direction: 1 | -1) {
  if (!TRACKS.length) return;
  const element = player();
  const { track, shuffle } = store.get();
  // Like macOS: "back" restarts the song unless it has only just started.
  if (direction === -1 && element.currentTime > 3) { seekMusic(0); return; }
  const others = TRACKS.filter((item) => item.id !== track?.id);
  const index = TRACKS.findIndex((item) => item.id === track?.id);
  const next = shuffle && others.length
    ? others[Math.floor(Math.random() * others.length)]
    : TRACKS[(index + direction + TRACKS.length) % TRACKS.length];
  // With only one song, the next one is the same one over again.
  if (next.id === track?.id) seekMusic(0);
  playTrack(next);
}

export function seekMusic(seconds: number) {
  if (!audio) return;
  audio.currentTime = seconds;
  store.set({ position: seconds });
  tellSystem();
}

/** Quits the player: shutting down, or Quit in the Dock. */
export function stopMusic() {
  if (!audio || !store.get().track) return;
  audio.pause();
  window.clearTimeout(restTimer);
  audio.removeAttribute("src");
  audio.load();
  store.set({ track: null, playing: false, position: 0, duration: 0, resting: false });
  tellSystem();
}

export function setMusicVolume(volume: number) {
  store.set({ volume });
  applyVolume();
}

export const toggleShuffle = () => store.set(({ shuffle }) => ({ shuffle: !shuffle }));
export const cycleRepeat = () => store.set(({ repeat }) => ({ repeat: repeat === "off" ? "all" : repeat === "all" ? "one" : "off" }));

/** 83.4 → "1:23" */
export function songTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "–:––";
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
