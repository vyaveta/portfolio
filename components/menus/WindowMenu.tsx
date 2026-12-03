"use client";

import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover } from "@/components/menus/base";
import { useWindowManager } from "@/components/window-manager/store";
import { getApp } from "@/constants/apps";

type WindowMenuProps = { left: number; onClose: () => void };

/** The menu bar's Window menu: acts on the focused window and lists every open one. */
export default function WindowMenu({ left, onClose }: WindowMenuProps) {
  const wm = useWindowManager();
  const focused = wm.focusedWindow;
  const run = (action: () => void) => { onClose(); action(); };
  const byOpening = [...wm.windows].sort((a, b) => a.openedAt - b.openedAt);

  return (
    <MenuPopover className="window-menu" style={{ left }}>
      <MenuItemGroup>
        <MenuItem disabled={!focused} shortcut="⌥M" onClick={() => focused && run(() => wm.minimizeWindow(focused.id))}>Minimize</MenuItem>
        <MenuItem disabled={!focused} onClick={() => focused && run(() => wm.toggleMaximize(focused.id))}>{focused?.maximized ? "Restore" : "Zoom"}</MenuItem>
        <MenuItem disabled={!focused} shortcut="⌥W" onClick={() => focused && run(() => wm.closeWindow(focused.id))}>Close Window</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem disabled={wm.windows.length < 2} shortcut="⌥`" onClick={() => run(() => {
          const next = wm.windows.find((item) => !item.minimized && item.id !== focused?.id);
          if (next) wm.focusWindow(next.id);
        })}>Cycle Through Windows</MenuItem>
      </MenuItemGroup>
      {byOpening.length > 0 && (
        <>
          <MenuDivider />
          <MenuItemGroup>
            {byOpening.map((item) => (
              <MenuItem key={item.id} onClick={() => run(() => (item.minimized ? wm.restoreWindow(item.id) : wm.focusWindow(item.id)))}>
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
