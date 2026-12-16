"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowDownWideNarrow, ChevronDown, ChevronLeft, ChevronRight, Columns3, ExternalLink, LayoutGrid, List, Search, X } from "lucide-react";
import { PullDownButton, type PopUpItem } from "@/components/popup-button";
import { WindowTitlebar, useOpenApp, useWindow } from "@/components/window-manager/window";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { requestVideo } from "@/lib/player";
import { PROFILE, shortUrl } from "@/constants/profile";
import { PROJECTS, SUMMARY, type ResumeProject } from "@/constants/resume";
import { VIDEOS, videoForProject, type VideoItem } from "@/constants/videos";


// ─── Types ───────────────────────────────────────────────────────────────────
type ViewMode = "icons" | "list" | "columns";
type SortKey = "name" | "date" | "size" | "kind";

interface FileItem {
  id: string;
  name: string;
  kind: "folder" | "file";
  ext?: string;
  size?: string;
  date: string;
  icon: string;
  color?: string;
  children?: FileItem[];
  /** Opening the file opens this address in a new tab. */
  href?: string;
  /** Opening the file shows this text in Quick Look (with a link to `href`, if it has one). */
  text?: string;
  /** A video file: opening it plays this video in the Player, and its icon is a thumbnail of this picture. */
  video?: string;
  thumbnail?: string;
}


// ─── Mock Filesystem ─────────────────────────────────────────────────────────
const LINK_ICONS: Record<ResumeProject["link"], string> = {
  "Live Site": "/img/icons/safari.png",
  GitHub: "/img/icons/github.png",
  "LinkedIn Post": "/img/icons/linkedin.svg",
};

/** A video as a file: it opens in the Player. */
const videoFile = (video: VideoItem, scope: string): FileItem => ({
  id: `${scope}-${video.id}`, name: video.fileName, kind: "file", ext: "mp4", size: video.size, date: "Today", icon: video.poster, video: video.id, thumbnail: video.poster,
});

/** One folder per project on the résumé: a README, the link and, where there is one, the project's video. */
const projectFolders: FileItem[] = PROJECTS.map((project) => {
  const video = videoForProject(project.id);
  return {
    id: `project-${project.id}`,
    name: project.name,
    kind: "folder",
    date: "Today",
    icon: "/img/icons/folder-generic.png",
    children: [
      {
        id: `${project.id}-readme`, name: "README.md", kind: "file", ext: "md", size: "1 KB", date: "Today", icon: "/images/txt.png", href: project.url,
        text: `# ${project.name}\n\n${project.summary}\n\nBuilt with: ${project.tech.join(", ")}\n\n${project.link}: ${project.url}`,
      },
      { id: `${project.id}-link`, name: project.link, kind: "file", ext: "webloc", size: "1 KB", date: "Today", icon: LINK_ICONS[project.link], href: project.url },
      ...(video ? [videoFile(video, project.id)] : []),
    ],
  };
});

