"use client";

// Control Center, laid out like macOS Tahoe: glass modules on a four-column grid. Connectivity on the
// left, Focus / Dark Mode / Night Shift on the right, then Display and Sound sliders. It reads and
// writes the settings store directly, so the menu bar and the phone sheet show the same state.

import type { CSSProperties, ReactNode } from "react";
import { Bluetooth, Contrast, Moon, Music, Play, Sun, SunMoon, Volume, Volume1, Volume2, VolumeX, Wifi } from "lucide-react";
import { SongButton, Transport } from "@/components/now-playing";
import type { AppId } from "@/constants/apps";
import { toggleMusic, useNowPlaying } from "@/lib/music";
import { updateSettings, useIsDark, useSettings } from "@/lib/settings";

/** Concentric rings, open at the bottom: the AirDrop glyph. */
function AirDropIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M5.64 17.36A9 9 0 1 1 18.36 17.36" />
      <path d="M8.11 14.89A5.5 5.5 0 1 1 15.89 14.89" />
      <circle cx="12" cy="11" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Two switches, one above the other: the Control Center glyph in the menu bar. */
export function ControlCenterGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
      <rect x="1.6" y="2.4" width="12.8" height="4.8" rx="2.4" />
      <circle cx="4.4" cy="4.8" r="1.55" fill="currentColor" stroke="none" />
      <rect x="1.6" y="8.8" width="12.8" height="4.8" rx="2.4" />
      <circle cx="11.6" cy="11.2" r="1.55" fill="currentColor" stroke="none" />
    </svg>
  );
}

type ToggleProps = { icon: ReactNode; label: string; detail?: string; on: boolean; onClick: () => void; tone?: "accent" | "focus" | "warm" };

/** A row in the connectivity module: a round glass toggle with a label beside it. */
function ConnectivityRow({ icon, label, detail, on, onClick }: ToggleProps) {
  return (
    <button type="button" className="cc-row" onClick={onClick} aria-pressed={on}>
      <span className={`cc-icon${on ? " is-on" : ""}`}>{icon}</span>
      <span className="cc-label"><strong>{label}</strong>{detail && <small>{detail}</small>}</span>
    </button>
  );
}

/** A two-column module with one toggle: Focus, Dark Mode, Night Shift. */
function TogglePill({ icon, label, detail, on, onClick, tone = "accent" }: ToggleProps) {
  return (
    <button type="button" className={`cc-module cc-pill tone-${tone}`} onClick={onClick} aria-pressed={on}>
      <span className={`cc-icon${on ? " is-on" : ""}`}>{icon}</span>
      <span className="cc-label"><strong>{label}</strong>{detail && <small>{detail}</small>}</span>
    </button>
  );
}

type SliderProps = { label: string; icon: ReactNode; value: number; min: number; max: number; onChange: (value: number) => void };

/** A full-width module with a thick capsule slider, the glyph drawn inside the track. */
function SliderModule({ label, icon, value, min, max, onChange }: SliderProps) {
  const fill = (value - min) / (max - min);
  return (
    <div className="cc-module cc-slider-module">
      <span className="cc-module-title">{label}</span>
      <div className="cc-slider" style={{ "--fill": fill } as CSSProperties}>
        <input type="range" min={min} max={max} value={value} aria-label={label} onChange={(event) => onChange(Number(event.target.value))} />
        <span className="cc-slider-icon" aria-hidden="true">{icon}</span>
      </div>
    </div>
  );
}

function volumeIcon(volume: number) {
  if (volume === 0) return <VolumeX size={14} strokeWidth={2.4} />;
  if (volume < 34) return <Volume size={14} strokeWidth={2.4} />;
  if (volume < 67) return <Volume1 size={14} strokeWidth={2.4} />;
  return <Volume2 size={14} strokeWidth={2.4} />;
}

/** The song playing, with its controls; or, with nothing on, a button to start one. */
function MediaModule({ onOpen }: { onOpen: () => void }) {
  const { track } = useNowPlaying();
  return (
    <div className="cc-module cc-media">
      {track ? <><SongButton onOpen={onOpen} wave={false} /><Transport size={17} /></> : (
        <>
          <button type="button" className="np-song" onClick={onOpen} aria-label="Music, not playing. Open Music">
            <span className="cc-media-cover" aria-hidden="true"><Music size={18} strokeWidth={2.2} /></span>
            <span><strong>Music</strong><small>Not Playing</small></span>
          </button>
          <div className="np-transport"><button type="button" onClick={toggleMusic} aria-label="Play"><Play size={21} fill="currentColor" strokeWidth={0} /></button></div>
        </>
      )}
    </div>
  );
}

export default function ControlCenterMenu({ className = "", onOpenApp }: { className?: string; onOpenApp: (id: AppId) => void }) {
  const settings = useSettings();
  const dark = useIsDark();
  return (
    <div className={`control-center ${className}`} role="dialog" aria-label="Control Center">
      <div className="cc-module cc-connectivity">
        <ConnectivityRow icon={<Wifi size={16} strokeWidth={2.4} />} label="Wi-Fi" detail={settings.wifi ? "Connected" : "Off"} on={settings.wifi} onClick={() => updateSettings({ wifi: !settings.wifi })} />
        <ConnectivityRow icon={<Bluetooth size={16} strokeWidth={2.4} />} label="Bluetooth" detail={settings.bluetooth ? "On" : "Off"} on={settings.bluetooth} onClick={() => updateSettings({ bluetooth: !settings.bluetooth })} />
        <ConnectivityRow icon={<AirDropIcon />} label="AirDrop" detail={settings.airdrop ? "Contacts Only" : "Off"} on={settings.airdrop} onClick={() => updateSettings({ airdrop: !settings.airdrop })} />
      </div>
      <TogglePill tone="focus" icon={<Moon size={15} strokeWidth={2.4} fill={settings.focusMode ? "currentColor" : "none"} />} label="Focus" detail={settings.focusMode ? "Do Not Disturb" : undefined} on={settings.focusMode} onClick={() => updateSettings({ focusMode: !settings.focusMode })} />
      <TogglePill icon={<Contrast size={15} strokeWidth={2.4} />} label="Dark Mode" on={dark} onClick={() => updateSettings({ appearance: dark ? "light" : "dark" })} />
      <TogglePill tone="warm" icon={<SunMoon size={15} strokeWidth={2.4} />} label="Night Shift" on={settings.nightShift} onClick={() => updateSettings({ nightShift: !settings.nightShift })} />
      <MediaModule onOpen={() => onOpenApp("music")} />
      <SliderModule label="Display" icon={<Sun size={14} strokeWidth={2.4} />} min={20} max={100} value={settings.brightness} onChange={(brightness) => updateSettings({ brightness })} />
      <SliderModule label="Sound" icon={volumeIcon(settings.volume)} min={0} max={100} value={settings.volume} onChange={(volume) => updateSettings({ volume })} />
    </div>
  );
}
