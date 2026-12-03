# macOS Portfolio — Review & Improvement Plan

Goal: a **portfolio** that feels like a real macOS (Tahoe) desktop, not an OS clone. Every
system feature should serve one job: help a visitor (recruiter, client, dev) find out who
Adwaith is, what he has built, and how to reach him — and enjoy doing it.

---

## 1. What's there today

| Area | State |
|---|---|
| Boot → login → desktop flow | Works (`components/os-experience.tsx`) |
| Menu bar, Apple menu, Wi-Fi, Control Center | Works, but File/Edit/View/Window/Help are dead buttons |
| Dock with magnification | Works (GSAP), no running indicators |
| Widgets (calendar, clock, weather, battery) | Work, look good |
| Finder, Safari, Notes, Calculator, Spotify, Terminal | Real apps, each 200–1000 lines |
| Gallery, Contact, Resume, System Settings, App Store | **Placeholder window** ("This window is part of…") |
| Spotlight | Searches app names only |
| Launchpad | Built but **unreachable** (nothing calls `setLaunchpad(true)`) |
| Mobile | Home screen works; every app except Notes is a placeholder |

---

## 2. Problems found (fix first)

### 2.1 Structure
1. **Only one window can be open.** `activeApp` in `os-experience.tsx` is a single value, so
   opening Contact closes Finder. Minimize/maximize are also global booleans. This is the biggest
   gap from real macOS.
2. **Window code is copied 8 times.** Drag, resize, open animation and genie-minimize are
   re-implemented in `app-window.tsx`, `apps/Finder.tsx`, `apps/Notes.tsx`, `apps/Safari.tsx`,
   `apps/Spotify.tsx`, `apps/Calculator.tsx`, `terminal-window.tsx`, `notes-window.tsx`. They
   already behave differently (Safari can't resize; some have 8 handles, some 1).
3. **Two Notes apps.** The Dock opens `notes-window.tsx` with its own local state; the desktop
   icon opens `apps/Notes.tsx`. `onLaunch` in `os-experience.tsx` skips `"notes"` on purpose.
4. **Dead code:** `navbar.tsx`, `welcome.tsx`, `dynamic-island.tsx` (commented out), unused
   `AppleLogo` + `noteTitle/noteBody` state in `os-experience.tsx`, and in `constants/index.ts`
   `navLinks`, `navIcons`, `blogPosts`, `techStack`, `socials`, `photosLinks`, `gallery`,
   `locations`, `WINDOW_CONFIG` are never imported.
5. App list is defined three times (`apps` in `os-experience.tsx`, `dockApps` in constants,
   `dockAssetPaths` in `dock.tsx`) with different icon paths.

### 2.2 Bugs
- Finder sidebar points at 8 icons that don't exist (`/img/icons/clock.svg`, `shared.svg`,
  `airdrop.svg`, `cloud.svg`, `download.svg`, `hard-drive.svg`, `network.svg`, `trash.svg`) —
  they live in `/img/icons/sf-icons/`.
- Windows can be dragged under the menu bar or fully off-screen (no clamping). At an 800px-wide
  viewport the Calculator opens clipped under the menu bar with stretched buttons.
- `globals.css` uses `var(--font-sans)` but no font is loaded (no `next/font`), so text falls back
  to Arial/Segoe on Windows — the #1 reason it won't "feel" like a Mac.
- Desktop Resume.pdf uses a black SF glyph that looks different from every other icon.

### 2.3 Content is still the template's
- `constants/index.ts`: "Hey! I'm Adrian", `adrian*.jpg`, jsmastery.com links, Nike/AI
  Resume/Food Delivery sample projects.
- `constants/terminal.ts`: `adwaith@example.com`, guessed GitHub/LinkedIn handles.
- Safari favorites point at generic GitHub/LinkedIn; Finder shows `react-18.zip`, `faded.mp3`.
- **Action needed from you:** real bio, photo, 3–6 projects (name, 1-line pitch, stack,
  screenshots, GitHub + live link), socials, email, resume PDF.

---

## 3. macOS accuracy pass (design spec)

The repo already ships Tahoe icons, so target **macOS 26 Tahoe** look (translucent "glass").

