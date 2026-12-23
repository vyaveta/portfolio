"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import Image from "next/image";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover, stepThroughMenu } from "@/components/menus/base";
import { useWindowManager } from "@/components/window-manager/store";
import { DOCK_APPS, getApp, type AppId } from "@/constants/apps";
import { appActions } from "@/lib/app-actions";
import { useNowPlaying } from "@/lib/music";
import { requestPlace } from "@/lib/places";
import { updateSettings, useIsDark, useSettings } from "@/lib/settings";

type DockProps = { onLaunch: (id: AppId) => void; onQuit: (id: AppId) => void };

/** Right-clicked: an app's icon, or the Dock itself. `x` is the middle of the icon and `bottom` how far up the screen the menu starts. */
type DockMenuAt = { id: AppId | "dock"; x: number; bottom: number };

/** The menu over an icon in the Dock: its windows, the app's shortcuts, and hiding or quitting it. */
function DockMenu({ at, onClose, onLaunch, onQuit }: { at: DockMenuAt; onClose: () => void } & DockProps) {
  const wm = useWindowManager();
  const dark = useIsDark();
  const { dockMagnification } = useSettings();
  const { track } = useNowPlaying();
  const ref = useRef<HTMLDivElement>(null);
  const run = (action: () => void) => () => { onClose(); action(); };

  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) onClose(); };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (!stepThroughMenu(ref.current, event.key)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", keydown, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);
  // Centred over the icon, but all of it on the screen.
  useLayoutEffect(() => {
    const menu = ref.current;
    if (menu) menu.style.left = `${Math.max(6, Math.min(at.x - menu.offsetWidth / 2, window.innerWidth - menu.offsetWidth - 6))}px`;
  }, [at]);

  const style = { left: at.x, bottom: at.bottom };
  if (at.id === "dock") {
    return (
      <MenuPopover ref={ref} className="dock-menu" style={style}>
        <MenuItemGroup>
          <MenuItem onClick={run(() => updateSettings({ dockMagnification: !dockMagnification }))}>Turn Magnification {dockMagnification ? "Off" : "On"}</MenuItem>
          <MenuItem onClick={run(() => { requestPlace("system-settings", "desktop-dock"); onLaunch("system-settings"); })}>Dock Settings…</MenuItem>
        </MenuItemGroup>
      </MenuPopover>
    );
  }

  const { id } = at;
  const app = getApp(id);
  if (!app) return null;
  const windows = wm.windows.filter((item) => item.appId === id);
  const running = windows.length > 0 || (id === "music" && track !== null);
  const shown = windows.filter((item) => !item.minimized);
  // (Finder is always there: it can be hidden, but not quit.)
  const actions = appActions(id, onLaunch, dark);
  return (
    <MenuPopover ref={ref} className="dock-menu" style={style}>
      {actions.length > 0 && (
        <>
          <MenuItemGroup>
            {actions.map(({ label, icon: Icon, run: action }) => <MenuItem key={label} icon={<Icon size={15} strokeWidth={1.9} />} onClick={run(action)}>{label}</MenuItem>)}
          </MenuItemGroup>
          <MenuDivider />
        </>
      )}
      <MenuItemGroup>
        {!running && <MenuItem onClick={run(() => onLaunch(id))}>{app.url ? "Open in New Tab" : "Open"}</MenuItem>}
        {windows.length > 0 && (shown.length
          ? <MenuItem onClick={run(() => shown.forEach((item) => wm.minimizeWindow(item.id)))}>Hide</MenuItem>
          : <MenuItem onClick={run(() => onLaunch(id))}>Show</MenuItem>)}
        {running && id !== "finder" && <MenuItem onClick={run(() => onQuit(id))}>Quit</MenuItem>}
        {id === "trash" && <MenuItem disabled>Empty Trash</MenuItem>}
      </MenuItemGroup>
    </MenuPopover>
  );
}

gsap.registerPlugin(useGSAP);

