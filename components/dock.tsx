"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { DOCK_APPS, type AppId } from "@/constants/apps";
import { useWindowManager } from "@/components/window-manager/store";
import { useSettings } from "@/lib/settings";

type DockProps = { onLaunch: (id: AppId) => void };

gsap.registerPlugin(useGSAP);

export default function Dock({ onLaunch }: DockProps) {
  const dockRef = useRef<HTMLElement>(null);
  const { isRunning } = useWindowManager();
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
    <nav id="dock" ref={dockRef} aria-label="Dock">
      <div className="dock-container">
        {DOCK_APPS.map((app) => {
          const running = isRunning(app.id);
          const disabled = app.id === "trash";
          return (
            <div className="dock-item" key={app.id}>
              {app.id === "trash" && <span className="dock-divider" aria-hidden="true" />}
              <button
                className="dock-icon"
                type="button"
                aria-label={running ? `${app.name} (running)` : app.name}
                data-app-id={app.id}
                disabled={disabled}
                onClick={(event) => {
                  if (disabled) return;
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
  );
}