const FILESYSTEM: Record<string, FileItem[]> = {
  home: [
    {
      id: "projects-folder",
      name: "Projects",
      kind: "folder",
      date: "Today",
      icon: "/img/icons/folder-dock.png",
      color: "#F5A623",
      children: projectFolders,
    },
    {
      id: "desktop",
      name: "Desktop",
      kind: "folder",
      date: "Today",
      icon: "/img/icons/folder-home.png",
      color: "#4A90E2",
      children: [
        {
          id: "readme", name: "README.md", kind: "file", ext: "md", size: "2 KB", date: "Today", icon: "/images/txt.png",
          text: `# ${PROFILE.name}\n\n${PROFILE.title} · ${PROFILE.location}\n\n${SUMMARY}\n\nThe Projects folder has what I've built. Resume.pdf is in Documents.`,
        },
        {
          id: "notes", name: "notes.txt", kind: "file", ext: "txt", size: "1 KB", date: "Yesterday", icon: "/images/txt.png",
          text: `Say hello:\n\nEmail: ${PROFILE.email}\nPhone: ${PROFILE.phone}\nGitHub: ${shortUrl(PROFILE.github)}\nLinkedIn: ${shortUrl(PROFILE.linkedin)}`,
        },
      ],
    },
    {
      id: "documents",
      name: "Documents",
      kind: "folder",
      date: "Yesterday",
      icon: "/img/icons/folder-generic.png",
      color: "#F5A623",
      children: [
        { id: "resume", name: "Resume.pdf", kind: "file", ext: "pdf", size: "102 KB", date: "Dec 14", icon: "/img/icons/pdf-file.svg", href: PROFILE.resume },
      ],
    },
    {
      id: "downloads",
      name: "Downloads",
      kind: "folder",
      date: "Today",
      icon: "/img/icons/sf-icons/download.svg",
      color: "#7B68EE",
      children: [
        { id: "react-zip", name: "react-18.zip", kind: "file", ext: "zip", size: "2.1 MB", date: "Today", icon: "/images/plain.png" },
        { id: "wallpaper", name: "macOS_Tahoe.jpg", kind: "file", ext: "jpg", size: "4.8 MB", date: "Today", icon: "/images/image.png" },
      ],
    },
    {
      id: "pictures",
      name: "Pictures",
      kind: "folder",
      date: "Jun 3",
      icon: "/images/folder.png",
      color: "#FF6B6B",
      children: [
        { id: "avatar", name: "avatar.png", kind: "file", ext: "png", size: "120 KB", date: "May 28", icon: "/images/image.png" },
      ],
    },
    {
      id: "movies",
      name: "Movies",
      kind: "folder",
      date: "Today",
      icon: "/img/icons/sf-icons/movies-folder.svg",
      color: "#5E5CE6",
      children: VIDEOS.map((video) => videoFile(video, "movies")),
    },
    {
      id: "music",
      name: "Music",
      kind: "folder",
      date: "Jun 2",
      icon: "/img/icons/audio_Tahoe.png",
      color: "#FF2D55",
      children: [
        { id: "faded", name: "faded.mp3", kind: "file", ext: "mp3", size: "3.5 MB", date: "May 20", icon: "/images/plain.png" },
        { id: "samantha", name: "Samantha Legacy.wav", kind: "file", ext: "wav", size: "280 KB", date: "Jun 1", icon: "/images/plain.png" },
      ],
    },
    {
      id: "repos",
      name: "Repositories",
      kind: "folder",
      date: "Today",
      icon: "/img/icons/folder-dock.png",
      color: "#34C759",
      children: PROJECTS.filter((project) => project.link === "GitHub").map((project) => ({
        id: `repo-${project.id}`,
        name: project.url.slice(project.url.lastIndexOf("/") + 1),
        kind: "file",
        ext: "webloc",
        size: "1 KB",
        date: "Today",
        icon: LINK_ICONS.GitHub,
        href: project.url,
      })),
    },
  ],
};

type SidebarItem = { id: string; label: string; icon?: string; parent?: string; tagColor?: string };

const SIDEBAR_SECTIONS: { title: string; items: SidebarItem[] }[] = [
  {
    title: "",
    items: [
      { id: "recents", label: "Recents", icon: "/img/icons/sf-icons/clock.svg" },
      { id: "shared", label: "Shared", icon: "/img/icons/sf-icons/shared.svg" },
    ],
  },
  {
    title: "Favorites",
    items: [
      { id: "home", label: "Adwaith", icon: "/img/icons/folder-home.png" },
      { id: "projects-folder", label: "Projects", icon: "/img/icons/folder-dock.png", parent: "home" },
      { id: "desktop", label: "Desktop", icon: "/img/icons/folder-home.png", parent: "home" },
      { id: "documents", label: "Documents", icon: "/images/folder.png", parent: "home" },
      { id: "downloads", label: "Downloads", icon: "/img/icons/sf-icons/download.svg", parent: "home" },
      { id: "pictures", label: "Pictures", icon: "/images/image.png", parent: "home" },
      { id: "movies", label: "Movies", icon: "/img/icons/sf-icons/movies-folder.svg", parent: "home" },
    ],
  },
  {
    title: "iCloud",
    items: [
      { id: "icloud-drive", label: "iCloud Drive", icon: "/img/icons/sf-icons/cloud.svg" },
    ],
  },
  {
    title: "Locations",
    items: [
      { id: "macintosh-hd", label: "Macintosh HD", icon: "/img/icons/sf-icons/hard-drive.svg" },
      { id: "airdrop", label: "AirDrop", icon: "/img/icons/sf-icons/airdrop.svg" },
      { id: "network", label: "Network", icon: "/img/icons/sf-icons/network.svg" },
      { id: "trash", label: "Trash", icon: "/img/icons/sf-icons/trash.svg" },
    ],
  },
  {
    title: "Tags",
    items: [
      { id: "tag-red", label: "Red", tagColor: "#FF3B30" },
      { id: "tag-orange", label: "Orange", tagColor: "#FF9500" },
      { id: "tag-blue", label: "Blue", tagColor: "#007AFF" },
      { id: "tag-green", label: "Green", tagColor: "#34C759" },
    ],
  },
];

