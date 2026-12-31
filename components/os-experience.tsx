"use client";

import { Activity, createElement, useCallback, useEffect, useRef, useState } from "react";
import Dock from "@/components/dock";
import AboutThisMacModal from "@/components/about-this-mac-modal";
import DesktopIcons from "@/components/desktop-icons";
import DesktopMarquee from "@/components/desktop-marquee";
import ForceQuit from "@/components/force-quit";
import LevelHud from "@/components/level-hud";
import ShortcutsSheet from "@/components/shortcuts-sheet";
import Launchpad from "@/components/launchpad";
import NotificationBanner from "@/components/notification-banner";
import NotificationCenter, { type DesktopNotification } from "@/components/notification-center";
import Spotlight from "@/components/spotlight";
import Siri from "@/components/siri";
import ClockService from "@/components/clock-service";
import {
  cancelTimer, lapStopwatch, newAlarm, pauseTimer, resetStopwatch, resumeTimer, saveAlarm, startStopwatch, startTimer, stopStopwatch,
  toggleAlarm, type Ringing,
} from "@/lib/clock";
import { deleteEvent, getCalendarState, saveEvent, setCalendarShown } from "@/lib/calendar";
import type { SiriAction } from "@/lib/siri";
import DesktopWelcome from "@/components/desktop-welcome";
import DesktopWidgets from "@/components/widgets/desktop-widgets";
import { useClock } from "@/components/widgets/use-clock";
import TopBar from "@/components/menus/TopBar";
import ContextMenu from "@/components/menus/ContextMenu";
import { WindowManagerProvider, useWindowManager } from "@/components/window-manager/store";
import WindowLayer, { getAppComponent } from "@/components/window-manager/window-layer";
import { MobileWindow } from "@/components/window-manager/window";
import { PhoneHome, PhoneLockScreen, PhoneStatusBar, phoneTone } from "@/components/phone";
import PhoneIsland, { TorchGlow } from "@/components/phone-island";
import { PhoneControlCenter, PhoneNotificationCenter } from "@/components/phone-panels";
import PhonePower from "@/components/phone-power";
import PhoneSearch from "@/components/phone-search";
import PhoneSwitcher, { type SwitcherOrigin } from "@/components/phone-switcher";
import { clearIslandAlert, showIslandAlert } from "@/lib/island";
import { getMusic, pauseMusic, resumeMusic, stepTrack, stopMusic } from "@/lib/music";
import { dropPicture, growFrom } from "@/lib/phone-apps";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { requestPlace } from "@/lib/places";
import { requestVideo } from "@/lib/player";
import type { SearchResult } from "@/lib/search";
import { getSettings, getWallpaper, updateSettings, useIsDark, useSettings } from "@/lib/settings";
import type { Tile } from "@/lib/tiling";
import { setTorch } from "@/lib/torch";
import { DESKTOP_APPS, LAUNCHABLE_APPS, getApp, type AppId } from "@/constants/apps";

type Screen = "boot" | "login" | "desktop";
type PowerAction = "sleep" | "restart" | "shutdown";

/** The width the site turns into an iPhone at. */
const PHONE = "(max-width: 700px)";

/** ⌃⌥ and one of these tiles the window in front. */
const TILE_KEYS: Record<string, Tile> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "top", ArrowDown: "bottom" };

/** What an app's notification says the first time it opens. */
const LAUNCH_MESSAGES: Partial<Record<AppId, string>> = {
  finder: "Browse my projects, résumé and files.",
  safari: "Read my latest articles.",
  photos: "Shots of my projects, and wallpapers to try on this Mac.",
  "app-store": "Everything I’ve built, with links to the live sites and the code.",
  contact: "Say hello, I usually reply within a day.",
  terminal: "Type `help` to see what I work with.",
  spotify: "What I listen to while coding.",
  notes: "Ideas, learning notes and plans.",
  calendar: "My career, the holidays, and whatever you add. Press N for a new event.",
  calculator: "Ready for some quick maths.",
  clock: "Alarms, timers and a stopwatch. Alarms ring even with Clock closed.",
  player: "Watch the Clock-Work Studio intro.",
  "system-settings": "Change the wallpaper, appearance and Dock.",
};

