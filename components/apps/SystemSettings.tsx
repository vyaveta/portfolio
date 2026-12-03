"use client";

// Layout and panel ideas adapted from macOS-Portfolio by Akash Sharma (MIT License).

import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import Image from "next/image";
import {
  Bell,
  Bluetooth,
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Info,
  Lock,
  Moon,
  PanelBottom,
  Search,
  SunMedium,
  Volume2,
  VolumeX,
  Wifi,
  type LucideProps,
} from "lucide-react";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";
import { useWindowManager } from "@/components/window-manager/store";
import {
  ACCENT_COLORS,
  DEFAULT_SETTINGS,
  WALLPAPERS,
  getWallpaper,
  resetSettings,
  updateSettings,
  useIsDark,
  useSettings,
  type Appearance,
  type SettingsPanelId,
} from "@/lib/settings";

// ─── Sidebar ─────────────────────────────────────────────────────────────────
type PanelInfo = { id: SettingsPanelId; label: string; icon: ComponentType<LucideProps>; color: string; keywords: string };

const PANELS: PanelInfo[] = [
  { id: "wifi", label: "Wi-Fi", icon: Wifi, color: "#0a84ff", keywords: "network internet wireless" },
  { id: "bluetooth", label: "Bluetooth", icon: Bluetooth, color: "#0a84ff", keywords: "devices airdrop" },
  { id: "notifications", label: "Notifications", icon: Bell, color: "#ff453a", keywords: "focus do not disturb alerts" },
  { id: "sound", label: "Sound", icon: Volume2, color: "#ff375f", keywords: "volume audio mute output" },
  { id: "appearance", label: "Appearance", icon: Contrast, color: "#1c1c1e", keywords: "dark light mode accent color theme" },
  { id: "desktop-dock", label: "Desktop & Dock", icon: PanelBottom, color: "#1c1c1e", keywords: "dock size magnification widgets icons windows shortcuts" },
  { id: "displays", label: "Displays", icon: SunMedium, color: "#0a84ff", keywords: "brightness night shift screen" },
  { id: "wallpaper", label: "Wallpaper", icon: ImageIcon, color: "#32ade6", keywords: "background desktop picture" },
  { id: "lock-screen", label: "Lock Screen", icon: Lock, color: "#1c1c1e", keywords: "startup boot sign in login reset" },
  { id: "about", label: "About", icon: Info, color: "#8e8e93", keywords: "adwaith portfolio resume credits version" },
];

const GROUPS: SettingsPanelId[][] = [
  ["wifi", "bluetooth"],
  ["notifications", "sound"],
  ["appearance", "desktop-dock", "displays", "wallpaper"],
  ["lock-screen"],
  ["about"],
];

const panelInfo = (id: SettingsPanelId) => PANELS.find((panel) => panel.id === id) ?? PANELS[0];

function PanelIcon({ panel, size = 20 }: { panel: PanelInfo; size?: number }) {
  const Icon = panel.icon;
  return (
    <span className="settings-icon-tile" style={{ background: panel.color, width: size, height: size }}>
      <Icon size={Math.round(size * 0.62)} strokeWidth={2.2} />
    </span>
  );
}

// ─── Building blocks ─────────────────────────────────────────────────────────
function Section({ title, children, footer }: { title?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="settings-section">
      {title && <h3>{title}</h3>}
      <div className="settings-card">{children}</div>
      {footer && <p className="settings-footnote">{footer}</p>}
    </section>
  );
}

function Row({ label, description, children }: { label: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="settings-row">
      <div className="settings-row-label">
        <span>{label}</span>
        {description && <small>{description}</small>}
      </div>
      {children && <div className="settings-row-control">{children}</div>}
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`settings-toggle${checked ? " is-on" : ""}`} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

function Slider({ value, min, max, step = 1, onChange, label, start, end }: {
  value: number; min: number; max: number; step?: number; onChange: (value: number) => void; label: string; start?: ReactNode; end?: ReactNode;
}) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <div className="settings-slider">
      {start}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        style={{ "--fill": `${percent}%` } as React.CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {end}
    </div>
  );
}

function PanelHeader({ panel, description }: { panel: PanelInfo; description: ReactNode }) {
  return (
    <div className="settings-panel-header">
      <PanelIcon panel={panel} size={44} />
      <div>
        <h2>{panel.label}</h2>
        <p>{description}</p>
      </div>
    </div>
  );
}