// ─── File Icon Component ──────────────────────────────────────────────────────
const FileIcon = ({ item, size = 56 }: { item: FileItem; size?: number }) => {
  // A video wears a thumbnail of its picture, as in the real Finder.
  if (item.thumbnail) {
    const width = Math.round(size * 1.2);
    return (
      <span className="finder-thumb" style={{ width }}>
        <Image src={item.thumbnail} alt={item.name} width={width} height={Math.round((width * 9) / 16)} draggable={false} />
      </span>
    );
  }

  // Link files wear the icon of where they go.
  if (item.ext === "webloc") {
    return <Image src={item.icon} alt={item.name} width={size} height={size} style={{ display: "inline-block", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.1))", objectFit: "contain" }} />;
  }

  if (item.kind === "folder") {
    let customImg = "/img/icons/folder-generic.png";
    if (item.id === "repos" || item.id === "projects-folder") {
      customImg = "/img/icons/folder-dock.png";
    } else if (item.id === "home") {
      customImg = "/img/icons/folder-home.png";
    }

    return (
      <Image
        src={customImg}
        alt={item.name}
        width={size}
        height={size}
        style={{ display: "inline-block", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.1))", objectFit: "contain" }}
      />
    );
  }

  let customImg = "/images/plain.png";
  if (["mp3", "wav", "m4a", "flac", "audio"].includes(item.ext || "")) {
    customImg = "/img/icons/audio_Tahoe.png";
  } else if (["mp4", "mov", "avi", "mkv", "video"].includes(item.ext || "")) {
    customImg = "/img/icons/icnsFile_f693c769fe5bb58a3d33adfcd9901ecb_m4a_Tahoe.png";
  } else if (item.ext === "pdf") {
    customImg = "/images/pdf.png";
  } else if (["jpg", "jpeg", "png", "gif", "webp"].includes(item.ext || "")) {
    customImg = "/images/image.png";
  } else if (["txt", "md", "docx", "doc"].includes(item.ext || "")) {
    customImg = "/images/txt.png";
  }

  return (
    <Image
      src={customImg}
      alt={item.name}
      width={size}
      height={size}
      style={{ display: "inline-block", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.1))", objectFit: "contain" }}
    />
  );
};

// ─── Sorting ─────────────────────────────────────────────────────────────────
const SORT_ITEMS: PopUpItem[] = [
  { value: "name", label: "Name" },
  { value: "kind", label: "Kind" },
  { value: "date", label: "Date Modified" },
  { value: "size", label: "Size" },
];

const KINDS: Record<string, string> = {
  pdf: "PDF Document", md: "Markdown Document", txt: "Plain Text", docx: "Word Document", zip: "ZIP Archive",
  jpg: "JPEG Image", jpeg: "JPEG Image", png: "PNG Image", mp3: "MP3 Audio", wav: "WAV Audio", mp4: "MPEG-4 Movie", webloc: "Web Internet Location",
};

const kindLabel = (item: FileItem) => item.kind === "folder" ? "Folder" : KINDS[item.ext ?? ""] ?? "Document";

/** "2.1 MB" → bytes. Folders have no size and sort last. */
function bytes(size?: string): number {
  const match = size?.match(/([\d.]+)\s*(KB|MB|GB|B)\b/i);
  if (!match) return -1;
  const unit = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9 }[match[2].toUpperCase() as "B" | "KB" | "MB" | "GB"];
  return Number(match[1]) * unit;
}

