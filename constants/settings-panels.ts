// The panes of System Settings: its sidebar and Spotlight both list them. The panes themselves are in
// components/apps/SystemSettings.tsx.

import type { ComponentType } from "react";
import { Bell, Bluetooth, Contrast, Image as ImageIcon, Info, Lock, PanelBottom, SunMedium, User, Volume2, Wifi, type LucideProps } from "lucide-react";
import type { SettingsPanelId } from "@/lib/settings";

export type PanelInfo = { id: SettingsPanelId; label: string; icon: ComponentType<LucideProps>; color: string; keywords: string };

export const PANELS: PanelInfo[] = [
  { id: "wifi", label: "Wi-Fi", icon: Wifi, color: "#0a84ff", keywords: "network internet wireless" },
  { id: "bluetooth", label: "Bluetooth", icon: Bluetooth, color: "#0a84ff", keywords: "devices airdrop" },
  { id: "notifications", label: "Notifications", icon: Bell, color: "#ff453a", keywords: "focus do not disturb alerts banners" },
  { id: "sound", label: "Sound", icon: Volume2, color: "#ff375f", keywords: "volume audio mute output" },
  { id: "appearance", label: "Appearance", icon: Contrast, color: "#1c1c1e", keywords: "dark light mode accent color theme" },
  { id: "desktop-dock", label: "Desktop & Dock", icon: PanelBottom, color: "#1c1c1e", keywords: "dock size magnification widgets icons windows shortcuts" },
  { id: "displays", label: "Displays", icon: SunMedium, color: "#0a84ff", keywords: "brightness night shift screen" },
  { id: "wallpaper", label: "Wallpaper", icon: ImageIcon, color: "#32ade6", keywords: "background desktop picture" },
  { id: "lock-screen", label: "Lock Screen", icon: Lock, color: "#1c1c1e", keywords: "startup boot sign in login reset" },
  { id: "about", label: "About", icon: Info, color: "#8e8e93", keywords: "mac portfolio version system built credits" },
  // The account row at the top of the sidebar; like the Apple Account row, its pane is titled with the row's subtitle.
  { id: "account", label: "Portfolio & Résumé", icon: User, color: "#8e8e93", keywords: "adwaith account profile resume cv projects developer" },
];

export const panelInfo = (id: SettingsPanelId) => PANELS.find((panel) => panel.id === id) ?? PANELS[0];