function BootScreen({
  busy,
  progress,
  wakeOnly,
  shutdown,
  phone,
  onStart,
  onSkip,
}: {
  busy: boolean;
  progress: number;
  wakeOnly: boolean;
  shutdown: boolean;
  /** On a phone the prompt says Tap and iPhone; the laptop view keeps its own wording. */
  phone: boolean;
  onStart: () => void;
  /** Past the startup and sign-in, straight to the projects, for whoever is in a hurry. */
  onSkip: () => void;
}) {
  const device = phone ? "iPhone" : "Mac";
  return (
    <>
      <button className="os-boot-screen" onClick={onStart} disabled={busy} aria-label={shutdown ? `Power on this ${device}` : wakeOnly ? `Wake this ${device}` : `Start this ${device}`}>
        <div className="icon-[fa6-brands--apple] text-white -mt-4 size-20 sm:size-24" />
        {busy ? (
          <div className="os-boot-progress" aria-label={`Starting up ${Math.round(progress)} percent`}>
            <span style={{ width: `${progress}%` }} />
          </div>
        ) : phone ? (
          <span className="os-boot-prompt">Tap to {wakeOnly ? "wake" : "turn on"}</span>
        ) : shutdown ? (
          <span className="os-boot-prompt">Your Mac is shut down · Click to power on</span>
        ) : (
          <span className="os-boot-prompt">Click to {wakeOnly ? "wake up" : "boot"}</span>
        )}
      </button>
      {!busy && !wakeOnly && !shutdown && <button type="button" className="os-boot-skip" onClick={onSkip}>Skip to my projects</button>}
    </>
  );
}

function LoginScreen({ onLogin, onPower }: { onLogin: () => void; onPower: (action: PowerAction) => void }) {
  const now = useClock();
  const [showSignIn, setShowSignIn] = useState(false);
  const date = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <section className="os-login-screen" onClick={() => !showSignIn && setShowSignIn(true)}>
      <div className="os-login-clock">
        <time>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
        <p>{date}</p>
      </div>
      {showSignIn ? (
        <div className="os-login-user" onClick={(event) => event.stopPropagation()}>
          <div className="os-avatar">A</div>
          <h1>Adwaith</h1>
          <button className="os-glass-button" onClick={onLogin}>Sign In <span aria-hidden="true">↵</span></button>
          <p>Press Enter to continue</p>
          <input
            className="os-login-keyboard"
            aria-label="Press Enter to sign in"
            autoFocus
            onKeyDown={(event) => { if (event.key === "Enter") onLogin(); }}
          />
        </div>
      ) : (
        <button className="os-unlock-hint" onClick={(event) => { event.stopPropagation(); setShowSignIn(true); }}>Click anywhere to unlock</button>
      )}
      <div className="os-power-actions" onClick={(event) => event.stopPropagation()}>
        <button onClick={() => onPower("sleep")}><span>◐</span>Sleep</button>
        <button onClick={() => onPower("restart")}><span>↻</span>Restart</button>
        <button onClick={() => onPower("shutdown")}><span>⏻</span>Shut Down</button>
      </div>
    </section>
  );
}

/** Applies appearance, accent, wallpaper and Dock size from System Settings to the whole page. */
function SettingsEffects() {
  const { accent, wallpaper, dockSize } = useSettings();
  const dark = useIsDark();
  useEffect(() => {
    const root = document.documentElement;
    const paper = getWallpaper(wallpaper);
    root.dataset.theme = dark ? "dark" : "light";
    root.style.colorScheme = dark ? "dark" : "light";
    root.style.setProperty("--accent", accent);
    root.style.setProperty("--wallpaper", `url("${dark && paper.dark ? paper.dark : paper.light}")`);
    root.style.setProperty("--dock-icon-size", `${dockSize}px`);
  }, [accent, wallpaper, dockSize, dark]);
  return null;
}

