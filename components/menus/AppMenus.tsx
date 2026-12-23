"use client";

// The menu bar's menus for the app in front: the one with its name, File, Edit, View and Help. (Window has a file of its
// own.) Everything in them does something: what a portfolio has no use for, like Page Setup, isn't there.

import { useState } from "react";
import { MenuDivider, MenuItem, MenuItemGroup, MenuPopover } from "@/components/menus/base";
import { useWindowManager } from "@/components/window-manager/store";
import type { AppDefinition, AppId } from "@/constants/apps";
import { PROFILE } from "@/constants/profile";
import { appActions } from "@/lib/app-actions";
import { copyText, downloadResume, emailAdwaith, saveContact, sharePortfolio } from "@/lib/contact";
import { requestPlace } from "@/lib/places";
import { updateSettings, useIsDark, useSettings } from "@/lib/settings";

export type AppMenuProps = {
  /** Where the menu's title is in the bar. */
  left: number;
  onClose: () => void;
  onOpenApp: (id: AppId) => void;
};

const runner = (onClose: () => void) => (action: () => void) => () => { onClose(); action(); };

export function AppMenu({ left, onClose, onOpenApp, app, onAbout, onQuit }: AppMenuProps & { app: AppDefinition; onAbout: () => void; onQuit: (id: AppId) => void }) {
  const wm = useWindowManager();
  const dark = useIsDark();
  const run = runner(onClose);
  const here = wm.windows.filter((item) => item.desktop === wm.desktop);
  const mine = here.filter((item) => item.appId === app.id && !item.minimized);
  const others = here.filter((item) => item.appId !== app.id && !item.minimized);
  const hidden = wm.windows.filter((item) => item.minimized);
  const actions = appActions(app.id, onOpenApp, dark);
  return (
    <MenuPopover className="bar-menu" style={{ left }}>
      <MenuItemGroup><MenuItem onClick={run(onAbout)}>About This Portfolio</MenuItem></MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup><MenuItem onClick={run(() => onOpenApp("system-settings"))}>Settings…</MenuItem></MenuItemGroup>
      {actions.length > 0 && (
        <>
          <MenuDivider />
          <MenuItemGroup>{actions.map((action) => <MenuItem key={action.label} onClick={run(action.run)}>{action.label}</MenuItem>)}</MenuItemGroup>
        </>
      )}
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem disabled={!mine.length} onClick={run(() => mine.forEach((item) => wm.minimizeWindow(item.id)))}>Hide {app.name}</MenuItem>
        <MenuItem disabled={!others.length} onClick={run(() => others.forEach((item) => wm.minimizeWindow(item.id)))}>Hide Others</MenuItem>
        <MenuItem disabled={!hidden.length} onClick={run(() => hidden.forEach((item) => wm.restoreWindow(item.id)))}>Show All</MenuItem>
      </MenuItemGroup>
      {/* Finder is always there: it can be hidden, but not quit. */}
      {app.id !== "finder" && (
        <>
          <MenuDivider />
          <MenuItemGroup><MenuItem onClick={run(() => onQuit(app.id))}>Quit {app.name}</MenuItem></MenuItemGroup>
        </>
      )}
    </MenuPopover>
  );
}

export function FileMenu({ left, onClose, onOpenApp }: AppMenuProps) {
  const wm = useWindowManager();
  const run = runner(onClose);
  const here = wm.windows.filter((item) => item.desktop === wm.desktop && !item.minimized);
  return (
    <MenuPopover className="bar-menu" style={{ left }}>
      <MenuItemGroup>
        <MenuItem onClick={run(() => { requestPlace("finder", "projects-folder"); onOpenApp("finder"); })}>Open Projects</MenuItem>
        <MenuItem onClick={run(() => onOpenApp("resume"))}>Open Résumé</MenuItem>
        <MenuItem onClick={run(() => { requestPlace("notes", "new"); onOpenApp("notes"); })}>New Note</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem onClick={run(downloadResume)}>Download Résumé…</MenuItem>
        <MenuItem onClick={run(saveContact)}>Save Contact…</MenuItem>
        <MenuItem onClick={run(() => { void sharePortfolio(); })}>Share Portfolio…</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem disabled={!wm.focusedWindow} shortcut="⌥W" onClick={run(() => { if (wm.focusedWindow) wm.closeWindow(wm.focusedWindow.id); })}>Close Window</MenuItem>
        <MenuItem disabled={here.length < 2} onClick={run(() => here.forEach((item) => wm.closeWindow(item.id)))}>Close All</MenuItem>
      </MenuItemGroup>
    </MenuPopover>
  );
}

