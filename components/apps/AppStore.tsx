"use client";

// The App Store, stocked with Adwaith's own projects: the ones on the résumé (constants/resume.ts), with the icons and
// screenshots in constants/project-art.ts. Open leads to the live site, the code or the post, whichever a project has.
// On the Mac it's a sidebar and a page beside it; on a phone, tabs along the bottom and pages that slide in.

import { useState, type ComponentType, type UIEvent } from "react";
import Image from "next/image";
import { Check, ChevronLeft, ChevronRight, CodeXml, Copy, Globe, Hammer, Link2, Play, Search, Star, UserRound, type LucideProps } from "lucide-react";
import ProjectIcon from "@/components/project-icon";
import { useClock } from "@/components/widgets/use-clock";
import { WindowTitlebar, useOpenApp, useWindow } from "@/components/window-manager/window";
import { projectArt } from "@/constants/project-art";
import { PROFILE, shortUrl } from "@/constants/profile";
import { PROJECTS, type ResumeProject } from "@/constants/resume";
import { timestamp, videoForProject, type VideoItem } from "@/constants/videos";
import { copyText } from "@/lib/contact";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { usePlaceRequest } from "@/lib/places";
import { requestVideo } from "@/lib/player";

type View = "discover" | "live" | "code" | "search";

const VIEWS: { id: View; label: string; /** Its tab on a phone. */ tab: string; icon: ComponentType<LucideProps> }[] = [
  { id: "discover", label: "Discover", tab: "Today", icon: Star },
  { id: "live", label: "Live Sites", tab: "Live Sites", icon: Globe },
  { id: "code", label: "Source Code", tab: "Code", icon: CodeXml },
  { id: "search", label: "Search", tab: "Search", icon: Search },
];

/** What the button says, and what's on the other end. */
const LINKS: Record<ResumeProject["link"], { button: string; place: string; icon: ComponentType<LucideProps> }> = {
  "Live Site": { button: "Open", place: "Web", icon: Globe },
  GitHub: { button: "Code", place: "GitHub", icon: CodeXml },
  "LinkedIn Post": { button: "View", place: "LinkedIn", icon: Link2 },
};

const inView: Record<Exclude<View, "search">, (project: ResumeProject) => boolean> = {
  discover: () => true,
  live: (project) => project.link === "Live Site",
  code: (project) => project.link === "GitHub",
};

