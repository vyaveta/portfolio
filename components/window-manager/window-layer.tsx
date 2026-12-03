"use client";

import type { ComponentType } from "react";
import { getApp, type AppId } from "@/constants/apps";
import { useWindowManager } from "@/components/window-manager/store";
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
import Clock from "@/components/apps/Clock";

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
  contact: Contacts, clock: Clock,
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
        {app.id === "resume" && <a href="/files/resume.pdf" target="_blank" rel="noreferrer">Open resume PDF</a>}
      </div>
    </>
  );
}

export function getAppComponent(appId: AppId): ComponentType {
  return APP_COMPONENTS[appId] ?? PlaceholderApp;
}

/** Every open window, stacked in focus order. */
export default function WindowLayer() {
  const { windows } = useWindowManager();
  // Render in opening order so focusing a window never moves its DOM node (that would reload iframes);
  // stacking comes from z-index alone.
  const byOpening = [...windows].sort((a, b) => a.openedAt - b.openedAt);
  return (
    <>
      {byOpening.map((win) => {
        const app = getApp(win.appId);
        if (!app) return null;
        const Content = getAppComponent(win.appId);
        return (
          <Window key={win.id} win={win} app={app} stackIndex={windows.indexOf(win)}>
            <Content />
          </Window>
        );
      })}
    </>
  );
}
