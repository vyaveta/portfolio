"use client";

// Shortcuts to things inside an app, from its icon: press and hold it on the phone's Home Screen, or right-click it in
// the Mac's Dock. Read as the menu opens, so it can offer Pause while a song plays and Play when it doesn't.

import type { ComponentType } from "react";
import {
  AppWindow, Copy, Download, ExternalLink, FileText, FolderOpen, Film, Image as ImageIcon, Mail, Moon, Pause, Phone, Play, Share, SkipForward,
  SquarePen, Sun, Timer, UserPlus, Wifi, X, type LucideProps,
} from "lucide-react";
import { getApp, type AppId } from "@/constants/apps";
import { PROFILE } from "@/constants/profile";
import { PROJECTS } from "@/constants/resume";
import { projectArt } from "@/constants/project-art";
import { VIDEOS } from "@/constants/videos";
import { cancelTimer, getClockState, pauseTimer, resumeTimer, startStopwatch, startTimer, stopStopwatch } from "@/lib/clock";
import { callAdwaith, copyText, downloadResume, emailAdwaith, saveContact, sharePortfolio } from "@/lib/contact";
import { getMusic, stepTrack, toggleMusic } from "@/lib/music";
import { requestPlace } from "@/lib/places";
import { requestVideo } from "@/lib/player";
import { updateSettings } from "@/lib/settings";

export type AppAction = {
  label: string;
  icon: ComponentType<LucideProps>;
  run: () => void;
};

/** An app's shortcuts. `open` opens an app, for the ones that lead somewhere inside it. */
export function appActions(id: AppId, open: (id: AppId) => void, dark: boolean): AppAction[] {
  /** Opens the app at a folder, a project, a pane… */
  const at = (app: AppId, place: string) => () => { requestPlace(app, place); open(app); };

  switch (id) {
    case "finder": return [
      { label: "Projects", icon: FolderOpen, run: at("finder", "projects-folder") },
      { label: "Documents", icon: FileText, run: at("finder", "documents") },
      { label: "Movies", icon: Film, run: at("finder", "movies") },
    ];
    case "photos": return [
      { label: "Project Shots", icon: AppWindow, run: at("photos", "projects") },
      { label: "Wallpapers", icon: ImageIcon, run: at("photos", "wallpapers") },
    ];
    case "contact": return [
      { label: `Email ${PROFILE.firstName}`, icon: Mail, run: emailAdwaith },
      { label: `Call ${PROFILE.firstName}`, icon: Phone, run: callAdwaith },
      { label: "Copy Email Address", icon: Copy, run: () => { void copyText(PROFILE.email); } },
      { label: "Save Contact", icon: UserPlus, run: saveContact },
    ];
    case "github":
    case "linkedin": return [{ label: "Copy Link", icon: Copy, run: () => { void copyText(getApp(id)?.url ?? ""); } }];
    case "music": {
      const { track, playing } = getMusic();
      return [
        { label: playing ? "Pause" : track ? "Resume" : "Play", icon: playing ? Pause : Play, run: toggleMusic },
        ...(track ? [{ label: "Next Song", icon: SkipForward, run: () => stepTrack(1) }] : []),
      ];
    }
    case "clock": {
      const { timer, stopwatch } = getClockState();
      return [
        ...(timer.state === "idle"
          ? [{ label: "Start 5-Minute Timer", icon: Timer, run: () => startTimer(5 * 60_000) }]
          : [
            timer.state === "running" ? { label: "Pause Timer", icon: Pause, run: pauseTimer } : { label: "Resume Timer", icon: Play, run: resumeTimer },
            { label: "Cancel Timer", icon: X, run: cancelTimer },
          ]),
        stopwatch.running
          ? { label: "Stop Stopwatch", icon: Pause, run: stopStopwatch }
          : { label: "Start Stopwatch", icon: Play, run: startStopwatch },
      ];
    }
    case "notes": return [{ label: "New Note", icon: SquarePen, run: at("notes", "new") }];
    case "resume": return [
      { label: "Download PDF", icon: Download, run: downloadResume },
      { label: "Open in New Tab", icon: ExternalLink, run: () => { window.open(PROFILE.resume, "_blank", "noopener,noreferrer"); } },
    ];
    case "player": return VIDEOS.map((video) => ({ label: `Play “${video.fileName.replace(/\.\w+$/, "")}”`, icon: Play, run: () => { requestVideo(video.id); open("player"); } }));
    case "app-store": return PROJECTS.filter((project) => project.link === "Live Site").slice(0, 3)
      .map((project) => ({ label: project.name, icon: projectArt(project.id).icon, run: at("app-store", project.id) }));
    case "system-settings": return [
      { label: dark ? "Turn Off Dark Mode" : "Turn On Dark Mode", icon: dark ? Sun : Moon, run: () => updateSettings({ appearance: dark ? "light" : "dark" }) },
      { label: "Wallpaper", icon: ImageIcon, run: at("system-settings", "wallpaper") },
      { label: "Wi-Fi", icon: Wifi, run: at("system-settings", "wifi") },
    ];
    default: return [];
  }
}

/** On a phone, every app's menu ends with this, where iOS has Share App. */
export const SHARE_ACTION: AppAction = { label: "Share Portfolio", icon: Share, run: () => { void sharePortfolio(); } };