function searchProjects(query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return PROJECTS.filter((project) => {
    const text = [project.name, project.summary, projectArt(project.id).category, ...project.tech, ...project.keywords].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

// ─── Pieces ──────────────────────────────────────────────────────────────────
function GetButton({ project }: { project: ResumeProject }) {
  return (
    <a className="store-get" href={project.url} target="_blank" rel="noopener noreferrer" aria-label={`${LINKS[project.link].button} ${project.name} (${LINKS[project.link].place}, in a new tab)`}>
      {LINKS[project.link].button}
    </a>
  );
}

function AppList({ projects, onOpen }: { projects: ResumeProject[]; onOpen: (id: string) => void }) {
  return (
    <ul className="store-list">
      {projects.map((project) => (
        <li key={project.id} className="store-row">
          <button type="button" className="store-row-main" onClick={() => onOpen(project.id)}>
            <ProjectIcon id={project.id} size={62} />
            <span><strong>{project.name}</strong><small>{project.summary}</small></span>
          </button>
          <GetButton project={project} />
        </li>
      ))}
    </ul>
  );
}

/** The big card on the front page: the project with a video. */
function Feature({ project, video, onOpen, onPlay }: { project: ResumeProject; video: VideoItem; onOpen: (id: string) => void; onPlay: (at?: number) => void }) {
  const { poster } = projectArt(project.id);
  return (
    <article className="store-feature">
      {/* The whole card leads to its page; the buttons sit on top of it. */}
      <button type="button" className="store-feature-link" onClick={() => onOpen(project.id)} aria-label={`${video.title}: ${video.tagline}`} />
      {poster && <Image src={poster} alt="" width={1280} height={720} sizes="(max-width: 700px) 92vw, 560px" loading="eager" />}
      <div className="store-feature-text">
        <p>Featured Project</p>
        <h2>{video.tagline}</h2>
        <button type="button" className="store-watch" onClick={() => onPlay()}><Play size={13} fill="currentColor" strokeWidth={0} />Watch the Intro</button>
      </div>
      <div className="store-feature-bar">
        <ProjectIcon id={project.id} size={44} />
        <span><strong>{project.name}</strong><small>{video.title}</small></span>
        <GetButton project={project} />
      </div>
    </article>
  );
}

// ─── A project's page ────────────────────────────────────────────────────────
function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!(await copyText(url))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button type="button" className="store-copy" onClick={copy} aria-label="Copy link" title="Copy Link">
      {copied ? <Check size={17} strokeWidth={2.4} /> : <Copy size={16} strokeWidth={2.2} />}
      <span className="sr-only" role="status">{copied ? "Link copied" : ""}</span>
    </button>
  );
}

function ProjectPage({ project, onOpen, onPlay }: { project: ResumeProject; onOpen: (id: string) => void; onPlay: (video: VideoItem, at?: number) => void }) {
  const art = projectArt(project.id);
  const video = videoForProject(project.id);
  const link = LINKS[project.link];
  const Category = art.icon;
  return (
    <article className="store-page">
      <header className="store-head">
        <ProjectIcon id={project.id} size={118} className="is-large" />
        <div>
          <h1>{project.name}</h1>
          <p>{project.summary}</p>
          <div className="store-head-actions"><GetButton project={project} /><CopyLink url={project.url} /></div>
        </div>
      </header>

      <dl className="store-facts">
        <div><dt>Category</dt><dd><Category size={22} strokeWidth={2} aria-hidden="true" />{art.category}</dd></div>
        <div><dt>Developer</dt><dd><UserRound size={22} strokeWidth={2} aria-hidden="true" />{PROFILE.firstName}</dd></div>
        <div><dt>Available On</dt><dd><link.icon size={22} strokeWidth={2} aria-hidden="true" />{link.place}</dd></div>
        <div><dt>Built With</dt><dd><b>{project.tech.length}</b>{project.tech.length === 1 ? "Tool" : "Tools"}</dd></div>
      </dl>

      {video && (
        <section>
          <h2>Preview</h2>
          <div className="store-shots">
            <button type="button" className="store-shot is-video" onClick={() => onPlay(video)} aria-label={`Watch the intro, ${timestamp(video.duration)}`}>
              <Image src={video.poster} alt="" width={1280} height={720} sizes="(max-width: 700px) 80vw, 420px" />
              <span className="store-shot-play"><Play size={22} fill="currentColor" strokeWidth={0} /></span>
              <small>Watch the intro · {timestamp(video.duration)}</small>
            </button>
            {/* Each one is a moment in the video: it plays from there. */}
            {art.shots?.map((shot) => (
              <button key={shot.src} type="button" className="store-shot" onClick={() => onPlay(video, shot.at)} aria-label={`${shot.caption}. Play the video from here`}>
                <Image src={shot.src} alt="" width={1280} height={720} sizes="(max-width: 700px) 80vw, 420px" />
                <small>{shot.caption}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {art.about && <section><h2>About</h2><p className="store-about">{art.about}</p></section>}

      <section>
        <h2>Built With</h2>
        <ul className="store-tech">{project.tech.map((tech) => <li key={tech}>{tech}</li>)}</ul>
      </section>

      <section>
        <h2>Information</h2>
        <dl className="store-info">
          <div><dt>Developer</dt><dd>{PROFILE.name}</dd></div>
          <div><dt>Category</dt><dd>{art.category}</dd></div>
          <div><dt>{project.link}</dt><dd><a href={project.url} target="_blank" rel="noopener noreferrer">{shortUrl(project.url).split("/")[0]}</a></dd></div>
        </dl>
      </section>

      <section>
        <h2>More by {PROFILE.firstName}</h2>
        <AppList projects={PROJECTS.filter((other) => other.id !== project.id).slice(0, 4)} onOpen={onOpen} />
      </section>
    </article>
  );
}

// ─── App ─────────────────────────────────────────────────────────────────────
export default function AppStore() {
  const { mobile } = useWindow();
  const openApp = useOpenApp();
  const now = useClock();
  const [view, setView] = useState<View>("discover");
  const [query, setQuery] = useState("");
  /** The project pages opened on top of the list, the last one showing. */
  const [stack, setStack] = useState<string[]>([]);
  const [scrolled, setScrolled] = useState(false);

  const project = PROJECTS.find((item) => item.id === stack.at(-1));
  const open = (id: string) => { setScrolled(false); setStack((pages) => (pages.at(-1) === id ? pages : [...pages, id])); };
  const back = () => { setScrolled(false); setStack((pages) => pages.slice(0, -1)); };
  const show = (next: View) => { setScrolled(false); setStack([]); setView(next); };
  const play = (video: VideoItem, at?: number) => { requestVideo(video.id, { at }); openApp("player"); };
  usePhoneBack(mobile ? stack.length : 0, back, BACK_LEVEL.page);
  // Spotlight and the shortcuts on the App Store's icon open it at a project.
  usePlaceRequest("app-store", (id) => { if (PROJECTS.some((item) => item.id === id)) open(id); });

  const featured = PROJECTS.find((item) => videoForProject(item.id));
  const video = featured && videoForProject(featured.id);
  const current = VIEWS.find((item) => item.id === view)!;
  const results = searchProjects(query);
  const onScroll = (event: UIEvent<HTMLElement>) => setScrolled(event.currentTarget.scrollTop > (project ? 96 : 40));

  const searchField = (
    <label className="store-search">
      <Search size={mobile ? 17 : 13} />
      <input
        type="search" value={query} placeholder={mobile ? "Projects, Tools and More" : "Search"} aria-label="Search projects" autoComplete="off"
        onChange={(event) => { setQuery(event.target.value); if (!mobile) show(event.target.value.trim() ? "search" : "discover"); }}
      />
    </label>
  );

  return (
    <>
      <WindowTitlebar className={`store-titlebar${scrolled ? " is-scrolled" : ""}`}>
        {project && (
          <button type="button" className="store-back" onClick={back} aria-label="Back"><ChevronLeft size={mobile ? 24 : 18} strokeWidth={2.2} /></button>
        )}
        <span className="store-bar-title" aria-hidden="true">{project ? <><ProjectIcon id={project.id} size={28} />{!mobile && project.name}</> : mobile ? current.tab : current.label}</span>
        {project && <span className="store-bar-get" inert={!scrolled}><GetButton project={project} /></span>}
      </WindowTitlebar>

      <div className="store-layout">
        {!mobile && (
          <aside className="store-sidebar">
            {searchField}
            {VIEWS.filter((item) => item.id !== "search").map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" className={`store-nav${view === id && !project ? " is-selected" : ""}`} onClick={() => { setQuery(""); show(id); }}><Icon size={16} />{label}</button>
            ))}
            <button type="button" className="store-account" onClick={() => openApp("contact")}>
              <span aria-hidden="true">{PROFILE.initials}</span>{PROFILE.firstName}
            </button>
          </aside>
        )}

        {/* The list stays where it was scrolled to while a project's page is on top of it. */}
        <main className="store-content" hidden={Boolean(project)} onScroll={onScroll}>
          <div className="store-heading">
            {mobile && view === "discover" && <p>{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>}
            <h1>{mobile ? current.tab : view === "search" ? `Results for “${query.trim()}”` : current.label}</h1>
          </div>
          {view === "search" ? (
            <>
              {mobile && searchField}
              {query.trim() && (results.length ? <AppList projects={results} onOpen={open} /> : <p className="store-empty">No projects match “{query.trim()}”.</p>)}
              {!query.trim() && (
                <>
                  <h2>Suggested</h2>
                  <ul className="store-suggestions">
                    {["Next.js", "TypeScript", "Stripe", "Chatbot"].map((word) => (
                      <li key={word}><button type="button" onClick={() => setQuery(word)}><Hammer size={16} />{word}<ChevronRight size={16} /></button></li>
                    ))}
                  </ul>
                </>
              )}
            </>
          ) : (
            <>
              {view === "discover" && featured && video && <Feature project={featured} video={video} onOpen={open} onPlay={(at) => play(video, at)} />}
              {view === "discover" && <h2>Everything I’ve Built</h2>}
              <AppList projects={PROJECTS.filter(inView[view])} onOpen={open} />
            </>
          )}
        </main>
        {project && (
          <main key={`${stack.length}-${project.id}`} className="store-content is-page" onScroll={onScroll}>
            <ProjectPage project={project} onOpen={open} onPlay={play} />
          </main>
        )}
      </div>

      {mobile && (
        <nav className="store-tabs" aria-label="App Store">
          {VIEWS.map(({ id, tab, icon: Icon }) => (
            <button key={id} type="button" className={view === id ? "is-selected" : undefined} aria-current={view === id ? "page" : undefined} onClick={() => show(id)}>
              <Icon size={23} strokeWidth={2} />{tab}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}
