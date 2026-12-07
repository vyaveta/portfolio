"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover } from "@/components/menus/base";
import { updateSettings } from "@/lib/settings";

type ContextMenuProps = { x: number; y: number; show: boolean; onClose: () => void; onOpenApp: (id: string) => void };

const EDGE = 6;

export default function ContextMenu({ x, y, show, onClose, onOpenApp }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) return;
    const closeOnOutside = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) onClose(); };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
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
          <MenuItem disabled>Get Info</MenuItem>
          <MenuItem onClick={() => { updateSettings({ settingsPanel: "wallpaper" }); onOpenApp("system-settings"); onClose(); }}>Change Wallpaper…</MenuItem>
        </MenuItemGroup>
        <MenuDivider />
        <MenuItemGroup>
          <MenuItem disabled>Use Stacks</MenuItem>
          <MenuItem disabled submenu>Sort By</MenuItem>
          <MenuItem disabled>Clean Up</MenuItem>
          <MenuItem disabled>Show View Options</MenuItem>
        </MenuItemGroup>
      </div>
    </MenuPopover>
  );
}
