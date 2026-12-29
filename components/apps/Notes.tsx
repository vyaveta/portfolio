"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import {
  ChevronLeft,
  Folder,
  ListChecks,
  PanelLeft,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  SquarePen,
  Trash2,
  X,
  type LucideProps,
} from "lucide-react";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { usePlaceRequest } from "@/lib/places";
import { companyName, EDUCATION, EXPERIENCE, PROJECTS, SKILLS, SUMMARY } from "@/constants/resume";

// ─── Data ────────────────────────────────────────────────────────────────────
type FolderId = "all" | "portfolio" | "personal" | "deleted";

interface Note {
  id: string;
  title: string;
  body: string;
  folder: Exclude<FolderId, "all" | "deleted">;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  /** Set while the note is in Recently Deleted. */
  deletedAt?: number;
}

// v2: the starter notes now come from the résumé.
const STORAGE_KEY = "macos-portfolio:notes-v2";
const OLD_STORAGE_KEY = "macos-portfolio:notes";
const OLD_STARTERS = ["welcome", "learning", "ideas", "stack", "reading"];
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const FOLDERS: { id: FolderId; name: string; icon: ComponentType<LucideProps> }[] = [
  { id: "all", name: "All iCloud Notes", icon: Folder },
  { id: "portfolio", name: "Portfolio", icon: Folder },
  { id: "personal", name: "Personal", icon: Folder },
  { id: "deleted", name: "Recently Deleted", icon: Trash2 },
];

const seedNotes = (): Note[] => {
  const now = Date.now();
  const note = (id: string, title: string, body: string, folder: Note["folder"], age: number, pinned = false): Note =>
    ({ id, title, body, folder, pinned, createdAt: now - age, updatedAt: now - age });
  return [
    note("welcome", "Hi, I'm Adwaith 👋",
      "Welcome to my portfolio, built to feel like a Mac.\n\nHave a look around:\n• Portfolio (Finder) has my projects\n• Resume has my experience, with the PDF\n• Skills (Terminal) lists what I work with\n• Contact has how to reach me\n\nThese notes are yours too: edit them, pin them or write new ones. They're saved in this browser.",
      "portfolio", 2 * HOUR, true),
    note("about", "About me", SUMMARY, "portfolio", 5 * HOUR),
    note("experience", "Work experience",
      EXPERIENCE.map((job) => `${companyName(job)} · ${job.from} – ${job.to}\n${job.role}, ${job.place}`).join("\n\n"),
      "portfolio", 26 * HOUR),
    note("projects", "Projects",
      PROJECTS.map((project) => `• ${project.name}: ${project.summary}\n${project.url}`).join("\n\n"),
      "portfolio", 3 * DAY),
    note("stack", "My stack",
      SKILLS.map((group) => `${group.category}: ${group.items.join(", ")}`).join("\n"),
      "portfolio", 9 * DAY),
    note("learning", "Currently learning",
      EDUCATION.map((item) => `○ ${item.course}\n${item.school}, ${item.from} – ${item.to}`).join("\n\n"),
      "personal", 40 * DAY),
  ];
};

/** Notes from before the résumé update: drop the starter ones nobody changed, keep the rest. */
const upgrade = (notes: Note[]) => {
  const kept = notes.filter((note) => !(OLD_STARTERS.includes(note.id) && note.updatedAt === note.createdAt && !note.deletedAt));
  return [...kept, ...seedNotes().filter((seed) => !kept.some((note) => note.id === seed.id))];
};

const loadNotes = (): Note[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored) as Note[];
    const old = localStorage.getItem(OLD_STORAGE_KEY);
    if (old) return upgrade(JSON.parse(old) as Note[]);
  } catch {
    // Fall through to the starter notes.
  }
  return seedNotes();
};

// ─── Dates ───────────────────────────────────────────────────────────────────
const startOfDay = (time: number) => { const date = new Date(time); date.setHours(0, 0, 0, 0); return date.getTime(); };

/** Section a note is listed under, like macOS Notes. */
function dateGroup(time: number): string {
  const today = startOfDay(Date.now());
  if (time >= today) return "Today";
  if (time >= today - DAY) return "Yesterday";
  if (time >= today - 7 * DAY) return "Previous 7 Days";
  if (time >= today - 30 * DAY) return "Previous 30 Days";
  const date = new Date(time);
  return date.getFullYear() === new Date().getFullYear()
    ? date.toLocaleDateString(undefined, { month: "long" })
    : String(date.getFullYear());
}

