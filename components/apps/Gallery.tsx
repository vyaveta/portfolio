"use client";

// The Gallery, dressed like Photos: shots of Adwaith's projects, the intro video, and the wallpapers this desktop can wear
// (lib/gallery.ts). Open one and it fills the window; swipe, or use the arrow keys, for the ones beside it.

import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent, type UIEvent } from "react";
import Image from "next/image";
import { AppWindow, Check, ChevronLeft, ChevronRight, Film, Images, Monitor, Play, SquareStack, ZoomIn, ZoomOut, type LucideProps } from "lucide-react";
import { WindowTitlebar, useOpenApp, useWindow } from "@/components/window-manager/window";
import { PHOTOS, type AlbumId, type Photo } from "@/lib/gallery";
import { reducedMotion } from "@/lib/motion";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { requestPlace, usePlaceRequest } from "@/lib/places";
import { requestVideo } from "@/lib/player";
import { updateSettings, useIsDark, useSettings } from "@/lib/settings";

const ALBUMS: { id: AlbumId; label: string; icon: ComponentType<LucideProps> }[] = [
  { id: "library", label: "Library", icon: Images },
  { id: "projects", label: "Projects", icon: AppWindow },
  { id: "videos", label: "Videos", icon: Film },
  { id: "wallpapers", label: "Wallpapers", icon: Monitor },
];

const photosIn = (album: AlbumId) => PHOTOS.filter((photo) => album === "library" || photo.album === album);

/** One picture at full size, with the others in the album a swipe to either side. */
function Viewer({ photos, start, sourceOf, onMove }: { photos: Photo[]; start: number; sourceOf: (photo: Photo) => string; onMove: (index: number) => void }) {
  const { mobile } = useWindow();
  const openApp = useOpenApp();
  const { wallpaper } = useSettings();
  const stripRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const photo = photos[index];

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    strip.scrollTo({ left: start * strip.clientWidth, behavior: "instant" });
    strip.focus({ preventScroll: true });
    // Resizing the window would leave the strip between two pictures.
    const observer = new ResizeObserver(() => strip.scrollTo({ left: Math.round(Number(strip.dataset.index)) * strip.clientWidth, behavior: "instant" }));
    observer.observe(strip);
    return () => observer.disconnect();
  }, [start]);

  const go = (to: number) => {
    const strip = stripRef.current;
    if (strip && photos[to]) strip.scrollTo({ left: to * strip.clientWidth, behavior: reducedMotion() ? "instant" : "smooth" });
  };
  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const at = Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth);
    if (at === index || !photos[at]) return;
    setIndex(at);
    onMove(at);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    go(index + step);
  };

  const isWallpaper = photo.wallpaper !== undefined;
  const inUse = isWallpaper && photo.wallpaper === wallpaper;
  return (
    <div className="gallery-viewer" onKeyDown={onKeyDown}>
      <div ref={stripRef} className="gallery-strip" data-index={index} tabIndex={-1} onScroll={onScroll} role="group" aria-label={`${photo.name}, ${index + 1} of ${photos.length}`}>
        {photos.map((item, at) => (
          <figure key={item.id}>
            {/* The ones either side are ready before they're swiped to; the rest wait. */}
            {Math.abs(at - index) < 2 && <Image src={sourceOf(item)} alt={item.name} fill sizes="(max-width: 700px) 100vw, 1200px" loading="eager" draggable={false} />}
            {item.video && (
              <button type="button" className="gallery-play" onClick={() => { requestVideo(item.video!.id, { at: item.video!.at }); openApp("player"); }} aria-label={`Play ${item.name}`}>
                <Play size={30} fill="currentColor" strokeWidth={0} />
              </button>
            )}
          </figure>
        ))}
      </div>
      {!mobile && index > 0 && <button type="button" className="gallery-step is-back" onClick={() => go(index - 1)} aria-label="Previous"><ChevronLeft size={22} /></button>}
      {!mobile && index < photos.length - 1 && <button type="button" className="gallery-step" onClick={() => go(index + 1)} aria-label="Next"><ChevronRight size={22} /></button>}
      <div className="gallery-caption">
        <span><strong>{photo.name}</strong><small>{photo.detail}</small></span>
        {isWallpaper && (
          <button type="button" className="gallery-action" disabled={inUse} onClick={() => updateSettings({ wallpaper: photo.wallpaper })}>
            {inUse ? <><Check size={15} strokeWidth={2.6} />Your Wallpaper</> : "Set as Wallpaper"}
          </button>
        )}
        {photo.project && (
          <button type="button" className="gallery-action" onClick={() => { requestPlace("app-store", photo.project!); openApp("app-store"); }}>View Project</button>
        )}
      </div>
    </div>
  );
}

