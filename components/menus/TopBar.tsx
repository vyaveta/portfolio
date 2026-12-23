"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { Search, Wifi } from "lucide-react";
import { AppMenu, EditMenu, FileMenu, HelpMenu, ViewMenu } from "@/components/menus/AppMenus";
import AppleMenu from "@/components/menus/AppleMenu";
import Battery from "@/components/menus/Battery";
import { stepThroughMenu } from "@/components/menus/base";
import ControlCenterMenu, { ControlCenterGlyph } from "@/components/menus/ControlCenterMenu";
import { LiveItems, LiveMenu, type LiveMenuName } from "@/components/menus/LiveMenus";
import WifiMenu from "@/components/menus/WifiMenu";
import WindowMenu from "@/components/menus/WindowMenu";
import { useClock } from "@/components/widgets/use-clock";
import type { AppDefinition, AppId } from "@/constants/apps";

type TopBarProps = {
  /** The app in front. Finder, when no window is. */
  app: AppDefinition;
  /** Apps opened lately, the last one first. */
  recents: AppId[];
  onClearRecents: () => void;
  wifiEnabled: boolean; toggleWifi: () => void;
  onOpenSpotlight: () => void;
  onOpenSiri: () => void;
  onOpenNotifications: () => void;
  onOpenAbout: () => void;
  onOpenShortcuts: () => void;
  onOpenApp: (id: AppId) => void;
  onQuitApp: (id: AppId) => void;
  onPower: (action: "sleep" | "restart" | "shutdown") => void;
  onLock: () => void;
  onForceQuit: () => void;
};

const TITLES = ["apple", "app", "file", "edit", "view", "window", "help"] as const;
type MenuName = (typeof TITLES)[number] | LiveMenuName | "wifi" | "control";

/** A menu under the right-hand side of the bar mustn't run off the screen. */
const MENU_ROOM = 332;

export default function TopBar(props: TopBarProps) {
  const now = useClock();
  const rootRef = useRef<HTMLDivElement>(null);
  /** The menu that's open, and how far along the bar its title is. */
  const [menu, setMenu] = useState<{ name: MenuName; left: number } | null>(null);
  const close = () => setMenu(null);
  const openUnder = (name: MenuName, title: HTMLElement) => setMenu({ name, left: Math.min(title.offsetLeft, window.innerWidth - MENU_ROOM) });

  useEffect(() => {
    if (!menu) return;
    const closeOutside = (event: globalThis.PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setMenu(null); };
    // Ahead of whatever the keys do in the window behind.
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); setMenu(null); return; }
      if (stepThroughMenu(rootRef.current?.querySelector(":scope > .bar-menus > .mac-menu-popover"), event.key)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    // Left and right go to the menu beside this one, unless a submenu or a slider takes them first.
    const sideways = (event: KeyboardEvent) => {
      const at = TITLES.findIndex((name) => name === menu.name);
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (at < 0 || !step || event.defaultPrevented) return;
      event.preventDefault();
      const next = TITLES[(at + step + TITLES.length) % TITLES.length];
      const title = rootRef.current?.querySelector<HTMLElement>(`[data-menu="${next}"]`);
      if (title) setMenu({ name: next, left: title.offsetLeft });
    };
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", keydown, true);
    window.addEventListener("keydown", sideways);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("keydown", sideways);
    };
  }, [menu]);

  /** A title in the bar: a click opens its menu, and then so does just moving onto another. */
  const button = (name: MenuName, className = "") => ({
    "data-menu": name,
    className: `macos-menu-button${className}${menu?.name === name ? " active" : ""}`,
    "aria-expanded": menu?.name === name,
    onClick: (event: MouseEvent<HTMLButtonElement>) => { if (menu?.name === name) close(); else openUnder(name, event.currentTarget); },
    onPointerEnter: (event: PointerEvent<HTMLButtonElement>) => { if (menu && menu.name !== name) openUnder(name, event.currentTarget); },
  });

  const left = menu?.left ?? 0;
  const shared = { left, onClose: close, onOpenApp: props.onOpenApp };
  return (
    <div className="macos-menu-bar-shell" ref={rootRef} onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}>
      {/* Pressing on the bar leaves the keyboard where it was, so Edit's commands reach the text being edited. */}
      <header className="macos-menu-bar" onMouseDown={(event) => event.preventDefault()}>
        <div className="macos-menu-left">
          <button type="button" {...button("apple", " apple-mark")} aria-label="Apple menu">
            <div className="icon-[fa6-brands--apple] text-white size-4 sm:size-4" />
          </button>
          <button type="button" {...button("app", " is-app")}>{props.app.name}</button>
          <button type="button" {...button("file")}>File</button>
          <button type="button" {...button("edit")}>Edit</button>
          <button type="button" {...button("view")}>View</button>
          <button type="button" {...button("window")}>Window</button>
          <button type="button" {...button("help")}>Help</button>
        </div>
        <div className="macos-menu-right">
          <LiveItems button={button} />
          <Battery />
          <button type="button" {...button("wifi", " icon-only")} aria-label="Wi-Fi"><Wifi size={16} className={props.wifiEnabled ? "" : "opacity-40"} /></button>
          <button type="button" className="macos-menu-button icon-only" onClick={() => { close(); props.onOpenSpotlight(); }} aria-label="Spotlight"><Search size={15} /></button>
          <button type="button" {...button("control", " icon-only")} aria-label="Control Center"><ControlCenterGlyph /></button>
          <button type="button" className="macos-menu-button icon-only" onClick={() => { close(); props.onOpenSiri(); }} aria-label="Siri" title="Siri (⌥Space)"><Image src="/img/icons/siri.png" alt="" width={16} height={16} className="menubar-siri" /></button>
          {/* The clock opens Notification Center, as on macOS. */}
          <button type="button" className="macos-menu-button date-button" onClick={() => { close(); props.onOpenNotifications(); }} aria-label="Open Notification Center"><span>{now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span><span>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></button>
        </div>
      </header>
      {/* Not the sliders and switches in Control Center, which need the press. */}
      <div className="bar-menus" onMouseDown={(event) => { if ((event.target as Element).closest(".mac-menu-item")) event.preventDefault(); }}>
        {menu?.name === "apple" && <AppleMenu onClose={close} onAbout={props.onOpenAbout} onOpenApp={props.onOpenApp} recents={props.recents} onClearRecents={props.onClearRecents} onPower={props.onPower} onLock={props.onLock} onForceQuit={props.onForceQuit} />}
        {menu?.name === "app" && <AppMenu {...shared} app={props.app} onAbout={props.onOpenAbout} onQuit={props.onQuitApp} />}
        {menu?.name === "file" && <FileMenu {...shared} />}
        {menu?.name === "edit" && <EditMenu {...shared} />}
        {menu?.name === "view" && <ViewMenu {...shared} />}
        {menu?.name === "window" && <WindowMenu left={left} onClose={close} />}
        {menu?.name === "help" && <HelpMenu {...shared} onSearch={props.onOpenSpotlight} onSiri={props.onOpenSiri} onShortcuts={props.onOpenShortcuts} />}
        {(menu?.name === "music" || menu?.name === "timer" || menu?.name === "stopwatch") && <LiveMenu {...shared} name={menu.name} />}
        {menu?.name === "wifi" && <WifiMenu enabled={props.wifiEnabled} onToggle={props.toggleWifi} onOpenSettings={() => { close(); props.onOpenApp("system-settings"); }} />}
        {menu?.name === "control" && <ControlCenterMenu className="is-menu" onOpenApp={(id) => { close(); props.onOpenApp(id); }} />}
      </div>
    </div>
  );
}
