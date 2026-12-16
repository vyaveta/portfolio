"use client";

import { createElement, useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import Dock from "@/components/dock";
import AboutThisMacModal from "@/components/about-this-mac-modal";
import DesktopIcons from "@/components/desktop-icons";
import Launchpad from "@/components/launchpad";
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
import { PhoneHome, PhoneIslandAlert, PhoneLockScreen, PhoneSearch, PhoneStatusBar, phoneTone } from "@/components/phone";
import { PhoneControlCenter, PhoneNotificationCenter } from "@/components/phone-panels";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { requestVideo } from "@/lib/player";
import { getSettings, getWallpaper, updateSettings, useIsDark, useSettings } from "@/lib/settings";
import { DESKTOP_APPS, LAUNCHABLE_APPS, getApp, type AppDefinition, type AppId } from "@/constants/apps";

type Screen = "boot" | "login" | "desktop";
type PowerAction = "sleep" | "restart" | "shutdown";

/** Notification shown when an app opens. */
const LAUNCH_MESSAGES: Partial<Record<AppId, string>> = {
  finder: "Browse my projects, résumé and files.",
  safari: "Read my latest articles.",
  photos: "A look at some of my work.",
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
}: {
  busy: boolean;
  progress: number;
  wakeOnly: boolean;
  shutdown: boolean;
  /** On a phone the prompt says Tap and iPhone; the laptop view keeps its own wording. */
  phone: boolean;
  onStart: () => void;
}) {
  const device = phone ? "iPhone" : "Mac";
  return (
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
  const [siri, setSiri] = useState(false);
  const [panel, setPanel] = useState<"control" | "notifications" | null>(null);
  const [mobileApp, setMobileApp] = useState<AppDefinition | null>(null);
  const [showAbout, setShowAbout] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ show: boolean; x: number; y: number }>({ show: false, x: 0, y: 0 });
  const [notifications, setNotifications] = useState<DesktopNotification[]>([]);
  /** A greeting in Notification Center once per session, added at sign-in (not during the server render). */
  const greet = () => setNotifications((current) => current.some((item) => item.id === "welcome") ? current : [
    { id: "welcome", appId: "finder", title: "Welcome", message: "Hi, I'm Adwaith. Open Finder to browse my projects, or Contact to get in touch.", icon: "/img/icons/finder.png", createdAt: Date.now() },
    ...current,
  ]);
  const settings = useSettings();
  const dark = useIsDark();
  // On a phone, Back closes Siri like anything else that's open (the other layers register themselves).
  usePhoneBack(isMobile && siri, () => setSiri(false), BACK_LEVEL.overlay);
  // Back at the Home Screen (or Lock Screen) doesn't leave the site straight away: the Dynamic Island asks
  // for another Back first. Home catches Back again after the next tap, since a page may only start
  // catching it after one (see lib/phone-back.ts).
  const phoneOn = isMobile && screen !== "boot";
  const [homeCatchesBack, setHomeCatchesBack] = useState(true);
  const [exitHint, setExitHint] = useState(0);
  usePhoneBack(phoneOn && homeCatchesBack, () => { setHomeCatchesBack(false); setExitHint(Date.now()); }, BACK_LEVEL.home);
  useEffect(() => {
    if (homeCatchesBack || !phoneOn) return;
    const rearm = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key === "Escape") return;
      setHomeCatchesBack(true);
      setExitHint(0);
    };
    window.addEventListener("pointerup", rearm, true);
    window.addEventListener("keydown", rearm, true);
    return () => {
      window.removeEventListener("pointerup", rearm, true);
      window.removeEventListener("keydown", rearm, true);
    };
  }, [homeCatchesBack, phoneOn]);
  const { brightness, focusMode, nightShift } = settings;
  const setBrightness = (value: number) => updateSettings({ brightness: value });

  useEffect(() => {
    const media = window.matchMedia("(max-width: 700px)");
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
  }, []);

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
    wm.setMissionControl(false);
    setContextMenu((current) => ({ ...current, show: false }));
  };

  const launch = (appId: AppId) => {
    closeOverlays();
    if (appId === "launchpad") { setLaunchpad(true); return; }
    if (appId === "siri") { setSiri(true); return; }
    // Mission Control shows the windows, which a phone doesn't have.
    if (appId === "mission-control") { if (!isMobile) wm.setMissionControl(true); return; }
    const app = getApp(appId);
    if (!app || app.system) return;
    // GitHub and LinkedIn are links, not windows.
    if (app.url) { window.open(app.url, "_blank", "noopener,noreferrer"); return; }
    if (isMobile) { setMobileApp(app); return; }
    const fresh = wm.openApp(appId);
    if (fresh && !focusMode) {
      const notification = { id: `${Date.now()}-${app.id}`, appId: app.id, title: app.name, message: LAUNCH_MESSAGES[app.id] ?? `${app.name} is open.`, icon: app.icon, createdAt: Date.now() };
      setNotifications((current) => [notification, ...current].slice(0, 12));
    }
  };

  // Global keyboard shortcuts. Window shortcuts use ⌥ (Alt), since the browser keeps ⌘W / Ctrl+W for itself.
  useEffect(() => {
    if (screen !== "desktop") return;
    const keydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.code === "Space") { event.preventDefault(); setSpotlight(true); }
      if (event.key === "Escape") { setSpotlight(false); setLaunchpad(false); setPanel(null); wm.setMissionControl(false); }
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
      if (event.altKey && event.code === "Space") { event.preventDefault(); setSiri((open) => !open); }
      if (event.key === "F11") {
        event.preventDefault();
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.();
      }
      if (event.key === "F1") setBrightness(Math.max(20, getSettings().brightness - 10));
      if (event.key === "F2") setBrightness(Math.min(100, getSettings().brightness + 10));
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
    setSiri(false);
    closeOverlays();
    if (action === "sleep") { setShutdown(false); setWakeOnly(true); setBootBusy(false); setScreen("boot"); return; }
    // Shut down and restart end the session: every app quits.
    wm.closeAll();
    setMobileApp(null);
    setHasSession(false);
    if (action === "shutdown") { setShutdown(true); setWakeOnly(false); setBootBusy(false); setScreen("boot"); }
    else { setShutdown(false); setWakeOnly(false); setScreen("boot"); setBootProgress(0); setBootBusy(true); }
  };

  const login = () => { setHasSession(true); setScreen("desktop"); greet(); };
  const lock = () => { closeOverlays(); setSiri(false); setScreen("login"); };

  /** Carries out what Siri was asked to do. */
  const runSiriAction = (action: SiriAction) => {
    switch (action.type) {
      case "open-app": {
        const app = getApp(action.appId);
        if (!app) return;
        if (app.id === "mission-control") { setSiri(false); if (!isMobile) wm.setMissionControl(true); return; }
        if (app.url) { window.open(app.url, "_blank", "noopener,noreferrer"); return; }
        if (isMobile) { setSiri(false); setMobileApp(app); return; }
        wm.openApp(action.appId);
        return;
      }
      case "settings": updateSettings(action.patch); return;
      case "desktop":
        // Siri closes first, so the desktops are seen sliding past rather than behind her panel.
        if (isMobile) return;
        setSiri(false);
        if (action.op === "new") wm.addDesktop(true);
        else wm.switchDesktop(action.to - 1);
        return;
      case "play-video": {
        // The player picks the request up when it opens (or right away if it's already open). Siri closes first,
        // because its backdrop would sit on top of the player.
        requestVideo(action.videoId, { at: action.at, autoplay: action.autoplay });
        setSiri(false);
        const player = getApp("player");
        if (isMobile && player) setMobileApp(player);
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

  /** An alarm or timer went off: keep a record in Notification Center. */
  const onRing = useCallback((ringing: Ringing) => {
    const notification = { id: `${Date.now()}-clock`, appId: "clock", title: ringing.title, message: ringing.kind === "timer" ? "Your timer has finished." : `Alarm for ${ringing.subtitle}`, icon: "/img/icons/clock.png", createdAt: Date.now() };
    setNotifications((current) => [notification, ...current].slice(0, 12));
  }, []);

  const focusedApp = wm.focusedWindow ? getApp(wm.focusedWindow.appId) : null;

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
          <Siri show={siri} onClose={() => setSiri(false)} onAction={runSiriAction} />
          <ClockService onRing={onRing} />
          {isMobile ? (
            <>
              {/* The Home Screen stays underneath an open app, so the app can shrink back onto its icon. */}
              <PhoneHome hidden={Boolean(mobileApp)} onOpen={(id) => launch(id)} onSearch={() => setSpotlight(true)} />
              {mobileApp && (
                <MobileWindow key={mobileApp.id} app={mobileApp} tone={phoneTone(mobileApp.id, dark)} onClose={() => setMobileApp(null)} onOpenApp={(id) => launch(id)}>
                  {createElement(getAppComponent(mobileApp.id))}
                </MobileWindow>
              )}
              <PhoneStatusBar tone={phoneTone(mobileApp?.id ?? null, dark)} onNotifications={() => setPanel("notifications")} onControl={() => setPanel("control")} />
              {spotlight && <PhoneSearch onClose={() => setSpotlight(false)} onOpen={(id) => launch(id)} />}
              {panel === "control" && <PhoneControlCenter onClose={() => setPanel(null)} onOpenApp={(id) => launch(id)} />}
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
                title={focusedApp?.name ?? "Finder"}
                wifiEnabled={settings.wifi} toggleWifi={() => updateSettings({ wifi: !settings.wifi })}
                onOpenSpotlight={() => setSpotlight(true)} onOpenSiri={() => setSiri((open) => !open)} onOpenNotifications={() => setPanel("notifications")}
                onOpenAbout={() => setShowAbout(true)} onOpenApp={(id) => launch(id as AppId)}
                onPower={power} onLock={lock}
                onForceQuit={() => { if (wm.focusedWindow) wm.closeWindow(wm.focusedWindow.id); }}
              />
              <DesktopWelcome />
              {settings.showWidgets && <DesktopWidgets onOpenApp={(id) => launch(id)} />}
              {settings.showDesktopIcons && <DesktopIcons apps={DESKTOP_APPS} onOpen={(id) => launch(id as AppId)} onPlay={(videoId) => { requestVideo(videoId); launch("player"); }} />}
              <WindowLayer />
              <Dock onLaunch={launch} />
              {panel === "notifications" && <NotificationCenter show notifications={notifications} onClose={() => setPanel(null)} onClear={() => setNotifications([])} onDismiss={(ids) => setNotifications((current) => current.filter((item) => !ids.includes(item.id)))} onOpenApp={(id) => launch(id as AppId)} />}
              <AboutThisMacModal show={showAbout} onClose={() => setShowAbout(false)} />
              <Spotlight show={spotlight} apps={LAUNCHABLE_APPS} onClose={() => setSpotlight(false)} onOpen={(app) => launch(app.id)} />
              {launchpad && <Launchpad apps={LAUNCHABLE_APPS} onClose={() => setLaunchpad(false)} onOpen={(app) => launch(app.id)} />}
              <ContextMenu x={contextMenu.x} y={contextMenu.y} show={contextMenu.show} onClose={() => setContextMenu((current) => ({ ...current, show: false }))} onOpenApp={(id) => launch(id as AppId)} />
            </>
          )}
        </div>
      )}
      {screen === "boot" && <BootScreen busy={bootBusy} progress={bootProgress} wakeOnly={wakeOnly} shutdown={shutdown} phone={isMobile} onStart={beginBoot} />}
      {screen === "login" && !isMobile && <LoginScreen onLogin={login} onPower={power} />}
      {/* The phone's Lock Screen slides up over the Home Screen, which starts rendering as it begins to move. */}
      {screen === "login" && isMobile && <PhoneLockScreen onReveal={() => setHasSession(true)} onUnlock={(appId) => { login(); if (appId) launch(appId); }} />}
      {phoneOn && exitHint > 0 && (
        <PhoneIslandAlert key={exitHint} icon={<ArrowLeft size={16} strokeWidth={2.8} />} text="Go back again to exit" onDone={() => setExitHint(0)} />
      )}
    </>
  );
}