/** "Today", "Yesterday" or "Jun 1" → a time, so newer files sort first. */
function dateValue(date: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date === "Today") return today.getTime();
  if (date === "Yesterday") return today.getTime() - 86_400_000;
  const parsed = Date.parse(`${date} ${today.getFullYear()}`);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Folders first (Finder's "Keep folders on top"), then by the chosen key, then by name. */
function sortBy(items: FileItem[], key: SortKey): FileItem[] {
  const byName = (a: FileItem, b: FileItem) => a.name.localeCompare(b.name, undefined, { numeric: true });
  return [...items].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    if (key === "kind") return kindLabel(a).localeCompare(kindLabel(b)) || byName(a, b);
    if (key === "date") return dateValue(b.date) - dateValue(a.date) || byName(a, b);
    if (key === "size") return bytes(b.size) - bytes(a.size) || byName(a, b);
    return byName(a, b);
  });
}

// ─── Lookups ─────────────────────────────────────────────────────────────────
/** Every item, at any depth. */
const everything = (items: FileItem[]): FileItem[] => items.flatMap((item) => [item, ...everything(item.children ?? [])]);
const findItem = (id: string): FileItem | undefined => everything(FILESYSTEM.home).find((item) => item.id === id);

/** The folders from home down to an item, for jumping straight to it. */
function pathTo(id: string, items: FileItem[] = FILESYSTEM.home, trail: string[] = ["home"]): string[] | undefined {
  if (id === "home") return trail;
  for (const item of items) {
    if (item.id === id) return [...trail, id];
    const found = item.children && pathTo(id, item.children, [...trail, item.id]);
    if (found) return found;
  }
}

const labelFor = (id: string) => (id === "home" ? "Adwaith" : findItem(id)?.name ?? id);
const childrenOf = (id: string): FileItem[] => (id === "home" ? FILESYSTEM.home : findItem(id)?.children ?? []);

const VIEWS: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
  { id: "icons", label: "Icons", icon: <LayoutGrid size={15} strokeWidth={2} /> },
  { id: "list", label: "List", icon: <List size={17} strokeWidth={2} /> },
  { id: "columns", label: "Columns", icon: <Columns3 size={15} strokeWidth={2} /> },
];

const LIST_COLUMNS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "date", label: "Date Modified" },
  { key: "size", label: "Size" },
  { key: "kind", label: "Kind" },
];