// ─── Panels ──────────────────────────────────────────────────────────────────
function WifiPanel() {
  const { wifi } = useSettings();
  return (
    <>
      <PanelHeader panel={panelInfo("wifi")} description="Set up Wi-Fi to connect to the internet." />
      <Section>
        <Row label="Wi-Fi"><Toggle label="Wi-Fi" checked={wifi} onChange={(value) => updateSettings({ wifi: value })} /></Row>
      </Section>
      {wifi && (
        <>
          <Section title="Known Network">
            <Row label={<span className="settings-network"><Wifi size={15} />Adwaith&apos;s Wi-Fi</span>} description="Connected"><Check size={16} className="settings-accent-text" /></Row>
          </Section>
          <Section title="Other Networks">
            <Row label={<span className="settings-network"><Wifi size={15} />Portfolio Guest</span>}><Lock size={13} className="settings-muted" /></Row>
            <Row label={<span className="settings-network"><Wifi size={15} />Recruiter Lounge</span>}><Lock size={13} className="settings-muted" /></Row>
          </Section>
        </>
      )}
    </>
  );
}

function BluetoothPanel() {
  const { bluetooth, airdrop } = useSettings();
  return (
    <>
      <PanelHeader panel={panelInfo("bluetooth")} description="Connect to accessories you can use for activities such as streaming music, typing, and gaming." />
      <Section footer={bluetooth ? "This Mac is discoverable as “Adwaith’s MacBook Pro” while Bluetooth settings is open." : undefined}>
        <Row label="Bluetooth"><Toggle label="Bluetooth" checked={bluetooth} onChange={(value) => updateSettings({ bluetooth: value })} /></Row>
        <Row label="AirDrop" description="Share files with nearby devices."><Toggle label="AirDrop" checked={airdrop} onChange={(value) => updateSettings({ airdrop: value })} /></Row>
      </Section>
      {bluetooth && (
        <Section title="My Devices">
          <Row label="Magic Keyboard" description="Connected" />
          <Row label="AirPods Pro" description="Not Connected" />
        </Section>
      )}
    </>
  );
}

function NotificationsPanel() {
  const { focusMode } = useSettings();
  return (
    <>
      <PanelHeader panel={panelInfo("notifications")} description="Choose how this desktop tells you about apps as you open them." />
      <Section footer="Notifications stay in Notification Center: click the date in the menu bar to see them.">
        <Row label={<span className="settings-network"><Moon size={15} />Do Not Disturb</span>} description="Silence notifications when apps open.">
          <Toggle label="Do Not Disturb" checked={focusMode} onChange={(value) => updateSettings({ focusMode: value })} />
        </Row>
      </Section>
    </>
  );
}

function SoundPanel() {
  const { volume } = useSettings();
  return (
    <>
      <PanelHeader panel={panelInfo("sound")} description="Adjust output volume for this desktop." />
      <Section title="Output">
        <Row label="Output volume">
          <Slider label="Output volume" min={0} max={100} value={volume} onChange={(value) => updateSettings({ volume: value })} start={<VolumeX size={14} className="settings-muted" />} end={<Volume2 size={14} className="settings-muted" />} />
        </Row>
        <Row label="Mute"><Toggle label="Mute" checked={volume === 0} onChange={(muted) => updateSettings({ volume: muted ? 0 : DEFAULT_SETTINGS.volume })} /></Row>
      </Section>
    </>
  );
}

