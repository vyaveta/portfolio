"use client";

import { Clock, Info, LockKeyhole, LogOut, Moon, Power, RotateCw, Settings } from "lucide-react";
import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover } from "@/components/menus/base";

type AppleMenuProps = {
  onClose: () => void;
  onAbout: () => void;
  onOpenApp: (id: string) => void;
  onPower: (action: "sleep" | "restart" | "shutdown") => void;
  onLock: () => void;
  onForceQuit: () => void;
};

const ICON = { size: 15, strokeWidth: 1.9 };

export default function AppleMenu({ onClose, onAbout, onOpenApp, onPower, onLock, onForceQuit }: AppleMenuProps) {
  const run = (action: () => void) => { onClose(); action(); };
  return (
    <MenuPopover className="apple-menu">
      <MenuItemGroup>
        <MenuItem icon={<Info {...ICON} />} onClick={() => run(onAbout)}>About This Mac</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem icon={<Settings {...ICON} />} onClick={() => run(() => onOpenApp("system-settings"))}>System Settings…</MenuItem>
        <MenuItem onClick={() => run(() => onOpenApp("app-store"))}>App Store…</MenuItem>
        <MenuItem icon={<Clock {...ICON} />} disabled submenu>Recent Items</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem onClick={() => run(onForceQuit)} shortcut="⌥⌘⎋">Force Quit…</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem icon={<Moon {...ICON} />} onClick={() => run(() => onPower("sleep"))}>Sleep</MenuItem>
        <MenuItem icon={<RotateCw {...ICON} />} onClick={() => run(() => onPower("restart"))}>Restart</MenuItem>
        <MenuItem icon={<Power {...ICON} />} onClick={() => run(() => onPower("shutdown"))}>Shut Down</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem icon={<LockKeyhole {...ICON} />} onClick={() => run(onLock)} shortcut="⌃⌘Q">Lock Screen</MenuItem>
        <MenuItem icon={<LogOut {...ICON} />} onClick={() => run(onLock)} shortcut="⇧⌘Q">Log Out Adwaith</MenuItem>
      </MenuItemGroup>
    </MenuPopover>
  );
}