export default function Dock({ onLaunch, onQuit }: DockProps) {
  const dockRef = useRef<HTMLElement>(null);
  const { isRunning } = useWindowManager();
  const { track } = useNowPlaying();
  const [menu, setMenu] = useState<DockMenuAt | null>(null);
  const openMenu = (event: MouseEvent<HTMLElement>, id: DockMenuAt["id"]) => {
    event.preventDefault();
    event.stopPropagation();
    const icon = event.currentTarget.getBoundingClientRect();
    const top = dockRef.current?.getBoundingClientRect().top ?? icon.top;
    setMenu({ id, x: id === "dock" ? event.clientX : icon.left + icon.width / 2, bottom: window.innerHeight - Math.min(top, icon.top) + 8 });
  };
  const { dockMagnification, dockMagnificationAmount } = useSettings();
  /** Read inside the pointer handler, so changing it in System Settings needs no re-setup. */
  const magnifyRef = useRef(0);
  useEffect(() => { magnifyRef.current = dockMagnification ? dockMagnificationAmount : 0; }, [dockMagnification, dockMagnificationAmount]);

  useGSAP(() => {
    const dock = dockRef.current;
    if (!dock) return;

    const icons = Array.from(dock.querySelectorAll<HTMLElement>(".dock-icon"));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!reducedMotion) {
      gsap.fromTo(
        dock,
        { autoAlpha: 0, y: 32 },
        { autoAlpha: 1, y: 0, duration: 0.7, ease: "back.out(1.5)", delay: 0.15 },
      );
      gsap.fromTo(
        icons,
        { y: 20, scale: 0.75, autoAlpha: 0 },
        {
          y: 0,
          scale: 1,
          autoAlpha: 1,
          duration: 0.45,
          stagger: 0.055,
          ease: "back.out(1.8)",
          delay: 0.3,
          onComplete: () => gsap.set(icons, { clearProps: "opacity,visibility" }),
        },
      );
    } else {
      gsap.set(icons, { autoAlpha: 1, scale: 1, y: 0 });
      gsap.set(dock, { autoAlpha: 1, y: 0 });
    }

    const magnify = (event: PointerEvent) => {
      const pointerX = event.clientX;
      icons.forEach((icon) => {
        const bounds = icon.getBoundingClientRect();
        const distance = Math.abs(pointerX - (bounds.left + bounds.width / 2));
        const influence = Math.max(0, 1 - distance / 115);
        gsap.to(icon, {
          scale: 1 + influence * magnifyRef.current,
          y: -influence * 30 * magnifyRef.current,
          duration: 0.22,
          ease: "power3.out",
          overwrite: "auto",
        });
      });
    };

    const reset = () => {
      gsap.to(icons, { scale: 1, y: 0, duration: 0.28, ease: "power3.out", overwrite: "auto" });
    };

    dock.addEventListener("pointermove", magnify);
    dock.addEventListener("pointerleave", reset);

    return () => {
      dock.removeEventListener("pointermove", magnify);
      dock.removeEventListener("pointerleave", reset);
    };
  }, { scope: dockRef });

  /** The launch bounce plays on the icon image, so it doesn't fight the magnification on the button. */
  const bounce = (button: HTMLElement) => {
    const image = button.querySelector("img");
    if (!image || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.timeline()
      .to(image, { y: -22, duration: 0.22, ease: "power2.out" })
      .to(image, { y: 0, duration: 0.24, ease: "bounce.out" })
      .to(image, { y: -10, duration: 0.16, ease: "power2.out" })
      .to(image, { y: 0, duration: 0.2, ease: "bounce.out" });
  };

  return (
    <>
      <nav id="dock" ref={dockRef} className={menu ? "has-menu" : undefined} style={{ "--dock-count": DOCK_APPS.length } as CSSProperties} aria-label="Dock" onContextMenu={(event) => openMenu(event, "dock")}>
        <div className="dock-container">
          {DOCK_APPS.map((app) => {
            // Music is open while it has a song on, with or without a window.
            const running = isRunning(app.id) || (app.id === "music" && track !== null);
            return (
              <div className="dock-item" key={app.id}>
                {app.id === "trash" && <span className="dock-divider" aria-hidden="true" />}
                <button
                  className="dock-icon"
                  type="button"
                  aria-label={running ? `${app.name} (running)` : app.name}
                  data-app-id={app.id}
                  onContextMenu={app.id === "launchpad" ? undefined : (event) => openMenu(event, app.id)}
                  onClick={(event) => {
                    if (!running && !app.system) bounce(event.currentTarget);
                    onLaunch(app.id);
                  }}
                >
                  <span className="dock-tooltip" aria-hidden="true">{app.name}</span>
                  <Image src={app.icon} alt="" width={96} height={96} draggable={false} />
                </button>
                <span className={`dock-running-dot${running ? " is-visible" : ""}`} aria-hidden="true" />
              </div>
            );
          })}
        </div>
      </nav>
      {/* Outside the Dock, which is moved into place with a transform the menu would be measured from. */}
      {menu && <DockMenu key={menu.id} at={menu} onClose={() => setMenu(null)} onLaunch={onLaunch} onQuit={onQuit} />}
    </>
  );
}
