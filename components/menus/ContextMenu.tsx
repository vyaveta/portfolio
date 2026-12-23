"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover, SubMenu, stepThroughMenu } from "@/components/menus/base";
import type { AppId } from "@/constants/apps";
import { requestPlace } from "@/lib/places";
import { updateSettings, useSettings } from "@/lib/settings";

type ContextMenuProps = { x: number; y: number; show: boolean; onClose: () => void; onOpenApp: (id: AppId) => void; onAbout: () => void };

const SORTS = [["none", "None"], ["name", "Name"], ["kind", "Kind"]] as const;

const EDGE = 6;

export default function ContextMenu({ x, y, show, onClose, onOpenApp, onAbout }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const { showWidgets, showDesktopIcons, desktopSort } = useSettings();
  const run = (action: () => void) => () => { onClose(); action(); };
  useEffect(() => {
    if (!show) return;
    const closeOnOutside = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) onClose(); };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (stepThroughMenu(menuRef.current, event.key)) event.preventDefault();
    };
    document.addEventListener("pointerdown", closeOnOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOnOutside); window.removeEventListener("keydown", closeOnEscape); };
  }, [show, onClose]);

  // As on macOS, a corner of the menu sits at the pointer: below and to the right when it fits, flipped up
  // or to the left when it would run off the screen.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!show || !menu) return;
    const { offsetWidth: width, offsetHeight: height } = menu;
    const left = x + width > window.innerWidth - EDGE ? Math.max(EDGE, x - width) : x;
    const top = y + height > window.innerHeight - EDGE ? Math.max(EDGE, y - height) : y;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }, [show, x, y]);

  if (!show) return null;
  return (
    <MenuPopover ref={menuRef} className="desktop-context-menu" style={{ left: x, top: y }}>
      <div>
        <MenuItemGroup>
          <MenuItem disabled>New Folder</MenuItem>
          <MenuItem onClick={run(onAbout)}>Get Info</MenuItem>
          <MenuItem onClick={run(() => { requestPlace("system-settings", "wallpaper"); onOpenApp("system-settings"); })}>Change Wallpaper…</MenuItem>
        </MenuItemGroup>
        <MenuDivider />
        <MenuItemGroup>
          <MenuItem onClick={run(() => updateSettings({ showWidgets: !showWidgets }))}>{showWidgets ? "Hide Widgets" : "Show Widgets"}</MenuItem>
          <MenuItem onClick={run(() => updateSettings({ showDesktopIcons: !showDesktopIcons }))}>{showDesktopIcons ? "Hide Desktop Icons" : "Show Desktop Icons"}</MenuItem>
          <SubMenu label="Sort By" disabled={!showDesktopIcons}>
            <MenuItemGroup>
              {SORTS.map(([value, label]) => <MenuItem key={value} checked={desktopSort === value} onClick={run(() => updateSettings({ desktopSort: value }))}>{label}</MenuItem>)}
            </MenuItemGroup>
          </SubMenu>
        </MenuItemGroup>
      </div>
    </MenuPopover>
  );
}
