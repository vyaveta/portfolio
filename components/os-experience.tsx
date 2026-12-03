"use client";

import { createElement, useCallback, useEffect, useState, type TouchEvent } from "react";
import { BatteryFull, Bluetooth, Volume2, Wifi, X } from "lucide-react";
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
import type { SiriAction } from "@/lib/siri";
import DesktopWidgets from "@/components/widgets/desktop-widgets";
import BatteryWidget from "@/components/widgets/battery-widget";
import { useClock } from "@/components/widgets/use-clock";
import TopBar from "@/components/menus/TopBar";
import ContextMenu from "@/components/menus/ContextMenu";
import { WindowManagerProvider, useWindowManager } from "@/components/window-manager/store";
import WindowLayer, { getAppComponent } from "@/components/window-manager/window-layer";
import { MobileWindow } from "@/components/window-manager/window";
import { getSettings, getWallpaper, updateSettings, useIsDark, useSettings } from "@/lib/settings";
import { DESKTOP_APPS, LAUNCHABLE_APPS, getApp, type AppDefinition, type AppId } from "@/constants/apps";

type Screen = "boot" | "login" | "desktop";
type PowerAction = "sleep" | "restart" | "shutdown";

const MOBILE_DOCK: AppId[] = ["finder", "safari", "spotify", "contact"];

/** Notification shown when an app opens. */
const LAUNCH_MESSAGES: Partial<Record<AppId, string>> = {
  finder: "Browse my projects, résumé and files.",
  safari: "Read my latest articles.",
  photos: "A look at some of my work.",
  contact: "Say hello, I usually reply within a day.",
  terminal: "Type `help` to see what I work with.",
  spotify: "What I listen to while coding.",
  notes: "Ideas, learning notes and plans.",
  calculator: "Ready for some quick maths.",
  clock: "Alarms, timers and a stopwatch. Alarms ring even with Clock closed.",
  "system-settings": "Change the wallpaper, appearance and Dock.",
};

