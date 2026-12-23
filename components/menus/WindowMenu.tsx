"use client";

import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover, SubMenu } from "@/components/menus/base";
import { useWindowManager } from "@/components/window-manager/store";
import { getApp } from "@/constants/apps";
import { MAX_DESKTOPS } from "@/lib/desktops";
import { TILE_NAMES, type Tile } from "@/lib/tiling";

/** The tiles in Move & Resize, with the shortcuts os-experience gives them. */
const HALVES: [Tile, string][] = [["left", "⌃⌥←"], ["right", "⌃⌥→"], ["top", "⌃⌥↑"], ["bottom", "⌃⌥↓"]];
const QUARTERS: Tile[] = ["top-left", "top-right", "bottom-left", "bottom-right"];

type WindowMenuProps = { left: number; onClose: () => void };

/** The menu bar's Window menu: acts on the focused window, goes between desktops, and lists every open window. */
export default function WindowMenu({ left, onClose }: WindowMenuProps) {
  const wm = useWindowManager();
  const focused = wm.focusedWindow;
  const here = wm.desktop;
  const run = (action: () => void) => { onClose(); action(); };
  const byOpening = [...wm.windows].sort((a, b) => a.openedAt - b.openedAt);
  // Cycling stays on this desktop: the others' windows are out of sight.
  const cyclable = wm.windows.filter((item) => item.desktop === here && !item.minimized);
  const canAddDesktop = wm.desktops < MAX_DESKTOPS;
  const otherDesktops = Array.from({ length: wm.desktops }, (_, index) => index).filter((index) => index !== focused?.desktop);

  return (
    <MenuPopover className="window-menu" style={{ left }}>
      <MenuItemGroup>
        <MenuItem disabled={!focused} shortcut="⌥M" onClick={() => focused && run(() => wm.minimizeWindow(focused.id))}>Minimize</MenuItem>
        <MenuItem disabled={!focused} onClick={() => focused && run(() => wm.toggleMaximize(focused.id))}>{focused?.maximized ? "Restore" : "Zoom"}</MenuItem>
        <MenuItem disabled={!focused} shortcut="⌥W" onClick={() => focused && run(() => wm.closeWindow(focused.id))}>Close Window</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem disabled={!focused || focused.maximized} shortcut="⌃⌥F" onClick={() => focused && run(() => wm.toggleMaximize(focused.id))}>Fill</MenuItem>
        <MenuItem disabled={!focused} shortcut="⌃⌥C" onClick={() => focused && run(() => wm.centerWindow(focused.id))}>Center</MenuItem>
        <SubMenu label="Move & Resize" disabled={!focused}>
          <MenuItemGroup>{HALVES.map(([tile, shortcut]) => <MenuItem key={tile} shortcut={shortcut} onClick={() => focused && run(() => wm.tileWindow(focused.id, tile))}>{TILE_NAMES[tile]}</MenuItem>)}</MenuItemGroup>
          <MenuDivider />
          <MenuItemGroup>{QUARTERS.map((tile) => <MenuItem key={tile} onClick={() => focused && run(() => wm.tileWindow(focused.id, tile))}>{TILE_NAMES[tile]}</MenuItem>)}</MenuItemGroup>
          <MenuDivider />
          <MenuItemGroup><MenuItem disabled={!focused?.before} onClick={() => focused && run(() => wm.untileWindow(focused.id))}>Return to Previous Size</MenuItem></MenuItemGroup>
        </SubMenu>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem disabled={cyclable.length < 2} shortcut="⌥`" onClick={() => run(() => {
          const next = cyclable.find((item) => item.id !== focused?.id);
          if (next) wm.focusWindow(next.id);
        })}>Cycle Through Windows</MenuItem>
        <MenuItem shortcut="F3" onClick={() => run(() => wm.setMissionControl(true))}>Mission Control</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem disabled={here === 0} shortcut="⌃←" onClick={() => run(() => wm.switchDesktop(here - 1))}>Previous Desktop</MenuItem>
        <MenuItem disabled={here >= wm.desktops - 1} shortcut="⌃→" onClick={() => run(() => wm.switchDesktop(here + 1))}>Next Desktop</MenuItem>
        <MenuItem disabled={!canAddDesktop} onClick={() => run(() => wm.addDesktop(true))}>New Desktop</MenuItem>
      </MenuItemGroup>
      {focused && (
        <>
          <MenuDivider />
          <MenuItemGroup>
            {otherDesktops.map((index) => (
              <MenuItem key={index} onClick={() => run(() => wm.moveWindow(focused.id, index))}>Move to Desktop {index + 1}</MenuItem>
            ))}
            {canAddDesktop && <MenuItem onClick={() => run(() => wm.moveWindow(focused.id, "new"))}>Move to New Desktop</MenuItem>}
          </MenuItemGroup>
        </>
      )}
      {byOpening.length > 0 && (
        <>
          <MenuDivider />
          <MenuItemGroup>
            {byOpening.map((item) => (
              // Choosing a window on another desktop goes to that desktop.
              <MenuItem
                key={item.id}
                shortcut={wm.desktops > 1 && item.desktop !== here ? `Desktop ${item.desktop + 1}` : undefined}
                onClick={() => run(() => (item.minimized ? wm.restoreWindow(item.id) : wm.focusWindow(item.id)))}
              >
                <span className="window-menu-check" aria-hidden="true">{item.id === focused?.id ? "✓" : item.minimized ? "◆" : ""}</span>
                {getApp(item.appId)?.name ?? item.appId}
              </MenuItem>
            ))}
          </MenuItemGroup>
        </>
      )}
    </MenuPopover>
  );
}