**Typography** — load Inter via `next/font` as SF Pro fallback; stack
`-apple-system, BlinkMacSystemFont, "SF Pro Text", var(--font-inter), sans-serif`. Menu bar 13px /
500, window titles 13px / 600, body 13px. Monospace: `"SF Mono", ui-monospace, Menlo`.

**Menu bar** — 24px tall, fully transparent over wallpaper
with subtle shadow text; items 13px with 4px-radius hover pill. Bold app name shows **"Finder"**
when nothing is focused. Right side order: Battery · Wi-Fi · Spotlight · Control Center ·
`Thu Dec 3  1:40 PM` (no bell icon). Use the SF SVGs already in `public/img/icons/sf-icons/`
instead of Lucide so glyphs match.

**Menus** — 6px outer padding, item height 22px, 12px corner radius, `backdrop-filter:
blur(40px) saturate(180%)`, hover = accent blue `#0A84FF` with white text, shortcuts right-aligned
in secondary gray, 1px separators inset 10px. Real per-app menus (see §4.2).

**Windows** — corner radius 12px (Tahoe toolbar windows ~16px), 0.5px inner border
`rgba(255,255,255,.2)` + shadow `0 22px 70px 4px rgba(0,0,0,.45)`. Traffic lights 12px circles,
8px apart, 20px from the left edge; glyphs (× − ⤢) appear only when hovering the group; inactive
windows show gray lights and a lighter title. Unified toolbar height 52px for Finder/Safari/Notes.

**Dock** — glass pill, 18–22px radius; 4px black/white **dot under running apps**; label tooltip
above icon; **bounce on launch**; magnification that pushes neighbours apart (animate width, not
just `scale`). Right of divider: Downloads stack + Trash. Add Launchpad icon. Normalise icons
(Contact and Spotify icons are not squircles — use Tahoe-style Contacts / Music).

**Desktop** — icons top-right in a 90px grid; **single-click selects** (blue rounded label
highlight), **double-click opens**; rubber-band selection; drag to rearrange (persist positions).

**Lock screen** — huge thin clock top-centre (SF Pro Display ~96px, weight 200), date above;
avatar photo + name + password-style pill at bottom ("Enter Password" → any key/Enter signs in);
Sleep/Restart/Shut Down under it.

**Notifications** — banners slide in top-right, 344px wide, 16px radius, glass; grouped stack
in Notification Center with widgets.

---

## Status

- **Phase 0 — mostly done.** Dead files removed, Notes merged, app registry in `constants/apps.ts`,
  Inter font + system font stack, design tokens in `app/windows.css`, broken Finder icons fixed.
  Still open: `constants/portfolio.ts` (waiting on real content) and pruning the duplicated
  per-app window rules left in `app/macosstyle.css` (now overridden by `windows.css`).
- **Phase 1 — done.** Window manager in `components/window-manager/`.

## 4. Plan (phases, in order)

### Phase 0 — Clean foundation (½ day)
- Delete dead files/constants listed in §2.1.4; merge the two Notes apps into `apps/Notes.tsx`.
- Create **one app registry** `constants/apps.ts`: `{ id, name, icon, component, defaultSize,
  menus, showInDock, showOnDesktop }`. Dock, desktop, Spotlight, Launchpad, mobile all read it.
- Create **one portfolio data file** `constants/portfolio.ts` (bio, projects, skills, socials,
  experience). Every app reads from it — edit content in one place.
- Fix Finder icon paths, load fonts, add CSS design tokens (`--menu-height`, `--accent`,
  `--glass-bg`, `--window-radius`, light/dark values).

### Phase 1 — Real window manager (1–2 days) ★ biggest win
- Store (`zustand` or `useReducer` + context): `windows: { id, appId, x, y, w, h, z, minimized,
  maximized, props }[]`, `focusedId`. Actions: `open, close, focus, minimize, restore,
  toggleMaximize, move, resize`.
- One `<Window>` component (titlebar, traffic lights, 8 resize handles, open/close/genie
  animations, clamping below menu bar & above dock, focus on pointerdown). Every app becomes just
  its content + optional toolbar.
- Multiple windows, click-to-front, cascade new windows +24px, reopen restores last geometry
  (localStorage).