/** The text field with the keyboard, if there is one. (Opening a menu leaves it there: see TopBar.) */
const editing = () => document.activeElement?.matches("input:not([type='range'], [type='checkbox']), textarea, [contenteditable='true']") ?? false;

export function EditMenu({ left, onClose }: AppMenuProps) {
  const run = runner(onClose);
  // What there is to edit, as the menu opens.
  const [text] = useState(() => ({ editing: editing(), selected: Boolean(getSelection()?.toString()) }));
  // Old, but still how a page gives the browser's own editing commands, undo history included.
  const command = (name: string) => run(() => { document.execCommand(name); });
  const paste = run(() => {
    navigator.clipboard.readText().then((copied) => document.execCommand("insertText", false, copied)).catch(() => { /* Not allowed: ⌘V still works. */ });
  });
  return (
    <MenuPopover className="bar-menu" style={{ left }}>
      <MenuItemGroup>
        <MenuItem disabled={!text.editing} shortcut="⌘Z" onClick={command("undo")}>Undo</MenuItem>
        <MenuItem disabled={!text.editing} shortcut="⇧⌘Z" onClick={command("redo")}>Redo</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem disabled={!text.editing} shortcut="⌘X" onClick={command("cut")}>Cut</MenuItem>
        <MenuItem disabled={!text.editing && !text.selected} shortcut="⌘C" onClick={command("copy")}>Copy</MenuItem>
        <MenuItem disabled={!text.editing} shortcut="⌘V" onClick={paste}>Paste</MenuItem>
        <MenuItem disabled={!text.editing} shortcut="⌘A" onClick={command("selectAll")}>Select All</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem onClick={run(() => { void copyText(PROFILE.email); })}>Copy Email Address</MenuItem>
        <MenuItem onClick={run(() => { void copyText(PROFILE.website); })}>Copy Link to Portfolio</MenuItem>
      </MenuItemGroup>
    </MenuPopover>
  );
}

export function ViewMenu({ left, onClose, onOpenApp }: AppMenuProps) {
  const settings = useSettings();
  const dark = useIsDark();
  const run = runner(onClose);
  return (
    <MenuPopover className="bar-menu" style={{ left }}>
      <MenuItemGroup>
        <MenuItem checked={dark} onClick={run(() => updateSettings({ appearance: dark ? "light" : "dark" }))}>Dark Mode</MenuItem>
        <MenuItem checked={settings.showWidgets} onClick={run(() => updateSettings({ showWidgets: !settings.showWidgets }))}>Widgets</MenuItem>
        <MenuItem checked={settings.showDesktopIcons} onClick={run(() => updateSettings({ showDesktopIcons: !settings.showDesktopIcons }))}>Desktop Icons</MenuItem>
        <MenuItem checked={settings.dockMagnification} onClick={run(() => updateSettings({ dockMagnification: !settings.dockMagnification }))}>Dock Magnification</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem shortcut="F4" onClick={run(() => onOpenApp("launchpad"))}>Launchpad</MenuItem>
        <MenuItem shortcut="F3" onClick={run(() => onOpenApp("mission-control"))}>Mission Control</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup>
        <MenuItem shortcut="F11" onClick={run(() => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()); })}>
          {document.fullscreenElement ? "Exit Full Screen" : "Enter Full Screen"}
        </MenuItem>
      </MenuItemGroup>
    </MenuPopover>
  );
}

export function HelpMenu({ left, onClose, onSearch, onSiri, onShortcuts }: AppMenuProps & { onSearch: () => void; onSiri: () => void; onShortcuts: () => void }) {
  const run = runner(onClose);
  return (
    <MenuPopover className="bar-menu" style={{ left }}>
      <MenuItemGroup>
        <MenuItem shortcut="⌘Space" onClick={run(onSearch)}>Search This Mac…</MenuItem>
        <MenuItem shortcut="⌥Space" onClick={run(onSiri)}>Ask Siri…</MenuItem>
        <MenuItem onClick={run(onShortcuts)}>Keyboard Shortcuts</MenuItem>
      </MenuItemGroup>
      <MenuDivider />
      <MenuItemGroup><MenuItem onClick={run(emailAdwaith)}>Email {PROFILE.firstName}…</MenuItem></MenuItemGroup>
    </MenuPopover>
  );
}
