"use client";

// An app's icon on the phone, wherever it's shown: a rounded tile the artwork fills, as on iOS, and the button it makes
// on the Home Screen, in the Dock and in search.

import { useRef, type CSSProperties } from "react";
import { growFrom } from "@/lib/phone-apps";
import type { AppDefinition, AppId } from "@/constants/apps";

/** Names that are different on an iPhone. */
const PHONE_LABELS: Partial<Record<AppId, string>> = { "system-settings": "Settings" };

export const labelFor = (app: AppDefinition) => PHONE_LABELS[app.id] ?? app.desktopLabel ?? app.name;

type Tile = { background?: string; scale?: number; glyph?: string; /** The shape the glyph is cut from, when the app's own icon (laptop) is in full colour. */ mask?: string };

/** iOS icons fill their rounded square. The macOS artwork here sits in the middle 80% of its image, so
 *  the tile zooms it to fill (CSS default); a few logos and glyphs sit on a tile of their own instead. */
const TILES: Partial<Record<AppId, Tile>> = {
  contact: { background: "#a27c4b", scale: 1.2 },
  spotify: { background: "#000", scale: 0.72 },
  resume: { background: "#fff", glyph: "#e5322d", mask: "/img/icons/sf-icons/pdf.svg" },
};

export function AppIcon({ app }: { app: AppDefinition }) {
  const tile = TILES[app.id] ?? {};
  const style = { background: tile.background, "--icon-scale": tile.scale } as CSSProperties;
  if (tile.glyph) {
    const mask = `url("${tile.mask ?? app.icon}")`;
    return (
      <span className="phone-icon-tile" style={style}>
        <span className="phone-icon-glyph" style={{ background: tile.glyph, maskImage: mask, WebkitMaskImage: mask }} />
      </span>
    );
  }
  return (
    <span className="phone-icon-tile" style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={app.icon} alt="" draggable={false} />
    </span>
  );
}

/** How long to press an icon for its shortcuts, and how far the finger may wander meanwhile. */
const HOLD_ICON_MS = 420;
const WANDER = 10;

/** An app on the Home Screen, in the Dock or in search: tap to open it, press and hold (or right-click) for `onHold`. */
export function AppButton({ app, onOpen, onHold, showLabel = true }: {
  app: AppDefinition; onOpen: (id: AppId) => void; onHold?: (app: AppDefinition, tile: HTMLElement) => void; showLabel?: boolean;
}) {
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  /** The press turned into a hold, so letting go isn't a tap. */
  const held = useRef(false);
  const tileIn = (button: HTMLElement) => button.querySelector<HTMLElement>(".phone-icon-tile");
  const letGo = () => { window.clearTimeout(press.current?.timer); press.current = null; };
  const hold = (button: HTMLElement) => {
    letGo();
    const tile = tileIn(button);
    if (tile) onHold?.(app, tile);
  };

  return (
    <button
      type="button"
      className="phone-app"
      data-phone-app={app.id}
      aria-label={showLabel ? undefined : labelFor(app)}
      aria-haspopup={onHold ? "menu" : undefined}
      onClick={(event) => {
        if (held.current) { held.current = false; return; }
        // From search, an app grows out of its icon there rather than the one on the Home Screen.
        if (!event.currentTarget.closest(".phone-home")) growFrom(app.id, tileIn(event.currentTarget));
        onOpen(app.id);
      }}
      onPointerDown={(event) => {
        held.current = false;
        if (!onHold || event.button !== 0) return;
        const button = event.currentTarget;
        const timer = window.setTimeout(() => { held.current = true; navigator.vibrate?.(10); hold(button); }, HOLD_ICON_MS);
        press.current = { x: event.clientX, y: event.clientY, timer };
      }}
      onPointerMove={(event) => {
        const from = press.current;
        if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > WANDER) letGo();
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onContextMenu={(event) => {
        if (!onHold) return;
        event.preventDefault();
        // Android sends this for a long press too, after ours.
        if (!held.current) hold(event.currentTarget);
      }}
    >
      <AppIcon app={app} />
      {showLabel && <span className="phone-app-label">{labelFor(app)}</span>}
    </button>
  );
}
