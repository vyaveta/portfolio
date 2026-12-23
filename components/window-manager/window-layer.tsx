"use client";

import { createElement, memo, type ComponentType } from "react";
import { WINDOW_Z_BASE, getApp, type AppDefinition, type AppId } from "@/constants/apps";
import { slotTransform } from "@/lib/mission-control";
import { useWindowManager, type WindowState } from "@/components/window-manager/store";
import { MissionControlOverlay, useOverview } from "@/components/window-manager/mission-control";
import { Window, WindowTitlebar, useWindow } from "@/components/window-manager/window";
import Finder from "@/components/apps/Finder";
import Safari from "@/components/apps/Safari";
import Notes from "@/components/apps/Notes";
import Calculator from "@/components/apps/Calculator";
import Spotify from "@/components/apps/Spotify";
import Terminal from "@/components/apps/Terminal";
import SystemSettings from "@/components/apps/SystemSettings";
import Music from "@/components/apps/Music";
import Contacts from "@/components/apps/Contacts";
import Calendar from "@/components/apps/Calendar";
import Clock from "@/components/apps/Clock";
import Resume from "@/components/apps/Resume";
import Player from "@/components/apps/Player";
import AppStore from "@/components/apps/AppStore";
import Gallery from "@/components/apps/Gallery";

/** Content component for each app. Apps without one get the placeholder below. */
export const APP_COMPONENTS: Partial<Record<AppId, ComponentType>> = {
  finder: Finder,
  safari: Safari,
  notes: Notes,
  calculator: Calculator,
  spotify: Spotify,
  terminal: Terminal,
  "system-settings": SystemSettings,
  music: Music,
  contact: Contacts, clock: Clock, calendar: Calendar,
  resume: Resume,
  player: Player,
  "app-store": AppStore,
  photos: Gallery,
};

export function PlaceholderApp() {
  const { app } = useWindow();
  return (
    <>
      <WindowTitlebar />
      <div className="app-window-body">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={app.icon} alt="" />
        <h1>{app.name}</h1>
        <p>This window is part of Adwaith&apos;s interactive portfolio desktop.</p>
      </div>
    </>
  );
}

export function getAppComponent(appId: AppId): ComponentType {
  return APP_COMPONENTS[appId] ?? PlaceholderApp;
}

/** A window with its app inside. Kept apart (and memoized) so that dragging one in Mission Control, which only moves
 *  its wrapper, doesn't render every app again with each pointer move. */
const WindowBody = memo(function WindowBody({ win, app, stackIndex }: { win: WindowState; app: AppDefinition; stackIndex: number }) {
  // The component for an app is a fixed one, looked up from a table: it isn't made anew on each render.
  return <Window win={win} app={app} stackIndex={stackIndex}>{createElement(getAppComponent(win.appId))}</Window>;
});

/** A window being dragged in Mission Control rides above the strip of desktops (the overlay is at 44), under the Dock. */
const DRAGGED_Z = 46;

/** Every open window, stacked in focus order. */
export default function WindowLayer() {
  const { windows, desktop, sliding } = useWindowManager();
  const overview = useOverview();
  // Render in opening order so focusing a window never moves its DOM node (that would reload iframes);
  // stacking comes from z-index alone.
  const byOpening = [...windows].sort((a, b) => a.openedAt - b.openedAt);
  return (
    <>
      {byOpening.map((win) => {
        const app = getApp(win.appId);
        if (!app) return null;
        const slot = overview.slots.get(win.id);
        const frame = overview.frames.get(win.id);
        const stackIndex = windows.indexOf(win);
        // A window on another desktop waits one screen-width away per desktop, hidden but still running (a video
        // keeps playing), and slides in when you go there.
        const away = win.desktop !== desktop;
        const held = overview.drag?.id === win.id ? (overview.drag.drop ? "is-dropping" : "is-dragging") : null;
        const className = ["window-slot", slot && "is-overview", away && "is-away", away && sliding && "is-sliding", held].filter(Boolean).join(" ");
        // The wrapper is a zero-size box at the screen's corner. Normally it does nothing. In Mission Control its
        // transform carries the whole window (and its resize handles) to its slot, without touching the window's
        // own animations, and on another desktop it carries it off to the side. It has no transform otherwise, since
        // any transform would make it, not the screen, the frame that fixed-position things inside are placed in.
        const transform = slot && frame ? slotTransform(frame, slot) : away ? `translateX(${(win.desktop - desktop) * 100}vw)` : undefined;
        return (
          <div key={win.id} className={className} style={{ zIndex: held ? DRAGGED_Z : WINDOW_Z_BASE + stackIndex, transform }}>
            <WindowBody win={win} app={app} stackIndex={stackIndex} />
          </div>
        );
      })}
      <MissionControlOverlay overview={overview} />
    </>
  );
}
