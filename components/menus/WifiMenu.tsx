"use client";

import { Lock, Wifi } from "lucide-react";
import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover } from "@/components/menus/base";
import { updateSettings } from "@/lib/settings";

type WifiMenuProps = { enabled: boolean; onToggle: () => void; onOpenSettings: () => void };

/** The Wi-Fi menu from the menu bar, laid out like macOS: a switch, the known network, then Settings. */
export default function WifiMenu({ enabled, onToggle, onOpenSettings }: WifiMenuProps) {
  return (
    <MenuPopover className="wifi-menu">
      <div className="wifi-menu-header">
        <strong>Wi-Fi</strong>
        <button type="button" role="switch" aria-checked={enabled} aria-label="Wi-Fi" className="mac-switch" onClick={onToggle}><span /></button>
      </div>
      {enabled && (
        <>
          <MenuDivider />
          <p className="mac-menu-heading">Known Network</p>
          <div className="wifi-network">
            <span className="wifi-network-icon"><Wifi size={13} strokeWidth={2.6} /></span>
            <span>Home Network</span>
            <Lock size={11} strokeWidth={2.4} className="wifi-network-lock" />
          </div>
        </>
      )}
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem onClick={() => { updateSettings({ settingsPanel: "wifi" }); onOpenSettings(); }}>Wi-Fi Settings…</MenuItem>
      </MenuItemGroup>
    </MenuPopover>
  );
}