function BootScreen({
  busy,
  progress,
  wakeOnly,
  shutdown,
  onStart,
}: {
  busy: boolean;
  progress: number;
  wakeOnly: boolean;
  shutdown: boolean;
  onStart: () => void;
}) {
  return (
    <button className="os-boot-screen" onClick={onStart} disabled={busy} aria-label={shutdown ? "Power on this Mac" : wakeOnly ? "Wake this Mac" : "Start this Mac"}>
      <div className="icon-[fa6-brands--apple] text-white -mt-4 size-20 sm:size-24" />
      {busy ? (
        <div className="os-boot-progress" aria-label={`Starting up ${Math.round(progress)} percent`}>
          <span style={{ width: `${progress}%` }} />
        </div>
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

function ControlCenter({
  onClose,
  brightness,
  setBrightness,
  volume,
  setVolume,
}: {
  onClose: () => void;
  brightness: number;
  setBrightness: (value: number) => void;
  volume: number;
  setVolume: (value: number) => void;
}) {
  return (
    <aside className="os-utility-panel control" aria-label="Control Center">
      <header>
        <strong>Control Center</strong>
        <button onClick={onClose} aria-label="Close panel"><X size={16} /></button>
      </header>
      <div className="os-toggle-grid">
        <div><Wifi /><span>Wi-Fi</span><small>Connected</small></div>
        <div><Bluetooth /><span>Bluetooth</span><small>On</small></div>
      </div>
      <label className="os-slider"><span>Display</span><input type="range" min="20" max="100" value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} /></label>
      <label className="os-slider"><span><Volume2 size={16} /> Sound</span><input type="range" min="0" max="100" value={volume} onChange={(event) => setVolume(Number(event.target.value))} /></label>
      <BatteryWidget compact />
    </aside>
  );
}

function MobileHome({ openApp, openControl, openNotifications }: {
  openApp: (app: AppDefinition) => void;
  openControl: () => void;
  openNotifications: () => void;
}) {
  const now = useClock();
  const touchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    if (touch.clientY < 60) {
      event.currentTarget.dataset.startY = String(touch.clientY);
      event.currentTarget.dataset.startX = String(touch.clientX);
    }
  };
  const touchEnd = (event: TouchEvent<HTMLElement>) => {
    const startY = Number(event.currentTarget.dataset.startY);
    const startX = Number(event.currentTarget.dataset.startX);
    const endY = event.changedTouches[0]?.clientY ?? startY;
    if (startY < 60 && endY - startY > 35) {
      if (startX < window.innerWidth / 2) openNotifications();
      else openControl();
    }
    delete event.currentTarget.dataset.startY;
    delete event.currentTarget.dataset.startX;
  };
  const dockApps = MOBILE_DOCK.map(getApp).filter((app): app is AppDefinition => Boolean(app));
  return (
    <section className="os-mobile-home" onTouchStart={touchStart} onTouchEnd={touchEnd}>
      <header className="os-mobile-status">
        <button onClick={openNotifications}>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</button>
        <button onClick={openControl} aria-label="Open Control Center"><Wifi size={14} /><BatteryFull size={17} /></button>
      </header>
      <div className="os-mobile-date"><strong>{now.toLocaleDateString(undefined, { weekday: "long" })}</strong><span>{now.toLocaleDateString(undefined, { month: "long", day: "numeric" })}</span></div>
      <div className="os-mobile-grid">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {LAUNCHABLE_APPS.map((app) => <button key={app.id} onClick={() => openApp(app)}><img src={app.icon} alt="" /><span>{app.desktopLabel ?? app.name}</span></button>)}
      </div>
      <div className="os-mobile-dock">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {dockApps.map((app) => <button key={app.id} onClick={() => openApp(app)} aria-label={app.name}><img src={app.icon} alt="" /></button>)}
      </div>
      <div className="os-mobile-home-indicator" />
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
  const { brightness, volume, focusMode, nightShift } = settings;
  const setBrightness = (value: number) => updateSettings({ brightness: value });
  const setVolume = (value: number) => updateSettings({ volume: value });
  const toggleFocus = () => updateSettings({ focusMode: !getSettings().focusMode });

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
    setContextMenu((current) => ({ ...current, show: false }));
  };

  const launch = (appId: AppId) => {
    closeOverlays();
    if (appId === "launchpad") { setLaunchpad(true); return; }
    if (appId === "siri") { setSiri(true); return; }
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
      if (event.key === "Escape") { setSpotlight(false); setLaunchpad(false); setPanel(null); }
      if (event.key === "F4") { event.preventDefault(); setLaunchpad((open) => !open); }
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
          // Cycle: bring the bottom-most visible window to the front.
          const next = wm.windows.find((item) => !item.minimized && item.id !== focused?.id);
          if (next) { event.preventDefault(); wm.focusWindow(next.id); }
        }
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [screen, wm]);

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
        if (app.url) { window.open(app.url, "_blank", "noopener,noreferrer"); return; }
        if (isMobile) { setSiri(false); setMobileApp(app); return; }
        wm.openApp(action.appId);
        return;
      }
      case "settings": updateSettings(action.patch); return;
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
            // Clicking empty wallpaper unfocuses every window, like clicking the macOS desktop.
            const target = event.target as HTMLElement;
            if (target === event.currentTarget || target.classList.contains("os-wallpaper")) wm.blur();
          }}
          onContextMenu={(event) => { if (isMobile) return; event.preventDefault(); setContextMenu({ show: true, x: event.clientX, y: event.clientY }); }}
        >
          <div className="os-wallpaper" style={{ filter: `brightness(${brightness}%)` }} />
          {nightShift && <div className="os-night-shift" aria-hidden="true" />}
          <Siri show={siri} onClose={() => setSiri(false)} onAction={runSiriAction} />
          <ClockService onRing={onRing} />
          {isMobile ? (
            <>
              {!mobileApp && <MobileHome openApp={(app) => launch(app.id)} openControl={() => setPanel("control")} openNotifications={() => setPanel("notifications")} />}
              {mobileApp && (
                <MobileWindow app={mobileApp} onClose={() => setMobileApp(null)}>
                  {createElement(getAppComponent(mobileApp.id))}
                </MobileWindow>
              )}
              {panel === "control" && <ControlCenter onClose={() => setPanel(null)} brightness={brightness} setBrightness={setBrightness} volume={volume} setVolume={setVolume} />}
              {panel === "notifications" && <NotificationCenter show notifications={notifications} onClose={() => setPanel(null)} onClear={() => setNotifications([])} onDismiss={(ids) => setNotifications((current) => current.filter((item) => !ids.includes(item.id)))} onOpenApp={(id) => launch(id as AppId)} />}
            </>
          ) : (
            <>
              <TopBar
                title={focusedApp?.name ?? "Finder"}
                brightness={brightness} setBrightness={setBrightness}
                volume={volume} setVolume={setVolume}
                wifiEnabled={settings.wifi} toggleWifi={() => updateSettings({ wifi: !settings.wifi })}
                bluetoothEnabled={settings.bluetooth} toggleBluetooth={() => updateSettings({ bluetooth: !settings.bluetooth })}
                airdropEnabled={settings.airdrop} toggleAirdrop={() => updateSettings({ airdrop: !settings.airdrop })}
                focusMode={focusMode} toggleFocus={toggleFocus}
                onOpenSpotlight={() => setSpotlight(true)} onOpenSiri={() => setSiri((open) => !open)} onOpenNotifications={() => setPanel("notifications")}
                onOpenAbout={() => setShowAbout(true)} onOpenApp={(id) => launch(id as AppId)}
                onPower={power} onLock={lock}
                onForceQuit={() => { if (wm.focusedWindow) wm.closeWindow(wm.focusedWindow.id); }}
              />
              {settings.showWidgets && <DesktopWidgets />}
              {settings.showDesktopIcons && <DesktopIcons apps={DESKTOP_APPS} onOpen={(id) => launch(id as AppId)} />}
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
      {screen === "boot" && <BootScreen busy={bootBusy} progress={bootProgress} wakeOnly={wakeOnly} shutdown={shutdown} onStart={beginBoot} />}
      {screen === "login" && <LoginScreen onLogin={login} onPower={power} />}
    </>
  );
}