/** Short date shown in the note list. */
function listDate(time: number): string {
  const today = startOfDay(Date.now());
  const date = new Date(time);
  if (time >= today) return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (time >= today - DAY) return "Yesterday";
  if (time >= today - 7 * DAY) return date.toLocaleDateString(undefined, { weekday: "long" });
  return date.toLocaleDateString(undefined, { day: "numeric", month: "numeric", year: "2-digit" });
}

const fullDate = (time: number) =>
  new Date(time).toLocaleString(undefined, { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

const preview = (note: Note) => note.body.split("\n").map((line) => line.trim()).find(Boolean) ?? "No additional text";

// ─── App ─────────────────────────────────────────────────────────────────────
export default function Notes() {
  const { mobile, focused } = useWindow();
  // Windows only mount in the browser, so reading localStorage here is safe.
  const [notes, setNotes] = useState<Note[]>(loadNotes);
  const [folder, setFolder] = useState<FolderId>("all");
  const [selectedId, setSelectedId] = useState<string | null>(() => notes.find((note) => !note.deletedAt)?.id ?? null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [mobileView, setMobileView] = useState<"folders" | "list" | "editor">("list");
  // Phones: Back does what the back button at the top left does (note → list → folders), then leaves.
  usePhoneBack(mobile ? { folders: 0, list: 1, editor: 2 }[mobileView] : 0, () => setMobileView((view) => (view === "editor" ? "list" : "folders")), BACK_LEVEL.page);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(notes)); } catch { /* storage full or private mode */ }
  }, [notes]);

  const inFolder = (note: Note, id: FolderId) =>
    id === "deleted" ? Boolean(note.deletedAt) : !note.deletedAt && (id === "all" || note.folder === id);

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    return notes
      .filter((note) => inFolder(note, folder))
      .filter((note) => !text || `${note.title}\n${note.body}`.toLowerCase().includes(text))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, folder, query]);

  const sections = useMemo(() => {
    const result: { label: string; notes: Note[] }[] = [];
    const pinned = folder === "deleted" ? [] : visible.filter((note) => note.pinned);
    if (pinned.length) result.push({ label: "Pinned", notes: pinned });
    for (const note of visible) {
      if (pinned.includes(note)) continue;
      const label = dateGroup(note.updatedAt);
      const section = result.find((item) => item.label === label);
      if (section) section.notes.push(note);
      else result.push({ label, notes: [note] });
    }
    return result;
  }, [visible, folder]);

  const selected = visible.find((note) => note.id === selectedId) ?? null;
  const inTrash = folder === "deleted";

  const update = (id: string, patch: Partial<Note>, touch = true) =>
    setNotes((all) => all.map((note) => (note.id === id ? { ...note, ...patch, ...(touch ? { updatedAt: Date.now() } : {}) } : note)));

  /** Like macOS, a new note you leave without typing anything is thrown away. */
  const dropEmptyNotes = (keepId: string | null) =>
    setNotes((all) => all.filter((note) => note.id === keepId || note.deletedAt || note.title.trim() || note.body.trim()));

  const openFolder = (id: FolderId) => {
    dropEmptyNotes(null);
    setFolder(id);
    setSelectedId(notes.filter((note) => inFolder(note, id) && (note.deletedAt || note.title.trim() || note.body.trim())).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id ?? null);
    if (mobile) setMobileView("list");
  };

  const selectNote = (id: string) => {
    if (id !== selectedId) dropEmptyNotes(id);
    setSelectedId(id);
    if (mobile) setMobileView("editor");
  };

  const createNote = () => {
    const now = Date.now();
    const note: Note = { id: `note-${now}`, title: "", body: "", folder: folder === "personal" ? "personal" : "portfolio", pinned: false, createdAt: now, updatedAt: now };
    setNotes((all) => [note, ...all.filter((item) => item.deletedAt || item.title.trim() || item.body.trim())]);
    if (inTrash) setFolder("all");
    setQuery("");
    setSelectedId(note.id);
    if (mobile) setMobileView("editor");
    requestAnimationFrame(() => titleRef.current?.focus());
  };
  // "New Note" from the shortcuts on Notes' icon.
  usePlaceRequest("notes", (place) => { if (place === "new") createNote(); });

  /** Moves a note to Recently Deleted, or removes it for good from there. */
  const deleteNote = (note: Note) => {
    const index = visible.indexOf(note);
    const next = visible[index + 1] ?? visible[index - 1] ?? null;
    if (note.deletedAt) setNotes((all) => all.filter((item) => item.id !== note.id));
    else update(note.id, { deletedAt: Date.now(), pinned: false }, false);
    setSelectedId(next?.id ?? null);
    if (mobile) setMobileView("list");
  };

  const recoverNote = (note: Note) => {
    update(note.id, { deletedAt: undefined }, false);
    const index = visible.indexOf(note);
    setSelectedId((visible[index + 1] ?? visible[index - 1])?.id ?? null);
  };

  const insertChecklist = () => {
    const textarea = bodyRef.current;
    if (!selected || inTrash || !textarea) return;
    const { selectionStart, value } = textarea;
    const lineStart = value.lastIndexOf("\n", selectionStart - 1) + 1;
    const body = `${value.slice(0, lineStart)}○ ${value.slice(lineStart)}`;
    update(selected.id, { body });
    requestAnimationFrame(() => { textarea.focus(); textarea.setSelectionRange(selectionStart + 2, selectionStart + 2); });
  };

  /** Clicking a ○/✓ box at the start of a line ticks it, like a checklist. */
  const toggleCheckbox = () => {
    const textarea = bodyRef.current;
    if (!selected || inTrash || !textarea || textarea.selectionStart !== textarea.selectionEnd) return;
    const position = textarea.selectionStart;
    const value = textarea.value;
    const lineStart = value.lastIndexOf("\n", position - 1) + 1;
    const mark = value[lineStart];
    if (position - lineStart > 1 || (mark !== "○" && mark !== "✓")) return;
    update(selected.id, { body: value.slice(0, lineStart) + (mark === "○" ? "✓" : "○") + value.slice(lineStart + 1) });
    requestAnimationFrame(() => textarea.setSelectionRange(position, position));
  };

  // ⌥N for a new note while the window is focused (⌘N belongs to the browser).
  useEffect(() => {
    if (!focused) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.altKey && event.code === "KeyN") { event.preventDefault(); createNote(); }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });

  const counts = (id: FolderId) => notes.filter((note) => inFolder(note, id)).length;
  const folderName = FOLDERS.find((item) => item.id === folder)?.name ?? "Notes";
  const sidebarVisible = mobile ? mobileView === "folders" : showSidebar;
  const listVisible = !mobile || mobileView === "list";
  const editorVisible = !mobile || mobileView === "editor";

  return (
    <>
      <WindowTitlebar className={`notes-titlebar${showSidebar && !mobile ? " has-sidebar" : ""}`}>
        {mobile ? (
          <div className="notes-toolbar is-mobile">
            {mobileView === "list" && <button type="button" className="notes-back" onClick={() => setMobileView("folders")}><ChevronLeft size={18} />Folders</button>}
            {mobileView === "editor" && <button type="button" className="notes-back" onClick={() => setMobileView("list")}><ChevronLeft size={18} />{folderName}</button>}
            <span className="notes-toolbar-spacer" />
            {mobileView !== "folders" && <button type="button" className="notes-tool" onClick={createNote} aria-label="New Note"><SquarePen size={18} /></button>}
          </div>
        ) : (
          <div className="notes-toolbar">
            <button type="button" className="notes-tool notes-sidebar-toggle" onClick={() => setShowSidebar((value) => !value)} aria-label={showSidebar ? "Hide folders" : "Show folders"} title={showSidebar ? "Hide folders" : "Show folders"}>
              <PanelLeft size={17} />
            </button>
            <div className="notes-toolbar-list">
              <strong>{folderName}</strong>
              <small>{visible.length} {visible.length === 1 ? "note" : "notes"}</small>
            </div>
            <div className="notes-toolbar-editor">
              <button type="button" className="notes-tool" onClick={() => selected && deleteNote(selected)} disabled={!selected} aria-label="Delete note" title={inTrash ? "Delete permanently" : "Delete"}>
                <Trash2 size={17} />
              </button>
              <button type="button" className="notes-tool" onClick={createNote} aria-label="New Note" title="New Note (⌥N)">
                <SquarePen size={17} />
              </button>
              <span className="notes-toolbar-divider" />
              <button type="button" className="notes-tool" onClick={insertChecklist} disabled={!selected || inTrash} aria-label="Checklist" title="Checklist">
                <ListChecks size={17} />
              </button>
              <button type="button" className={`notes-tool${selected?.pinned ? " is-active" : ""}`} onClick={() => selected && update(selected.id, { pinned: !selected.pinned }, false)} disabled={!selected || inTrash} aria-label={selected?.pinned ? "Unpin note" : "Pin note"} title={selected?.pinned ? "Unpin" : "Pin"}>
                {selected?.pinned ? <PinOff size={17} /> : <Pin size={17} />}
              </button>
              <span className="notes-toolbar-spacer" />
              {searchOpen ? (
                <label className="notes-search">
                  <Search size={13} />
                  <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search notes"
                    onKeyDown={(event) => { if (event.key === "Escape") { setQuery(""); setSearchOpen(false); } }} />
                  {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={11} /></button>}
                </label>
              ) : (
                <button type="button" className="notes-tool" onClick={() => setSearchOpen(true)} aria-label="Search" title="Search"><Search size={17} /></button>
              )}
            </div>
          </div>
        )}
      </WindowTitlebar>

      <div className="notes-layout">
        {sidebarVisible && (
          <aside className="notes-folders" aria-label="Folders">
            <h4>iCloud</h4>
            {FOLDERS.map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.id} type="button" className={`notes-folder-row${folder === item.id && !mobile ? " is-selected" : ""}`} onClick={() => openFolder(item.id)}>
                  <Icon size={15} />
                  <span>{item.name}</span>
                  <small>{counts(item.id)}</small>
                </button>
              );
            })}
          </aside>
        )}

        {listVisible && (
          <section className="notes-list" aria-label={folderName}>
            {mobile && (
              <label className="notes-search is-mobile">
                <Search size={13} />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search notes" />
              </label>
            )}
            {sections.map((section) => (
              <div key={section.label} className="notes-list-section">
                <h4>{section.label === "Pinned" && <Pin size={11} />}{section.label}</h4>
                {section.notes.map((note) => (
                  <button key={note.id} type="button" className={`notes-row${note.id === selected?.id ? " is-selected" : ""}`} onClick={() => selectNote(note.id)}>
                    <strong>{note.title || "New Note"}</strong>
                    <span><time>{listDate(note.updatedAt)}</time>{preview(note)}</span>
                  </button>
                ))}
              </div>
            ))}
            {visible.length === 0 && (
              <p className="notes-list-empty">{query ? "No Results" : inTrash ? "No notes in Recently Deleted" : "No Notes"}</p>
            )}
            {inTrash && visible.length > 0 && <p className="notes-list-footnote">Notes are kept here until you delete them.</p>}
          </section>
        )}

        {editorVisible && (
          <article className="notes-editor">
            {selected ? (
              <>
                <time className="notes-editor-date">{fullDate(selected.updatedAt)}</time>
                {inTrash && (
                  <div className="notes-trash-banner">
                    <span>This note is in Recently Deleted.</span>
                    <button type="button" onClick={() => recoverNote(selected)}><RotateCcw size={12} />Recover</button>
                  </div>
                )}
                <input
                  ref={titleRef}
                  className="notes-title-input"
                  value={selected.title}
                  readOnly={inTrash}
                  placeholder="Title"
                  aria-label="Note title"
                  onChange={(event) => update(selected.id, { title: event.target.value })}
                  onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); bodyRef.current?.focus(); } }}
                />
                <textarea
                  ref={bodyRef}
                  className="notes-body-input"
                  value={selected.body}
                  readOnly={inTrash}
                  placeholder="Start writing…"
                  aria-label="Note text"
                  spellCheck
                  onChange={(event) => update(selected.id, { body: event.target.value })}
                  onClick={toggleCheckbox}
                />
              </>
            ) : (
              <div className="notes-editor-empty">
                <p>No Note Selected</p>
                {!inTrash && <button type="button" onClick={createNote}><SquarePen size={14} />New Note</button>}
              </div>
            )}
          </article>
        )}
      </div>
    </>
  );
}