export default function Gallery() {
  const { mobile } = useWindow();
  const dark = useIsDark();
  const [album, setAlbum] = useState<AlbumId>("library");
  const [selected, setSelected] = useState<string | null>(null);
  /** The picture that's open, and the one it was opened at (the viewer keeps its own place after that). */
  const [viewing, setViewing] = useState<{ start: number; now: number } | null>(null);
  const [size, setSize] = useState(170);
  const gridRef = useRef<HTMLUListElement>(null);

  const photos = photosIn(album);
  const sourceOf = (photo: Photo) => (dark && photo.dark ? photo.dark : photo.src);
  const show = (next: AlbumId) => { setViewing(null); setSelected(null); setAlbum(next); };
  const open = (index: number) => { setSelected(photos[index].id); setViewing({ start: index, now: index }); };
  const close = () => setViewing(null);
  usePhoneBack(mobile && viewing !== null, close, BACK_LEVEL.page);
  usePlaceRequest("photos", (place) => { if (ALBUMS.some((item) => item.id === place)) show(place as AlbumId); });

  // Arrow keys move through the grid as it's laid out, and Return or Space opens the one that's selected.
  const onGridKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const grid = event.currentTarget;
    const across = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = photos.findIndex((photo) => photo.id === selected);
    const next = index < 0 ? 0 : index + step;
    if (!photos[next]) return;
    setSelected(photos[next].id);
    grid.querySelectorAll<HTMLElement>("button")[next]?.focus();
  };
  // Leaving a picture puts the keyboard back on it in the grid.
  useEffect(() => {
    if (!viewing) gridRef.current?.querySelector<HTMLElement>("[aria-pressed='true']")?.focus({ preventScroll: true });
  }, [viewing]);

  const title = ALBUMS.find((item) => item.id === album)!.label;
  return (
    <>
      <WindowTitlebar className={`gallery-titlebar${viewing ? " is-viewing" : ""}`}>
        {viewing && <button type="button" className="gallery-back" onClick={close} aria-label={`Back to ${title}`}><ChevronLeft size={mobile ? 24 : 18} strokeWidth={2.2} /></button>}
        <strong className="gallery-title">{viewing ? photos[viewing.now]?.name : title}</strong>
        {!mobile && !viewing && (
          <label className="gallery-zoom">
            <ZoomOut size={14} aria-hidden="true" />
            <input type="range" min={110} max={300} value={size} onChange={(event) => setSize(Number(event.target.value))} aria-label="Thumbnail size" style={{ "--fill": `${((size - 110) / 190) * 100}%` } as CSSProperties} />
            <ZoomIn size={14} aria-hidden="true" />
          </label>
        )}
        {!mobile && viewing && <span className="gallery-count">{viewing.now + 1} of {photos.length}</span>}
      </WindowTitlebar>

      <div className="gallery-layout">
        {!mobile && (
          <aside className="gallery-sidebar">
            <h4>Photos</h4>
            {ALBUMS.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" className={`gallery-nav${album === id ? " is-selected" : ""}`} onClick={() => show(id)}>
                <Icon size={16} />{label}<small>{photosIn(id).length}</small>
              </button>
            ))}
          </aside>
        )}

        <main className="gallery-content" hidden={viewing !== null} onClick={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          {mobile && <h1>{title}<small>{photos.length} {photos.length === 1 ? "item" : "items"}</small></h1>}
          <ul ref={gridRef} className="gallery-grid" style={{ "--thumb": `${size}px` } as CSSProperties} onKeyDown={onGridKey}>
            {photos.map((photo, index) => (
              <li key={photo.id}>
                {/* As in Photos on the Mac, a click selects and a double-click opens. A phone opens with a tap. */}
                <button
                  type="button"
                  aria-label={photo.name}
                  aria-pressed={mobile ? undefined : selected === photo.id}
                  onClick={(event) => { if (mobile || event.detail === 0) open(index); else setSelected(photo.id); }}
                  onDoubleClick={() => open(index)}
                >
                  <Image src={sourceOf(photo)} alt="" fill sizes={mobile ? "33vw" : "300px"} draggable={false} />
                  {photo.video?.length && <span className="gallery-length"><Play size={9} fill="currentColor" strokeWidth={0} />{photo.video.length}</span>}
                </button>
              </li>
            ))}
          </ul>
          {!mobile && <p className="gallery-total"><SquareStack size={13} />{photos.length} {photos.length === 1 ? "item" : "items"}</p>}
        </main>
        {viewing && <Viewer key={`${album}-${viewing.start}`} photos={photos} start={viewing.start} sourceOf={sourceOf} onMove={(now) => { setSelected(photos[now].id); setViewing((view) => view && { ...view, now }); }} />}
      </div>

      {mobile && !viewing && (
        <nav className="gallery-tabs" aria-label="Albums">
          {ALBUMS.map(({ id, label }) => <button key={id} type="button" className={album === id ? "is-selected" : undefined} aria-current={album === id ? "page" : undefined} onClick={() => show(id)}>{label}</button>)}
        </nav>
      )}
    </>
  );
}