// ─── Finder ──────────────────────────────────────────────────────────────────
// Laid out like macOS Tahoe: one toolbar shared with the title bar, a sidebar that floats as an inset
// glass panel with the traffic lights inside it, and a path bar along the bottom.
export default function FinderWindow() {
  // Phones get a simpler Finder: no sidebar (the home folder lists every location) and a trimmed toolbar.
  const { mobile } = useWindow();
  const openApp = useOpenApp();
  const [pathStack, setPathStack] = useState<string[]>(["home"]);
  const [history, setHistory] = useState<{ back: string[][]; forward: string[][] }>({ back: [], forward: [] });
  const [viewMode, setViewMode] = useState<ViewMode>("icons");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<FileItem | null>(null);
  const location = pathStack[pathStack.length - 1];
  const searching = search.trim().length > 0;

  const goTo = (stack: string[]) => { setPathStack(stack); setSelected(null); setPreview(null); };
  /** Opening a folder starts a new branch of history, so Forward is cleared. */
  const visit = (stack: string[]) => {
    if (stack.join("/") === pathStack.join("/")) return;
    setHistory((current) => ({ back: [...current.back, pathStack], forward: [] }));
    goTo(stack);
  };
  const goBack = () => {
    const previous = history.back.at(-1);
    if (!previous) return;
    setHistory((current) => ({ back: current.back.slice(0, -1), forward: [pathStack, ...current.forward] }));
    goTo(previous);
  };
  const goForward = () => {
    const next = history.forward[0];
    if (!next) return;
    setHistory((current) => ({ back: [...current.back, pathStack], forward: current.forward.slice(1) }));
    goTo(next);
  };
  // Phones: Back closes Quick Look, then goes back a folder at a time, then leaves the app.
  usePhoneBack(mobile ? history.back.length : 0, goBack, BACK_LEVEL.page);
  usePhoneBack(mobile && preview !== null, () => setPreview(null), BACK_LEVEL.page);

  // Escape closes Quick Look, as in the real Finder.
  useEffect(() => {
    if (!preview) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setPreview(null); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [preview]);

  const openItem = (item: FileItem) => {
    if (item.kind === "folder") {
      // From search results, go by the folder's real path.
      setSearch("");
      visit(searching ? pathTo(item.id) ?? pathStack : [...pathStack, item.id]);
    } else if (item.video) {
      // Videos open in the Player, which starts them as it opens.
      requestVideo(item.video);
      openApp("player");
    } else if (item.text) {
      setPreview(item);
    } else if (item.href) {
      window.open(item.href, "_blank", "noopener,noreferrer");
    }
  };
  // Phones open things with a tap, like the Files app; elsewhere a click selects and a double-click opens.
  const openers = (item: FileItem) => mobile
    ? { onClick: () => openItem(item) }
    : { onClick: () => setSelected(item.id), onDoubleClick: () => openItem(item) };
  const sidebarClick = (item: SidebarItem) => visit(pathTo(item.id) ?? ["home"]);

  const items = sortBy(
    searching
      ? everything(FILESYSTEM.home).filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase()))
      : childrenOf(location),
    sortKey,
  );

  // ── Toolbar ───────────────────────────────────────────────────────────────
  const toolbar = (
    <div className="finder-toolbar">
      <div className="finder-capsule finder-nav">
        <button type="button" onClick={goBack} disabled={!history.back.length} aria-label="Back" title="Back"><ChevronLeft size={18} strokeWidth={2.2} /></button>
        <button type="button" onClick={goForward} disabled={!history.forward.length} aria-label="Forward" title="Forward"><ChevronRight size={18} strokeWidth={2.2} /></button>
      </div>
      <strong className="finder-title">{searching ? "Searching “This Mac”" : labelFor(location)}</strong>
      <div className="finder-capsule finder-views" role="radiogroup" aria-label="View">
        {VIEWS.filter((view) => !mobile || view.id !== "columns").map((view) => (
          <button key={view.id} type="button" role="radio" aria-checked={viewMode === view.id} aria-label={`as ${view.label}`} title={`as ${view.label}`} onClick={() => setViewMode(view.id)}>
            {view.icon}
          </button>
        ))}
      </div>
      {!mobile && (
        <PullDownButton className="finder-capsule finder-sort" value={sortKey} items={SORT_ITEMS} onChange={(value) => setSortKey(value as SortKey)} ariaLabel="Sort By" heading="Sort By">
          <ArrowDownWideNarrow size={16} strokeWidth={2} />
          <ChevronDown size={11} strokeWidth={2.6} />
        </PullDownButton>
      )}
      <label className="finder-capsule finder-search" data-no-drag>
        <Search size={14} strokeWidth={2.2} aria-hidden="true" />
        <input type="search" placeholder="Search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search" />
      </label>
    </div>
  );

  // ── Sidebar ───────────────────────────────────────────────────────────────
  const sidebar = (
    <nav className="finder-sidebar" aria-label="Sidebar">
      {SIDEBAR_SECTIONS.map((section) => (
        <div key={section.title || "top"} className="finder-sidebar-section">
          {section.title && <h3>{section.title}</h3>}
          {section.items.map((item) => (
            <button key={item.id} type="button" className={`finder-sidebar-item${!searching && location === item.id ? " is-selected" : ""}`} onClick={() => sidebarClick(item)}>
              {item.tagColor
                ? <span className="finder-tag" style={{ background: item.tagColor }} />
                : <span className="finder-sidebar-icon" style={{ "--icon": `url(${item.icon})` } as React.CSSProperties} />}
              <span className="finder-sidebar-label">{item.label}</span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  );

  // ── Views ─────────────────────────────────────────────────────────────────
  const renderIcons = () => (
    <div className="finder-grid">
      {items.map((item) => (
        <button key={item.id} type="button" className={`finder-icon${selected === item.id ? " is-selected" : ""}`} {...openers(item)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); openItem(item); } }}>
          <span className="finder-icon-image"><FileIcon item={item} size={56} /></span>
          <span className="finder-icon-label">{item.name}</span>
        </button>
      ))}
    </div>
  );

  const renderList = () => (
    <div className="finder-list" role="table" aria-label={labelFor(location)}>
      <div className="finder-list-header" role="row">
        {LIST_COLUMNS.map((column) => (
          <button key={column.key} type="button" role="columnheader" className={sortKey === column.key ? "is-sorted" : ""} onClick={() => setSortKey(column.key)}>
            {column.label}
            {sortKey === column.key && <ChevronDown size={11} strokeWidth={2.6} />}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div key={item.id} role="row" className={`finder-list-row${selected === item.id ? " is-selected" : ""}`} {...openers(item)}>
          <span className="finder-list-name" role="cell"><FileIcon item={item} size={18} /><span>{item.name}</span></span>
          <span role="cell">{item.date}</span>
          <span role="cell">{item.size ?? "--"}</span>
          <span role="cell">{kindLabel(item)}</span>
        </div>
      ))}
    </div>
  );

  const renderColumns = () => (
    <div className="finder-columns">
      {pathStack.map((columnId, columnIndex) => {
        const columnItems = sortBy(childrenOf(columnId), sortKey);
        const openChild = pathStack[columnIndex + 1];
        const isLast = columnIndex === pathStack.length - 1;
        return (
          <div key={`${columnId}-${columnIndex}`} className="finder-column">
            {columnItems.length === 0 && <p className="finder-empty">Empty</p>}
            {columnItems.map((item) => (
              <button key={item.id} type="button"
                className={`finder-column-row${item.id === openChild || (isLast && item.id === selected) ? " is-selected" : ""}`}
                onClick={() => {
                  if (item.kind === "folder") { visit([...pathStack.slice(0, columnIndex + 1), item.id]); return; }
                  visit(pathStack.slice(0, columnIndex + 1));
                  setSelected(item.id);
                }}
                onDoubleClick={() => { if (item.kind !== "folder") openItem(item); }}>
                <FileIcon item={item} size={16} />
                <span>{item.name}</span>
                {item.kind === "folder" && <ChevronRight size={13} strokeWidth={2.4} className="finder-column-chevron" />}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );

  const columns = viewMode === "columns" && !searching;
  const content = (
    <div className={`finder-content${columns ? " is-columns" : ""}`} onClick={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      {searching && items.length === 0 ? <p className="finder-empty is-centered">No Results</p>
        : columns ? renderColumns()
          : viewMode === "list" ? renderList()
            : renderIcons()}
    </div>
  );

  // ── Quick Look ────────────────────────────────────────────────────────────
  const quickLook = preview && (
    <div className="finder-quicklook" onClick={(event) => { if (event.target === event.currentTarget) setPreview(null); }}>
      <div className="finder-quicklook-panel" role="dialog" aria-label={preview.name}>
        <header>
          <button type="button" onClick={() => setPreview(null)} aria-label="Close Quick Look" autoFocus><X size={14} strokeWidth={2.4} /></button>
          <strong>{preview.name}</strong>
          {preview.href && <a href={preview.href} target="_blank" rel="noreferrer">Open <ExternalLink size={12} aria-hidden="true" /></a>}
        </header>
        <p>{preview.text}</p>
      </div>
    </div>
  );

  // ── Path bar ──────────────────────────────────────────────────────────────
  const pathbar = (
    <div className="finder-pathbar">
      {pathStack.map((id, index) => (
        <React.Fragment key={id}>
          {index > 0 && <ChevronRight size={11} strokeWidth={2.4} className="finder-pathbar-sep" />}
          <button type="button" onClick={() => visit(pathStack.slice(0, index + 1))} disabled={index === pathStack.length - 1}>{labelFor(id)}</button>
        </React.Fragment>
      ))}
      <span className="finder-status">{items.length} {items.length === 1 ? "item" : "items"}</span>
    </div>
  );

  if (mobile) {
    return (
      <>
        <WindowTitlebar title={searching ? "Search" : labelFor(location)} />
        <div className="finder is-mobile">
          {toolbar}
          <div className="finder-main">{content}{quickLook}</div>
        </div>
      </>
    );
  }

  return (
    <>
      <WindowTitlebar className="finder-titlebar">{toolbar}</WindowTitlebar>
      <div className="finder">
        {sidebar}
        <div className="finder-main">
          {content}
          {pathbar}
          {quickLook}
        </div>
      </div>
    </>
  );
}