- Window snapping: drag to left/right edge → half screen; hover green button → tile menu.
- Dock: running dots, click focused app → minimize, click minimized → restore.
- Keyboard: ⌘W close, ⌘M minimize, ⌘Q quit app, ⌘` cycle windows (use Alt on Windows).

### Phase 2 — macOS accuracy pass (1–2 days)
Implement everything in §3: fonts, menu bar, menus, windows, dock, desktop selection, lock
screen, notifications. Do it once in shared components, so it lands everywhere.

### Phase 3 — Portfolio apps (the content) (2–3 days)
Each placeholder becomes a real app that sells the portfolio:

| App (dock name) | What it shows |
|---|---|
| **Finder → "Projects"** | Sidebar: Projects, About Me, Resume, Downloads. Each project is a folder (README, screenshots, `Live Site.webloc`, `GitHub.webloc`). **Space = Quick Look** preview. List / icon / gallery views (already partly built). |
| **Preview → "Resume"** | Embedded `resume.pdf` with toolbar: zoom, page, Download, Open in new tab. |
| **Contacts / Mail → "Contact"** | vCard-style card (photo, role, location, email, socials) + "New Message" compose that sends via `mailto:` or a form service (Formspree/Resend). |
| **Photos → "Gallery"** | Project screenshots + personal photos, grid → fullscreen viewer with arrows. |
| **About This Mac → "About Adwaith"** | Fun spec sheet: *Chip* "Full-Stack Developer", *Memory* "N years experience", *Startup Disk* current role, *Serial* GitHub handle; "More Info…" opens Projects. |
| **Terminal → "Skills"** | Add `whoami`, `skills`, `projects`, `open <project>`, `resume`, `contact`, `neofetch` (ASCII logo + stats), `help`; tab-completion + history. |
| **Safari → "Articles"** | Start page favourites = your real GitHub/LinkedIn/blog; bookmarks bar = live project URLs; iframe-blocked sites show a "Open in new tab" card. |
| **Notes** | Pinned "👋 Read me first" note: what this site is and how to navigate it. |
| **System Settings** | Appearance (Light/Dark/Auto), Accent colour, Wallpaper picker (3–4 wallpapers incl. dynamic by time of day), Dock size & magnification, "Skip boot animation". Persist to localStorage. |
| Spotify / Music, Calculator | Keep as extras; Music can play your favourite tracks (embed). |
| App Store | Remove, or turn into "My Projects" store with project cards — decide later. |

Spotlight: index projects, skills, notes, files and settings, not just apps; show a preview pane
on the right like real Spotlight; typed math → instant answer.

### Phase 4 — Delighters (1–2 days, optional)
- **Dark mode** across all apps (CSS vars + `data-theme`), following system by default.
- **Launchpad** reachable (Dock icon + F4) with page dots and swipe.
- **Mission Control** (F3 / Ctrl+↑): spread all open windows.
- First-visit **onboarding notification**: "Double-click Projects to see my work" → clicking it
  opens Finder.
- Optional UI sounds (off by default), right-click menus on desktop items (Open, Get Info,
  Quick Look).
- Decide on Dynamic Island: it is an iPhone/iPad feature, not macOS — recommend removing.

### Phase 5 — Recruiter-friendliness, mobile, SEO, a11y (1 day)
- **Remember the session**: after the first visit skip boot + login (sessionStorage), and add a
  small "Skip" on the boot screen. Recruiters should reach content in ≤ 2 clicks.
- Real `metadata` (title, description, Open Graph image screenshot, Twitter card) and a
  crawler-readable fallback (`/about` server-rendered plain page or `<noscript>` summary) —
  today Google only sees "Click to boot".
- Mobile: render the same app components in iOS-style full-screen sheets (Finder → list of
  projects, Contact card, Resume viewer) instead of placeholders.
- Accessibility: `role="menu"/"menuitem"`, arrow-key menu navigation, visible focus rings,
  `prefers-reduced-motion` honoured by all animations (today only the Dock checks it).
- Performance: lazy-load each app (`next/dynamic`), use `next/image` everywhere, compress
  wallpaper (`wallpaper.png` → AVIF/WebP), weather widget default city instead of asking for
  location on load.

---

## 5. Suggested order & effort

1. Phase 0 + content from you (unblocks everything)
2. Phase 1 window manager (most "real Mac" feel per hour)
3. Phase 3 Projects / Resume / Contact (most portfolio value)
4. Phase 2 accuracy pass
5. Phase 5 skip-intro + SEO + mobile
6. Phase 4 delighters

Total ≈ 7–10 focused days.