export default function OsExperience() {
  return (
    <WindowManagerProvider>
      <Os />
    </WindowManagerProvider>
  );
}

function Os() {
  const wm = useWindowManager();
  const [screen, setScreen] = useState<Screen>("boot");
  /** True from sign-in until shut down / restart: locking or sleeping keeps every window open. */
  const [hasSession, setHasSession] = useState(false);
  const [bootBusy, setBootBusy] = useState(false);
  const [bootProgress, setBootProgress] = useState(0);
  const [wakeOnly, setWakeOnly] = useState(false);
  const [shutdown, setShutdown] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [spotlight, setSpotlight] = useState(false);
  const [launchpad, setLaunchpad] = useState(false);
  /** Siri, when she's open, and what she was asked by whatever opened her. */
  const [siri, setSiri] = useState<{ question: string } | null>(null);
  const toggleSiri = () => setSiri((open) => (open ? null : { question: "" }));
  const [panel, setPanel] = useState<"control" | "notifications" | "power" | null>(null);
  /** The phone's open apps, the one used last at the end, and the one on screen. The rest stay open behind it, as on iOS. */
  const [phoneApps, setPhoneApps] = useState<AppId[]>([]);
  const [phoneApp, setPhoneApp] = useState<AppId | null>(null);
  const [switcher, setSwitcher] = useState<{ from: SwitcherOrigin | null } | null>(null);
  const [showAbout, setShowAbout] = useState(false);
  /** Help → Keyboard Shortcuts, or Force Quit: small windows of the system's own. */
  const [dialog, setDialog] = useState<"shortcuts" | "force-quit" | null>(null);
  /** The brightness, for a moment after a key has changed it. */
  const [hud, setHud] = useState<{ value: number; id: number } | null>(null);
  /** Apps opened lately on the Mac, for the Apple menu. The last one is first. */
  const [recents, setRecents] = useState<AppId[]>([]);
  const [contextMenu, setContextMenu] = useState<{ show: boolean; x: number; y: number }>({ show: false, x: 0, y: 0 });
  const [notifications, setNotifications] = useState<DesktopNotification[]>([]);
  const [banner, setBanner] = useState<DesktopNotification | null>(null);

  /** Adds a notification to Notification Center. It arrives as a banner, unless it's `quiet` or Do Not Disturb is on. */
  const notify = useCallback((note: Omit<DesktopNotification, "createdAt">, quiet = false) => {
    const item = { ...note, createdAt: Date.now() };
    setNotifications((current) => [item, ...current.filter((other) => other.id !== item.id)].slice(0, 12));
    if (!quiet && !getSettings().focusMode) setBanner(item);
  }, []);

  /** What has been said already this visit: the welcome, and each app's introduction. */
  const said = useRef(new Set<string>());
  /** A welcome, once the desktop or Home Screen has settled after the first sign-in. */
  const greet = useCallback(() => {
    if (said.current.has("welcome")) return;
    said.current.add("welcome");
    const phone = window.matchMedia(PHONE).matches;
    if (phone) notify({ id: "island", appId: "music", title: "Dynamic Island", message: "Play a song or start a timer, then go Home: it carries on at the top of the screen. Tap it there for the controls.", icon: "/img/icons/music.png" }, true);
    window.setTimeout(() => notify({
      id: "welcome", appId: "finder", title: "Welcome", icon: "/img/icons/finder.png",
      message: `Hi, I’m Adwaith. Open ${phone ? "Portfolio" : "Finder"} to browse my projects, or Contact to get in touch.`,
    }), phone ? 1700 : 1100);
  }, [notify]);
  const settings = useSettings();
  const dark = useIsDark();
  // On a phone, Back closes Siri like anything else that's open (the other layers register themselves).
  usePhoneBack(isMobile && siri !== null, () => setSiri(null), BACK_LEVEL.overlay);
  // Back at the Home Screen (or Lock Screen) doesn't leave the site straight away: the Dynamic Island asks
  // for another Back first. Home catches Back again after the next tap, since a page may only start
  // catching it after one (see lib/phone-back.ts).
  const phoneOn = isMobile && screen !== "boot";
  const [homeCatchesBack, setHomeCatchesBack] = useState(true);
  usePhoneBack(phoneOn && homeCatchesBack, () => { setHomeCatchesBack(false); showIslandAlert({ kind: "exit" }, 2900); }, BACK_LEVEL.home);
  useEffect(() => {
    if (homeCatchesBack || !phoneOn) return;
    const rearm = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key === "Escape") return;
      setHomeCatchesBack(true);
      clearIslandAlert("exit");
    };
    window.addEventListener("pointerup", rearm, true);
    window.addEventListener("keydown", rearm, true);
    return () => {
      window.removeEventListener("pointerup", rearm, true);
      window.removeEventListener("keydown", rearm, true);
    };
  }, [homeCatchesBack, phoneOn]);
  const { brightness, nightShift } = settings;

  useEffect(() => {
    const media = window.matchMedia(PHONE);
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // "Skip startup" in System Settings: go straight to the desktop. Saved settings only exist in the browser, so check after mount.
  useEffect(() => {
    if (!getSettings().skipStartup) return;
    const frame = requestAnimationFrame(() => { setHasSession(true); setScreen("desktop"); greet(); });
    return () => cancelAnimationFrame(frame);
  }, [greet]);

  useEffect(() => {
    if (!bootBusy) return;
    const timer = window.setInterval(() => {
      setBootProgress((progress) => {
        if (progress >= 100) {
          window.clearInterval(timer);
          window.setTimeout(() => { setBootBusy(false); setBootProgress(0); setScreen("login"); setWakeOnly(false); }, 250);
          return 100;
        }
        return Math.min(100, progress + 3);
      });
    }, 28);
    return () => window.clearInterval(timer);
  }, [bootBusy]);

  const closeOverlays = () => {
    setSpotlight(false);
    setLaunchpad(false);
    setPanel(null);
    setSwitcher(null);
    wm.setMissionControl(false);
    setContextMenu((current) => ({ ...current, show: false }));
  };

  /** Brings an app to the screen on a phone, opening it if it isn't open yet. */
  const showPhoneApp = (id: AppId) => {
    setPhoneApps((open) => [...open.filter((item) => item !== id), id]);
    setPhoneApp(id);
  };
  const quitPhoneApp = (id: AppId) => {
    setPhoneApps((open) => open.filter((item) => item !== id));
    dropPicture(id);
    if (id === "music") stopMusic();
  };

  const launch = (appId: AppId) => {
    closeOverlays();
    if (appId === "launchpad") { setLaunchpad(true); return; }
    if (appId === "siri") { setSiri({ question: "" }); return; }
    // Mission Control shows the windows, which a phone doesn't have.
    if (appId === "mission-control") { if (!isMobile) wm.setMissionControl(true); return; }
    if (appId === "trash") { requestPlace("finder", "trash"); launch("finder"); return; }
    const app = getApp(appId);
    if (!app || app.system) return;
    if (!isMobile) setRecents((apps) => [app.id, ...apps.filter((id) => id !== app.id)].slice(0, 8));
    // GitHub and LinkedIn are links, not windows.
    if (app.url) { window.open(app.url, "_blank", "noopener,noreferrer"); return; }
    if (isMobile) { showPhoneApp(app.id); return; }
    wm.openApp(appId);
    // An app introduces itself once.
    const message = LAUNCH_MESSAGES[app.id];
    if (!message || said.current.has(app.id)) return;
    said.current.add(app.id);
    notify({ id: `app-${app.id}`, appId: app.id, title: app.name, message, icon: app.icon });
  };

  /** Quits an app on the Mac: every window of it, on whichever desktop, and the song if it's Music. */
  const quitApp = (id: AppId) => {
    wm.windows.filter((item) => item.appId === id).forEach((item) => wm.closeWindow(item.id));
    if (id === "music") stopMusic();
  };
  /** Finder never quits: it closes its windows and starts again. */
  const forceQuit = (id: AppId) => {
    quitApp(id);
    if (id === "finder") window.setTimeout(() => wm.openApp("finder"), 420);
  };

  /** Carries out what was chosen in Spotlight. */
  const choose = (result: SearchResult) => {
    result.run?.();
    if (result.open) launch(result.open);
    else {
      closeOverlays();
      if (result.ask) setSiri({ question: result.ask });
    }
  };

  // Global keyboard shortcuts. Window shortcuts use ⌥ (Alt), since the browser keeps ⌘W / Ctrl+W for itself.
  useEffect(() => {
    if (screen !== "desktop") return;
    const keydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.code === "Space") { event.preventDefault(); setSpotlight(true); }
      if (event.key === "Escape") { setSpotlight(false); setLaunchpad(false); setPanel(null); wm.setMissionControl(false); }
      // (On a Mac, ⌥⌘⎋ opens the real one instead, so ⌃⌥⎋ works too.)
      if (!isMobile && event.key === "Escape" && event.altKey && (event.metaKey || event.ctrlKey)) { event.preventDefault(); setDialog("force-quit"); }
      if (event.key === "F4") { event.preventDefault(); setLaunchpad((open) => !open); }
      // F3, or Ctrl+↑ (but not while typing, where it moves the cursor): Mission Control.
      const typing = event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable='true']");
      if (event.key === "F3" || (event.key === "ArrowUp" && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !typing)) {
        event.preventDefault();
        setSpotlight(false); setLaunchpad(false); setPanel(null);
        wm.setMissionControl(!wm.missionControl);
      }
      // Ctrl+← / Ctrl+→ (not while typing, where they move the cursor a word): the desktop before or after this one.
      // On a Mac the system keeps these for its own desktops, so the Window menu and Mission Control do it too.
      if (!isMobile && !typing && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        setSpotlight(false); setLaunchpad(false); setPanel(null);
        wm.switchDesktop(wm.desktop + (event.key === "ArrowRight" ? 1 : -1));
      }
      if (event.altKey && event.code === "Space") { event.preventDefault(); toggleSiri(); }
      if (event.key === "F11") {
        event.preventDefault();
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.();
      }
      if (event.key === "F1" || event.key === "F2") {
        event.preventDefault();
        const value = Math.min(100, Math.max(20, getSettings().brightness + (event.key === "F1" ? -10 : 10)));
        updateSettings({ brightness: value });
        if (!isMobile) setHud((current) => ({ value: (value - 20) / 80, id: (current?.id ?? 0) + 1 }));
      }
      // ⌃⌥ with an arrow, F or C: tile the window in front, fill the screen with it, or centre it.
      // (AltGr, which types letters like ć on some keyboards, can look like the same two keys.)
      if (!isMobile && event.ctrlKey && event.altKey && !event.metaKey && !event.getModifierState("AltGraph") && wm.focusedWindow) {
        const { id, maximized } = wm.focusedWindow;
        const tile = TILE_KEYS[event.key];
        if (tile) { event.preventDefault(); wm.tileWindow(id, tile); }
        if (event.code === "KeyF") { event.preventDefault(); if (!maximized) wm.toggleMaximize(id); }
        if (event.code === "KeyC") { event.preventDefault(); wm.centerWindow(id); }
      }
      if (event.altKey && !event.metaKey && !event.ctrlKey) {
        const focused = wm.focusedWindow;
        if (event.code === "KeyW" && focused) { event.preventDefault(); wm.closeWindow(focused.id); }
        if (event.code === "KeyM" && focused) { event.preventDefault(); wm.minimizeWindow(focused.id); }
        if (event.code === "Backquote") {
          // Cycle: bring the bottom-most visible window to the front (of this desktop: the others are out of sight).
          const next = wm.windows.find((item) => item.desktop === wm.desktop && !item.minimized && item.id !== focused?.id);
          if (next) { event.preventDefault(); wm.focusWindow(next.id); }
        }
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [screen, wm, isMobile]);

  const beginBoot = () => {
    if (wakeOnly) { setScreen("login"); setWakeOnly(false); return; }
    if (bootBusy) return;
    setShutdown(false);
    setBootProgress(0);
    setBootBusy(true);
  };

  const power = (action: PowerAction) => {
    setSiri(null);
    setBanner(null);
    setDialog(null);
    closeOverlays();
    setTorch(false);
    if (action === "sleep") pauseMusic();
    else stopMusic();
    if (action === "sleep") { setShutdown(false); setWakeOnly(true); setBootBusy(false); setScreen("boot"); return; }
    // Shut down and restart end the session: every app quits.
    wm.closeAll();
    phoneApps.forEach(dropPicture);
    setPhoneApps([]);
    setPhoneApp(null);
    setHasSession(false);
    if (action === "shutdown") { setShutdown(true); setWakeOnly(false); setBootBusy(false); setScreen("boot"); }
    else { setShutdown(false); setWakeOnly(false); setScreen("boot"); setBootProgress(0); setBootBusy(true); }
  };

  const login = () => { setHasSession(true); setScreen("desktop"); greet(); };
  const lock = () => { closeOverlays(); setSiri(null); setBanner(null); setDialog(null); setScreen("login"); };

  /** Carries out what Siri was asked to do. */
  const runSiriAction = (action: SiriAction) => {
    switch (action.type) {
      case "open-app": {
        const app = getApp(action.appId);
        if (!app) return;
        if (app.id === "mission-control") { setSiri(null); if (!isMobile) wm.setMissionControl(true); return; }
        if (app.url) { window.open(app.url, "_blank", "noopener,noreferrer"); return; }
        if (isMobile) { setSiri(null); launch(app.id); return; }
        wm.openApp(action.appId);
        return;
      }
      case "settings": updateSettings(action.patch); return;
      case "desktop":
        // Siri closes first, so the desktops are seen sliding past rather than behind her panel.
        if (isMobile) return;
        setSiri(null);
        if (action.op === "new") wm.addDesktop(true);
        else wm.switchDesktop(action.to - 1);
        return;
      case "music":
        if (action.op === "play") resumeMusic();
        else if (action.op === "pause") pauseMusic();
        else if (getMusic().track) stepTrack(action.op === "next" ? 1 : -1);
        return;
      case "play-video": {
        // The player picks the request up when it opens (or right away if it's already open). Siri closes first,
        // because its backdrop would sit on top of the player.
        requestVideo(action.videoId, { at: action.at, autoplay: action.autoplay });
        setSiri(null);
        if (isMobile) launch("player");
        else wm.openApp("player");
        return;
      }
      case "open-url":
        // Email and phone links hand over to the mail or phone app; web links open in a new tab.
        if (/^(mailto|tel):/.test(action.url)) window.location.href = action.url;
        else window.open(action.url, "_blank", "noopener,noreferrer");
        return;
      case "lock": lock(); return;
      case "timer":
        if (action.op === "start") startTimer(action.ms);
        else if (action.op === "pause") pauseTimer();
        else if (action.op === "resume") resumeTimer();
        else cancelTimer();
        return;
      case "alarm":
        if (action.op === "add") saveAlarm({ ...newAlarm(), hour: action.hour, minute: action.minute, label: action.label, days: action.days, enabled: true });
        else action.ids.forEach((id) => toggleAlarm(id, false));
        return;
      case "stopwatch":
        ({ start: startStopwatch, stop: stopStopwatch, lap: lapStopwatch, reset: resetStopwatch })[action.op]();
        return;
      case "calendar":
        if (action.op === "remove") { deleteEvent(action.id); return; }
        saveEvent(action.event);
        // An event on a calendar that's switched off would be added out of sight.
        if (getCalendarState().hidden.includes(action.event.calendar)) setCalendarShown(action.event.calendar, true);
        return;
    }
  };

  /** An alarm or timer went off: keep a record in Notification Center. (It has an alert of its own, so no banner.) */
  const onRing = useCallback((ringing: Ringing) => {
    notify({ id: `clock-${Date.now()}`, appId: "clock", title: ringing.title, message: ringing.kind === "timer" ? "Your timer has finished." : `Alarm for ${ringing.subtitle}`, icon: "/img/icons/clock.png" }, true);
  }, [notify]);

  const frontApp = getApp(wm.focusedWindow?.appId ?? "finder")!;

  return (
    <>
      <SettingsEffects />
      {hasSession && (
        <div
          className="os-desktop-shell"
          onPointerDown={(event) => {
            // Clicking empty wallpaper (or the welcome text on it) unfocuses every window, like clicking the macOS desktop.
            const target = event.target as HTMLElement;
            if (target === event.currentTarget || target.classList.contains("os-wallpaper") || target.closest(".desktop-welcome")) wm.blur();
          }}
          onContextMenu={(event) => { if (isMobile) return; event.preventDefault(); setContextMenu({ show: true, x: event.clientX, y: event.clientY }); }}
        >
          <div className="os-wallpaper" style={{ filter: `brightness(${brightness}%)` }} />
          {nightShift && <div className="os-night-shift" aria-hidden="true" />}
          <Siri show={siri !== null} question={siri?.question} onClose={() => setSiri(null)} onAction={runSiriAction} />
          <ClockService showAlert={!isMobile} onRing={onRing} />
          {isMobile ? (
            <>
              {/* The Home Screen stays underneath an open app, so the app can shrink back onto its icon. */}
              <PhoneHome hidden={phoneApp !== null || switcher !== null} onOpen={(id) => launch(id)} onSearch={() => setSpotlight(true)} onSwitcher={() => setSwitcher({ from: null })} />
              {/* Every open app keeps its place while another one is on screen: what you typed, how far you scrolled. In
                  an order that never changes, since moving an app's elements would reload the pages embedded in them. */}
              {[...phoneApps].sort().map((id) => {
                const app = getApp(id);
                return app && (
                  <Activity key={id} mode={phoneApp === id ? "visible" : "hidden"}>
                    <MobileWindow
                      app={app}
                      tone={phoneTone(id, dark)}
                      onClose={() => setPhoneApp((current) => (current === id ? null : current))}
                      onOpenApp={(next) => launch(next)}
                      onSwitcher={(box) => { closeOverlays(); setPhoneApp(null); setSwitcher({ from: { app: id, box } }); }}
                    >
                      {createElement(getAppComponent(id))}
                    </MobileWindow>
                  </Activity>
                );
              })}
              {switcher && <PhoneSwitcher apps={phoneApps} from={switcher.from} onOpen={(id) => launch(id)} onQuit={quitPhoneApp} onClose={() => setSwitcher(null)} />}
              {!switcher && <PhoneStatusBar tone={phoneTone(phoneApp, dark)} onNotifications={() => setPanel("notifications")} onControl={() => setPanel("control")} />}
              {spotlight && <PhoneSearch onClose={() => setSpotlight(false)} onOpen={(id) => launch(id)} onChoose={choose} />}
              {panel === "control" && <PhoneControlCenter onClose={() => setPanel(null)} onOpenApp={(id) => launch(id)} onPower={() => setPanel("power")} />}
              {panel === "power" && <PhonePower onClose={() => setPanel(null)} onPowerOff={() => power("shutdown")} />}
              {panel === "notifications" && (
                <PhoneNotificationCenter
                  notifications={notifications}
                  onClose={() => setPanel(null)}
                  onOpenApp={(id) => launch(id)}
                  onClear={() => setNotifications([])}
                  onDismiss={(ids) => setNotifications((current) => current.filter((item) => !ids.includes(item.id)))}
                />
              )}
            </>
          ) : (
            <>
              <TopBar
                app={frontApp} recents={recents} onClearRecents={() => setRecents([])}
                wifiEnabled={settings.wifi} toggleWifi={() => updateSettings({ wifi: !settings.wifi })}
                onOpenSpotlight={() => setSpotlight(true)} onOpenSiri={toggleSiri} onOpenNotifications={() => setPanel("notifications")}
                onOpenAbout={() => setShowAbout(true)} onOpenShortcuts={() => setDialog("shortcuts")} onOpenApp={(id) => launch(id)} onQuitApp={quitApp}
                onPower={power} onLock={lock} onForceQuit={() => setDialog("force-quit")}
              />
              <DesktopWelcome />
              {settings.showWidgets && <DesktopWidgets onOpenApp={(id) => launch(id)} />}
              {settings.showDesktopIcons && <DesktopIcons apps={DESKTOP_APPS} onOpen={(id) => launch(id as AppId)} onPlay={(videoId) => { requestVideo(videoId); launch("player"); }} />}
              <DesktopMarquee />
              <WindowLayer />
              <Dock onLaunch={launch} onQuit={quitApp} />
              {panel === "notifications" && <NotificationCenter show notifications={notifications} onClose={() => setPanel(null)} onClear={() => setNotifications([])} onDismiss={(ids) => setNotifications((current) => current.filter((item) => !ids.includes(item.id)))} onOpenApp={(id) => launch(id as AppId)} />}
              <AboutThisMacModal show={showAbout} onClose={() => setShowAbout(false)} />
              {spotlight && <Spotlight onClose={() => setSpotlight(false)} onChoose={choose} />}
              {dialog === "shortcuts" && <ShortcutsSheet onClose={() => setDialog(null)} />}
              {dialog === "force-quit" && <ForceQuit onQuit={forceQuit} onClose={() => setDialog(null)} />}
              {hud && <LevelHud key={hud.id} value={hud.value} onDone={() => setHud(null)} />}
              {launchpad && <Launchpad apps={LAUNCHABLE_APPS} onClose={() => setLaunchpad(false)} onOpen={(app) => launch(app.id)} />}
              <ContextMenu x={contextMenu.x} y={contextMenu.y} show={contextMenu.show} onClose={() => setContextMenu((current) => ({ ...current, show: false }))} onOpenApp={(id) => launch(id)} onAbout={() => setShowAbout(true)} />
            </>
          )}
          {banner && screen === "desktop" && panel !== "notifications" && (
            <NotificationBanner
              key={`${banner.id}-${banner.createdAt}`}
              item={banner}
              phone={isMobile}
              onOpen={(card) => {
                if (!banner.appId) return;
                if (isMobile) growFrom(banner.appId as AppId, card);
                launch(banner.appId as AppId);
              }}
              onDone={() => setBanner((current) => (current === banner ? null : current))}
            />
          )}
        </div>
      )}
      {screen === "boot" && <BootScreen busy={bootBusy} progress={bootProgress} wakeOnly={wakeOnly} shutdown={shutdown} phone={isMobile} onStart={beginBoot} onSkip={() => { login(); launch("app-store"); }} />}
      {screen === "login" && !isMobile && <LoginScreen onLogin={login} onPower={power} />}
      {/* The phone's Lock Screen slides up over the Home Screen, which starts rendering as it begins to move. */}
      {screen === "login" && isMobile && <PhoneLockScreen onReveal={() => { setHasSession(true); showIslandAlert({ kind: "face-id" }, 1350); }} onUnlock={(appId) => { login(); if (appId) launch(appId); }} />}
      {phoneOn && (
        <>
          <TorchGlow />
          <PhoneIsland locked={screen === "login"} covered={panel === "notifications"} openApp={phoneApp} onOpenApp={(id) => launch(id)} />
        </>
      )}
    </>
  );
}
