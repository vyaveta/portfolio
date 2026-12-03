// Sounds for alarms and timers.
//  • Built-in tones are generated in the browser with the Web Audio API: free, nothing to download.
//  • Audio files in public/tunes/ are listed by /api/tunes, so new files appear on their own.
//  • Songs from the Music app (constants/music.ts) can be used too.

import { useSyncExternalStore } from "react";
import { TRACKS } from "@/constants/music";
import { getSettings } from "@/lib/settings";

export type TuneGroup = "Built-in" | "Your Tunes" | "Songs";
export type Tune = { id: string; name: string; group: TuneGroup; src?: string };

/** One note: start (s into the pattern), frequency (Hz), length (s). */
type Note = [start: number, frequency: number, length: number];
type Synth = { name: string; wave: OscillatorType; /** Pattern length in seconds; it repeats while ringing. */ cycle: number; notes: Note[] };

const SYNTHS: Record<string, Synth> = {
  beacon: { name: "Beacon", wave: "sine", cycle: 1.6, notes: [[0, 880, 0.18], [0.24, 1175, 0.18], [0.48, 880, 0.18], [0.72, 1175, 0.18]] },
  chimes: { name: "Chimes", wave: "sine", cycle: 2.4, notes: [[0, 1047, 0.9], [0.22, 1319, 0.9], [0.44, 1568, 0.9], [0.66, 2093, 1.2]] },
  pulse: { name: "Pulse", wave: "square", cycle: 1.2, notes: [[0, 988, 0.09], [0.14, 988, 0.09], [0.28, 988, 0.09]] },
  sunrise: { name: "Sunrise", wave: "triangle", cycle: 3.2, notes: [[0, 523, 0.5], [0.4, 659, 0.5], [0.8, 784, 0.5], [1.2, 1047, 1.2]] },
  bell: { name: "Bell", wave: "sine", cycle: 2, notes: [[0, 1318, 1.6], [0.02, 2637, 0.8]] },
};

export const DEFAULT_TUNE_ID = "synth:beacon";

const BUILT_IN: Tune[] = Object.entries(SYNTHS).map(([key, synth]) => ({ id: `synth:${key}`, name: synth.name, group: "Built-in" }));
const SONGS: Tune[] = TRACKS.map((track) => ({ id: `song:${track.id}`, name: `${track.title} – ${track.artist}`, group: "Songs", src: track.src }));

// ─── The list, with files fetched once from /api/tunes ──────────────────────
let tunes: Tune[] = [...BUILT_IN, ...SONGS];
let requested = false;
const listeners = new Set<() => void>();

function load() {
  if (requested) return;
  requested = true;
  fetch("/api/tunes")
    .then((response) => (response.ok ? response.json() : { tunes: [] }))
    .then((data: { tunes: { id: string; name: string; src: string }[] }) => {
      const files: Tune[] = data.tunes.map((tune) => ({ ...tune, group: "Your Tunes" }));
      tunes = [...BUILT_IN, ...files, ...SONGS];
      listeners.forEach((listener) => listener());
    })
    .catch(() => { requested = false; });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  load();
  return () => { listeners.delete(listener); };
};

export function useTunes(): Tune[] {
  return useSyncExternalStore(subscribe, () => tunes, () => tunes);
}

export const tuneName = (id: string) => tunes.find((tune) => tune.id === id)?.name ?? SYNTHS.beacon.name;

// ─── Playback ────────────────────────────────────────────────────────────────
const volume = () => getSettings().volume / 100;

function playSynth(synth: Synth, loop: boolean): () => void {
  const AudioContextClass = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const context = new AudioContextClass();
  const output = context.createGain();
  output.gain.value = 0.35 * volume();
  output.connect(context.destination);

  const schedule = (at: number) => {
    for (const [start, frequency, length] of synth.notes) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = synth.wave;
      oscillator.frequency.value = frequency;
      const t = at + start;
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(1, t + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.001, t + length);
      oscillator.connect(envelope).connect(output);
      oscillator.start(t);
      oscillator.stop(t + length + 0.05);
    }
  };

  void context.resume();
  schedule(context.currentTime + 0.05);
  const timer = loop ? window.setInterval(() => schedule(context.currentTime + 0.05), synth.cycle * 1000) : 0;
  const closeLater = loop ? 0 : window.setTimeout(() => void context.close(), synth.cycle * 1000 + 300);
  return () => {
    window.clearInterval(timer);
    window.clearTimeout(closeLater);
    if (context.state !== "closed") void context.close();
  };
}

/**
 * Plays a sound and returns a function that stops it. `loop` keeps it ringing (alarms, timers);
 * without it, a short preview plays (tones once, files for a few seconds).
 */
export function playTune(id: string, { loop = false } = {}): () => void {
  const synthKey = id.startsWith("synth:") ? id.slice(6) : null;
  const tune = tunes.find((item) => item.id === id);
  if (synthKey || !tune?.src) return playSynth(SYNTHS[synthKey ?? ""] ?? SYNTHS.beacon, loop);

  const audio = new Audio(tune.src);
  audio.loop = loop;
  audio.volume = Math.min(1, volume());
  let stopFallback: (() => void) | null = null;
  // A file that's missing or won't play still has to wake someone up.
  const fallback = () => { if (!stopFallback) stopFallback = playSynth(SYNTHS.beacon, loop); };
  audio.addEventListener("error", fallback, { once: true });
  audio.play().catch(fallback);
  const previewEnd = loop ? 0 : window.setTimeout(() => audio.pause(), 6000);
  return () => {
    window.clearTimeout(previewEnd);
    audio.pause();
    audio.removeEventListener("error", fallback);
    stopFallback?.();
  };
}