const APPEARANCE_OPTIONS: { value: Appearance; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function AppearancePanel() {
  const { appearance, accent } = useSettings();
  return (
    <>
      <PanelHeader panel={panelInfo("appearance")} description="Choose how the desktop, menus and windows look." />
      <Section title="Appearance">
        <div className="settings-appearance-options">
          {APPEARANCE_OPTIONS.map((option) => (
            <button key={option.value} type="button" className={`settings-appearance-option${appearance === option.value ? " is-selected" : ""}`} onClick={() => updateSettings({ appearance: option.value })} aria-pressed={appearance === option.value}>
              <span className={`settings-appearance-preview is-${option.value}`} aria-hidden="true">
                <i /><b />
              </span>
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Theme">
        <Row label="Accent color">
          <div className="settings-swatches">
            {ACCENT_COLORS.map((color) => (
              <button
                key={color.value}
                type="button"
                title={color.name}
                aria-label={color.name}
                aria-pressed={accent === color.value}
                className={`settings-swatch${accent === color.value ? " is-selected" : ""}`}
                style={{ background: color.value, color: color.value }}
                onClick={() => updateSettings({ accent: color.value })}
              />
            ))}
          </div>
        </Row>
      </Section>
    </>
  );
}

function DesktopDockPanel() {
  const s = useSettings();
  return (
    <>
      <PanelHeader panel={panelInfo("desktop-dock")} description="Change the Dock, what shows on the desktop, and learn the window shortcuts." />
      <Section title="Dock">
        <Row label="Size">
          <Slider label="Dock size" min={40} max={80} value={s.dockSize} onChange={(value) => updateSettings({ dockSize: value })} start={<small className="settings-muted">Small</small>} end={<small className="settings-muted">Large</small>} />
        </Row>
        <Row label="Magnification"><Toggle label="Magnification" checked={s.dockMagnification} onChange={(value) => updateSettings({ dockMagnification: value })} /></Row>
        {s.dockMagnification && (
          <Row label="Magnification amount">
            <Slider label="Magnification amount" min={0.15} max={1} step={0.05} value={s.dockMagnificationAmount} onChange={(value) => updateSettings({ dockMagnificationAmount: value })} start={<small className="settings-muted">Off</small>} end={<small className="settings-muted">Max</small>} />
          </Row>
        )}
      </Section>
      <Section title="Desktop">
        <Row label="Show widgets"><Toggle label="Show widgets" checked={s.showWidgets} onChange={(value) => updateSettings({ showWidgets: value })} /></Row>
        <Row label="Show desktop icons"><Toggle label="Show desktop icons" checked={s.showDesktopIcons} onChange={(value) => updateSettings({ showDesktopIcons: value })} /></Row>
      </Section>
      <Section title="Windows" footer="Drag a window to the left or right edge to tile it, or to the top edge to fill the screen.">
        <Row label="Close window"><kbd>⌥ W</kbd></Row>
        <Row label="Minimize window"><kbd>⌥ M</kbd></Row>
        <Row label="Cycle through windows"><kbd>⌥ `</kbd></Row>
        <Row label="Spotlight"><kbd>⌘ Space</kbd></Row>
        <Row label="Launchpad"><kbd>F4</kbd></Row>
      </Section>
    </>
  );
}

function DisplaysPanel() {
  const { brightness, nightShift } = useSettings();
  return (
    <>
      <PanelHeader panel={panelInfo("displays")} description="Adjust brightness and color warmth. F1 and F2 change brightness too." />
      <Section>
        <Row label="Brightness">
          <Slider label="Brightness" min={20} max={100} value={brightness} onChange={(value) => updateSettings({ brightness: value })} start={<SunMedium size={13} className="settings-muted" />} end={<SunMedium size={17} className="settings-muted" />} />
        </Row>
        <Row label="Night Shift" description="Shift the display to warmer colors.">
          <Toggle label="Night Shift" checked={nightShift} onChange={(value) => updateSettings({ nightShift: value })} />
        </Row>
      </Section>
    </>
  );
}

function WallpaperPanel() {
  const { wallpaper } = useSettings();
  const dark = useIsDark();
  const active = getWallpaper(wallpaper);
  const preview = dark && active.dark ? active.dark : active.light;
  return (
    <>
      <PanelHeader panel={panelInfo("wallpaper")} description="Pick a desktop picture. Dynamic wallpapers follow Light and Dark appearance." />
      <Section>
        <div className="settings-wallpaper-current">
          <Image src={preview} alt="" width={176} height={110} sizes="176px" />
          <div>
            <strong>{active.name}</strong>
            <small>{active.dark ? "Dynamic: changes with appearance" : "Still"}</small>
          </div>
        </div>
      </Section>
      <Section title="Wallpapers">
        <div className="settings-wallpaper-grid">
          {WALLPAPERS.map((item) => (
            <button key={item.id} type="button" className={`settings-wallpaper${item.id === wallpaper ? " is-selected" : ""}`} onClick={() => updateSettings({ wallpaper: item.id })} aria-pressed={item.id === wallpaper}>
              <Image src={dark && item.dark ? item.dark : item.light} alt="" width={160} height={100} sizes="160px" />
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

function LockScreenPanel() {
  const { skipStartup } = useSettings();
  return (
    <>
      <PanelHeader panel={panelInfo("lock-screen")} description="Choose what happens when this portfolio starts." />
      <Section footer="Lock and Log Out in the Apple menu still show the lock screen.">
        <Row label="Skip startup" description="On your next visit, go straight to the desktop without the boot screen and sign-in.">
          <Toggle label="Skip startup" checked={skipStartup} onChange={(value) => updateSettings({ skipStartup: value })} />
        </Row>
      </Section>
      <Section>
        <Row label="Reset all settings" description="Restore the default appearance, wallpaper, Dock and display settings.">
          <button type="button" className="settings-button" onClick={resetSettings}>Reset…</button>
        </Row>
      </Section>
    </>
  );
}

function AboutPanel() {
  const { openApp } = useWindowManager();
  return (
    <>
      <div className="settings-about">
        <div className="settings-about-avatar">A</div>
        <h2>Adwaith&apos;s Portfolio</h2>
        <p>Full-Stack Developer</p>
      </div>
      <Section>
        <Row label="Name">Adwaith</Row>
        <Row label="Focus">React · Next.js · TypeScript · Node.js</Row>
        <Row label="Built with">Next.js, React, TypeScript, GSAP</Row>
        <Row label="Version">macOS Portfolio 1.0</Row>
      </Section>
      <Section>
        <Row label="Projects" description="Browse my work in Finder.">
          <button type="button" className="settings-button" onClick={() => openApp("finder")}>Open</button>
        </Row>
        <Row label="Résumé" description="Download or view my résumé as a PDF.">
          <a className="settings-button" href="/files/resume.pdf" target="_blank" rel="noreferrer"><FileText size={13} />View<ExternalLink size={11} /></a>
        </Row>
      </Section>
      <p className="settings-footnote settings-credits">
        This portfolio is styled after macOS. It is not affiliated with Apple. Some layout ideas and wallpapers are adapted from
        {" "}<em>macOS-Portfolio</em> by Akash Sharma, used under the MIT License.
      </p>
    </>
  );
}

const PANEL_COMPONENTS: Record<SettingsPanelId, ComponentType> = {
  wifi: WifiPanel,
  bluetooth: BluetoothPanel,
  notifications: NotificationsPanel,
  sound: SoundPanel,
  appearance: AppearancePanel,
  "desktop-dock": DesktopDockPanel,
  displays: DisplaysPanel,
  wallpaper: WallpaperPanel,
  "lock-screen": LockScreenPanel,
  about: AboutPanel,
};

// ─── App ─────────────────────────────────────────────────────────────────────
export default function SystemSettings() {
  const { settingsPanel, wifi, bluetooth } = useSettings();
  const { mobile } = useWindow();
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState<{ stack: SettingsPanelId[]; index: number }>({ stack: [settingsPanel], index: 0 });
  const [mobileShowsPanel, setMobileShowsPanel] = useState(false);

  const current = panelInfo(settingsPanel);
  const Panel = PANEL_COMPONENTS[current.id];

  const matches = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return null;
    return new Set(PANELS.filter((panel) => `${panel.label} ${panel.keywords}`.toLowerCase().includes(text)).map((panel) => panel.id));
  }, [query]);

  const navigate = (id: SettingsPanelId) => {
    setMobileShowsPanel(true);
    if (id === settingsPanel) return;
    updateSettings({ settingsPanel: id });
    setHistory(({ stack, index }) => ({ stack: [...stack.slice(0, index + 1), id], index: index + 1 }));
  };

  const step = (direction: -1 | 1) => {
    const index = history.index + direction;
    const target = history.stack[index];
    if (!target) return;
    setHistory({ ...history, index });
    updateSettings({ settingsPanel: target });
  };

  const status: Partial<Record<SettingsPanelId, string>> = { wifi: wifi ? "On" : "Off", bluetooth: bluetooth ? "On" : "Off" };
  const showSidebar = !mobile || !mobileShowsPanel;
  const showContent = !mobile || mobileShowsPanel;

  return (
    <>
      <WindowTitlebar className="settings-titlebar">
        {!mobile && (
          <div className="settings-titlebar-main">
            <button type="button" onClick={() => step(-1)} disabled={history.index === 0} aria-label="Back"><ChevronLeft size={17} /></button>
            <button type="button" onClick={() => step(1)} disabled={history.index >= history.stack.length - 1} aria-label="Forward"><ChevronRight size={17} /></button>
            <strong>{current.label}</strong>
          </div>
        )}
        {mobile && <strong className="settings-mobile-title">{showContent ? current.label : "Settings"}</strong>}
      </WindowTitlebar>
      <div className="settings-body">
        {showSidebar && (
          <aside className="settings-sidebar">
            <label className="settings-search">
              <Search size={13} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search settings" />
            </label>
            <button type="button" className={`settings-account${current.id === "about" ? " is-selected" : ""}`} onClick={() => navigate("about")}>
              <span className="settings-account-avatar">A</span>
              <span><strong>Adwaith</strong><small>Portfolio &amp; Résumé</small></span>
            </button>
            {GROUPS.map((group) => {
              const visible = group.filter((id) => !matches || matches.has(id));
              if (visible.length === 0) return null;
              return (
                <ul key={group.join()} className="settings-nav-group">
                  {visible.map((id) => {
                    const panel = panelInfo(id);
                    return (
                      <li key={id}>
                        <button type="button" className={`settings-nav-item${id === current.id && !mobile ? " is-selected" : ""}`} onClick={() => navigate(id)}>
                          <PanelIcon panel={panel} />
                          <span>{panel.label}</span>
                          {status[id] && <small>{status[id]}</small>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              );
            })}
            {matches?.size === 0 && <p className="settings-empty">No Results</p>}
          </aside>
        )}
        {showContent && (
          <main className="settings-content">
            {mobile && <button type="button" className="settings-mobile-back" onClick={() => setMobileShowsPanel(false)}><ChevronLeft size={16} />Settings</button>}
            <Panel />
          </main>
        )}
      </div>
    </>
  );
}
