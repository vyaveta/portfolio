"use client";

// The menu under a window's green button: halves of the screen, all of it, or this window arranged with the ones behind it.

import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover } from "@/components/menus/base";
import { useWindowManager } from "@/components/window-manager/store";
import { TILE_NAMES, type Tile } from "@/lib/tiling";

/** Which parts of the little screen each picture fills in, as [x, y, width, height] in quarters. */
const PICTURES: Record<Tile | "two" | "four", [number, number, number, number][]> = {
  fill: [[0, 0, 4, 4]],
  left: [[0, 0, 2, 4]],
  right: [[2, 0, 2, 4]],
  top: [[0, 0, 4, 2]],
  bottom: [[0, 2, 4, 2]],
  "top-left": [[0, 0, 2, 2]],
  "top-right": [[2, 0, 2, 2]],
  "bottom-left": [[0, 2, 2, 2]],
  "bottom-right": [[2, 2, 2, 2]],
  two: [[0, 0, 2, 4], [2, 0, 2, 4]],
  four: [[0, 0, 2, 2], [2, 0, 2, 2], [0, 2, 2, 2], [2, 2, 2, 2]],
};

export function TileGlyph({ tile }: { tile: keyof typeof PICTURES }) {
  return (
    <svg width="25" height="18" viewBox="0 0 25 18" aria-hidden="true">
      <rect x="0.6" y="0.6" width="23.8" height="16.8" rx="3.6" fill="none" stroke="currentColor" strokeWidth="1.2" />
      {PICTURES[tile].map(([x, y, width, height]) => (
        <rect key={`${x}-${y}`} x={2.7 + x * 5} y={2.7 + y * 3.25} width={width * 5 - (width < 4 ? 0.7 : 0.4)} height={height * 3.25 - (height < 4 ? 0.7 : 0.4)} rx="1.5" fill="currentColor" />
      ))}
    </svg>
  );
}

const MOVES: Tile[] = ["left", "right", "top", "bottom"];
const QUARTERS: Tile[] = ["top-left", "top-right", "bottom-left", "bottom-right"];

export default function TileMenu({ id, anchor, onStay, onLeave, onDone }: {
  id: string;
  /** The green button. */
  anchor: DOMRect;
  /** The pointer is over the menu, or has left it. */
  onStay: () => void;
  onLeave: () => void;
  onDone: () => void;
}) {
  const wm = useWindowManager();
  const win = wm.windows.find((item) => item.id === id);
  if (!win) return null;
  // This window and those behind it on this desktop, the front one first.
  const others = wm.windows.filter((item) => item.desktop === wm.desktop && !item.minimized && item.id !== id).reverse();
  const run = (action: () => void) => { onDone(); action(); };
  const arrange = (tiles: Tile[]) => run(() => {
    [win, ...others].slice(0, tiles.length).forEach((item, index) => wm.tileWindow(item.id, tiles[index]));
  });
  const fullScreen = () => run(() => {
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    if (!win.maximized) wm.toggleMaximize(id);
    void document.documentElement.requestFullscreen?.();
  });

  return (
    <div className="tile-menu-place" style={{ left: Math.max(6, Math.min(anchor.left - 14, window.innerWidth - 226)), top: anchor.bottom + 7 }} data-no-drag onPointerEnter={onStay} onPointerLeave={onLeave}>
      <MenuPopover className="tile-menu">
        <p className="mac-menu-heading">Move &amp; Resize</p>
        <div className="tile-row">
          {MOVES.map((tile) => <button key={tile} type="button" onClick={() => run(() => wm.tileWindow(id, tile))} aria-label={TILE_NAMES[tile]} title={TILE_NAMES[tile]}><TileGlyph tile={tile} /></button>)}
        </div>
        <p className="mac-menu-heading">Fill &amp; Arrange</p>
        <div className="tile-row">
          <button type="button" onClick={() => run(() => { if (!win.maximized) wm.toggleMaximize(id); })} aria-label="Fill" title="Fill"><TileGlyph tile="fill" /></button>
          <button type="button" disabled={others.length < 1} onClick={() => arrange(["left", "right"])} aria-label="Left and right" title="Left & Right"><TileGlyph tile="two" /></button>
          <button type="button" disabled={others.length < 2} onClick={() => arrange(QUARTERS)} aria-label="Quarters" title="Quarters"><TileGlyph tile="four" /></button>
        </div>
        <MenuDivider />
        <MenuItemGroup>
          <MenuItem onClick={fullScreen}>{document.fullscreenElement ? "Exit Full Screen" : "Full Screen"}</MenuItem>
          {win.before && <MenuItem onClick={() => run(() => wm.untileWindow(id))}>Return to Previous Size</MenuItem>}
        </MenuItemGroup>
      </MenuPopover>
    </div>
  );
}
