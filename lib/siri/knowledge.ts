// What Siri knows about Adwaith. Everything is read from constants/profile.ts, constants/resume.ts and
// constants/videos.ts (the same data the Resume window, the Terminal and the Player show), so editing those
// updates Siri too. Anything that depends on today's date, like how long a job lasted, is worked out when
// it's asked, from `now`, rather than written down. Siri never makes facts up: when the data doesn't say,
// it says so.

import { PROFILE, displayPhone, shortUrl } from "@/constants/profile";
import { companyName, EDUCATION, EXPERIENCE, FOCUS, LEARNING, PROJECTS, SKILLS, SUMMARY, type ResumeProject } from "@/constants/resume";
import { VIDEOS, timestamp, videoForProject, type VideoChapter, type VideoItem } from "@/constants/videos";
import { describeAgo, describeMonths, hasEnded, isPresent, monthsBetween, monthsSince, totalMonths } from "./dates";
import { buildIndex, search, type Doc, type Index } from "./retrieval";
import { sameWord } from "./text";

/**
 * A typed word that is a slip of a name: "parkmat", "crystl". It has to start with the same letter, so everyday
 * words that happen to be one edit away ("prototype" for "Brototype") don't count.
 */
const closeTo = (typed: string, name: string) => typed[0] === name[0] && sameWord(typed, name);

// ─── Introduction ────────────────────────────────────────────────────────────
/** The résumé's "About me", retold in the third person ("Adwaith is a…"). */
export const introduction = () => `${PROFILE.firstName} is a ${SUMMARY.charAt(0).toLowerCase()}${SUMMARY.slice(1)}`;

export const currentlyLearning = (): string[] => (LEARNING ? [LEARNING] : []);

/** What he mostly works in. */
export const focus = () => FOCUS;

// ─── Skills ──────────────────────────────────────────────────────────────────
export type SkillGroup = { category: string; skills: string[] };

export const skillGroups = (): SkillGroup[] => SKILLS.map(({ category, items }) => ({ category, skills: items }));

export const allSkills = () => skillGroups().flatMap((group) => group.skills);

/** Ways people refer to a technology, mapped to how the skills list writes it. */
const SKILL_ALIASES: Record<string, string> = {
  react: "react", reactjs: "react", "react js": "react", nextjs: "next", "next js": "next",
  ts: "typescript", js: "javascript", node: "node", nodejs: "node", "node js": "node", nest: "nestjs", "nest js": "nestjs",
  mongo: "mongodb", postgres: "postgresql", psql: "postgresql", tailwind: "tailwind", express: "express",
  shadcn: "shadcn", payload: "payload", firebase: "firebase", claude: "claude code", pwa: "pwa",
  openai: "openai", gemini: "gemini", rest: "rest", "rest api": "rest", websocket: "websockets", webhook: "webhooks",
};

/**
 * Technologies people might ask about that aren't in the skills list, so "does he know Python?" gets an
 * honest no instead of a fallback.
 */
const OTHER_TECH = [
  "python", "java", "golang", "rust", "c++", "c#", "php", "ruby", "swift", "kotlin", "dart", "flutter", "vue", "angular",
  "svelte", "django", "flask", "laravel", "spring", "rails", "graphql", "redis", "mysql", "supabase", "azure", "gcp",
  "kubernetes", "k8s", "terraform", "jenkins", "figma", "webassembly", "wasm", "devops", "three.js", "threejs", "jest",
  "cypress", "sass", "bootstrap", "jquery", "electron", "solidity", "blockchain", "machine learning", "ml", "ai",
  "openai", "linux", "docker", "react native", "expo", "hono",
];

/** How to write the OTHER_TECH names in a reply. Anything not here just gets a capital letter. */
const TECH_NAMES: Record<string, string> = {
  golang: "Go", "c++": "C++", "c#": "C#", php: "PHP", mysql: "MySQL", graphql: "GraphQL", gcp: "Google Cloud",
  k8s: "Kubernetes", webassembly: "WebAssembly", wasm: "WebAssembly", devops: "DevOps", "three.js": "Three.js",
  threejs: "Three.js", jquery: "jQuery", ml: "machine learning", "machine learning": "machine learning", ai: "AI",
  openai: "OpenAI", "react native": "React Native",
};
const techName = (tech: string) => TECH_NAMES[tech] ?? tech.replace(/^\w/, (letter) => letter.toUpperCase());

/** Finds a technology mentioned in the text: in the skills list (`known`) or not. */
export type TechMatch = { name: string; known: boolean; /** Where it was found. */ source: "skills" | "projects" | "intro" | "none" };

export function findTech(text: string): TechMatch | null {
  const padded = ` ${text} `;
  // Longest names first, so "react native" isn't read as "react".
  const skills = [...allSkills()].sort((a, b) => b.length - a.length);
  // "React Native" isn't React: let the longer name win before the skills are searched.
  if (padded.includes(" react native ")) return { name: "React Native", known: false, source: "none" };
  for (const skill of skills) {
    const plain = skill.toLowerCase().replace(/\.js$/, "").replace(/\s*css$/, "");
    // "next" on its own is too common a word ("next project") to mean Next.js.
    const forms = [skill.toLowerCase(), ...(plain === "next" ? [] : [plain])].filter(Boolean);
    if (forms.some((form) => padded.includes(` ${form} `))) return { name: skill, known: true, source: "skills" };
  }
  for (const [alias, target] of Object.entries(SKILL_ALIASES)) {
    if (!padded.includes(` ${alias} `)) continue;
    const skill = allSkills().find((item) => item.toLowerCase().startsWith(target));
    if (skill) return { name: skill, known: true, source: "skills" };
  }
  // Projects mention a few more (GSAP, Razorpay…): those count as known too.
  const projectTech = PROJECTS.flatMap((project) => project.tech);
  for (const tech of projectTech) if (padded.includes(` ${tech.toLowerCase()} `)) return { name: tech, known: true, source: "projects" };
  // Anything else counts as known when his intro mentions it.
  const intro = ` ${introduction().toLowerCase().replace(/[^a-z0-9+#.]+/g, " ")} `;
  for (const tech of OTHER_TECH) if (padded.includes(` ${tech} `)) return { name: techName(tech), ...(intro.includes(` ${tech} `) ? { known: true, source: "intro" as const } : { known: false, source: "none" as const }) };
  return null;
}

// ─── Projects ────────────────────────────────────────────────────────────────
export type Project = Omit<ResumeProject, "url"> & { demo: string };

export const projects = (): Project[] => PROJECTS.map(({ url, ...project }) => ({ ...project, demo: url }));

/**
 * The project the text is about ("the crystal one", "the automation app"): by its keywords, the most of them winning.
 * With none matching exactly, a keyword with a typo still counts ("crystl", "iterations").
 */
export function findProject(text: string): number | null {
  const padded = ` ${text} `;
  const words = text.split(" ");
  let best: { index: number; score: number } | null = null;
  projects().forEach((project, index) => {
    const exact = project.keywords.filter((keyword) => padded.includes(` ${keyword} `)).length;
    const close = exact ? 0 : project.keywords.filter((keyword) => !keyword.includes(" ") && keyword.length >= 5 && words.some((word) => closeTo(word, keyword))).length * 0.5;
    const score = exact + close;
    if (score > 0 && (!best || score > best.score)) best = { index, score };
  });
  return (best as { index: number } | null)?.index ?? null;
}

export const describeProject = (project: Project) => `${project.name}: ${project.summary}\n\nBuilt with ${listJoin(project.tech)}.`;

/** The intro video that goes with a project, if it has one. */
export const videoOfProject = (project: Project): VideoItem | undefined => videoForProject(project.id);

/** The project to look at first. The résumé doesn't rank them, so this is a judgement: a live site, a video and a wide stack. */
export function suggestedProject(): Project {
  const score = (project: Project) => (videoOfProject(project) ? 3 : 0) + (project.link === "Live Site" ? 2 : 0) + project.tech.length * 0.3;
  return projects().reduce((best, project) => (score(project) > score(best) ? project : best));
}

// ─── Work history ────────────────────────────────────────────────────────────
export type Job = (typeof EXPERIENCE)[number];

/** Words in a job title that say nothing about which job it is. */
const GENERIC_ROLE_WORDS = new Set(["software", "development", "engineer", "developer", "stack", "full", "senior", "junior", "lead", "the", "and"]);

/** Company names, old ones too, and the words of the title that tell one job from another ("intern", "mern"). */
function jobNames(job: Job): { company: string[]; role: string[] } {
  const company = [job.company, job.formerly ?? ""].filter(Boolean).flatMap((name) => [name.toLowerCase(), name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()]);
  const role = job.role.toLowerCase().split(/\W+/).filter((word) => word.length > 2 && !GENERIC_ROLE_WORDS.has(word));
  return { company: [...new Set(company)], role: /intern/i.test(job.role) ? [...role, "internship"] : role };
}

const JOB_NOUN = "(job|role|position|company|employer|work|workplace|gig|internship)";

/** The job the text is about: by company (typos forgiven), by title, or "his latest job" / "his first role". */
export function findJob(text: string): number | null {
  const padded = ` ${text} `;
  if (new RegExp(` (latest|last|recent|current|present|newest|most recent) ${JOB_NOUN} `).test(padded)) return 0;
  if (new RegExp(` (first|earliest|oldest|original|initial) ${JOB_NOUN} `).test(padded)) return EXPERIENCE.length - 1;
  if (new RegExp(` (previous|prior|earlier|second) ${JOB_NOUN} `).test(padded)) return Math.min(1, EXPERIENCE.length - 1);
  const typed = text.split(" ");
  let best: { index: number; score: number } | null = null;
  EXPERIENCE.forEach((job, index) => {
    const { company, role } = jobNames(job);
    const exact = [...company, ...role].some((name) => padded.includes(` ${name} `));
    const close = !exact && company.some((name) => !name.includes(" ") && name.length >= 5 && typed.some((word) => closeTo(word, name)));
    const score = exact ? 2 : close ? 1 : 0;
    if (score && (!best || score > best.score)) best = { index, score };
  });
  return (best as { index: number } | null)?.index ?? null;
}

export const jobs = (): Job[] => EXPERIENCE;

/** "Software Development Engineer at blyp (formerly ParkMate), Noida… (Oct 2023 – Jun 2026)". */
export const experience = () => EXPERIENCE.map((job) => `${job.role} at ${companyName(job)}, ${job.place} (${job.from} – ${job.to})`);

/** How long a job lasted, and when: "2 years 9 months (Oct 2023 – Jun 2026)", or "2 years 2 months so far (since Oct 2023)". */
export function describeTenure(job: Job, now = new Date()): string {
  const length = describeMonths(monthsBetween(job.from, job.to, now));
  return isPresent(job.to) ? `${length} so far, since ${job.from}` : `${length} (${job.from} – ${job.to})`;
}

/** Where a job stands today: "He works there now", or "It ended 6 months ago". */
export function describeEnd(job: Job, now = new Date()): string {
  if (isPresent(job.to)) return "He works there now";
  const ago = monthsSince(job.to, now);
  return hasEnded(job.to, now) && ago !== null ? `It ended in ${job.to}, ${describeAgo(ago)}` : `It runs until ${job.to}`;
}

/** What he did in one job. */
export const jobHighlights = (job: Job) => `At ${job.company} he:\n${job.highlights.map((line) => `• ${line}`).join("\n")}`;

/** What he did in the latest role, for "tell me more". */
export const experienceHighlights = () => jobHighlights(EXPERIENCE[0]);

/** "Boosted server performance…" → "he boosted server performance…". Falls back to the plain sentence if it isn't a past-tense verb. */
export function asHeDid(highlight: string): string {
  const verb = /^(?:[A-Z][a-z]+ed|Built|Took|Led|Ran|Made|Wrote|Taught|Drove|Grew|Won|Set|Cut|Began|Chose|Rebuilt)\b/.test(highlight);
  return verb ? `he ${highlight.charAt(0).toLowerCase()}${highlight.slice(1)}` : highlight;
}

/** Total time in work, the résumé's own claim next to what the dates add up to. */
export function careerLength(now = new Date()): { months: number; text: string; claimed: string | null } {
  const months = totalMonths(EXPERIENCE, now);
  return { months, text: roughYears(months), claimed: SUMMARY.match(/\d+\+?\s*years?/i)?.[0] ?? null };
}

/** 49 → "about 4 years", 54 → "about 4 and a half years", 33 → "2 years 9 months". */
export function roughYears(months: number): string {
  const years = months / 12;
  const whole = Math.round(years);
  if (whole > 0 && Math.abs(years - whole) <= 0.17) return `about ${whole} year${whole === 1 ? "" : "s"}`;
  const floor = Math.floor(years);
  if (Math.abs(years - (floor + 0.5)) <= 0.17) return floor ? `about ${floor} and a half years` : "about half a year";
  return describeMonths(months);
}

// ─── Education ───────────────────────────────────────────────────────────────
export const education = () => EDUCATION.map((item) => `${item.course} at ${item.school} (${item.from} – ${item.to})`);

/** The course or school the text is about: "harvard", "manipal", "cs50", "cs 50", "bca". */
export function findSchool(text: string): number | null {
  const padded = ` ${text} `;
  const found = EDUCATION.findIndex((item) => {
    const code = item.course.match(/^[A-Za-z]+\d+/)?.[0].toLowerCase();
    const short = item.course.match(/\(([A-Z]+)\)/)?.[1].toLowerCase();
    const school = item.school.split(" ")[0].toLowerCase();
    const names = [school, school.replace(/x$/, ""), ...(short ? [short] : []), ...(code ? [code, code.replace(/(\D+)(\d+)/, "$1 $2")] : [])];
    return names.some((name) => padded.includes(` ${name} `) || (!name.includes(" ") && name.length >= 5 && text.split(" ").some((word) => closeTo(word, name))));
  });
  return found >= 0 ? found : null;
}

/** "He's studying CS50… at HarvardX, since Jan 2026 (11 months so far)", or "He studied … (Jan 2020 – May 2021)". */
export function describeStudy(index: number, now = new Date()): string {
  const item = EDUCATION[index];
  const length = describeMonths(monthsBetween(item.from, item.to, now));
  return isPresent(item.to)
    ? `He's studying ${item.course} at ${item.school}, since ${item.from} (${length} so far).`
    : `He studied ${item.course} at ${item.school} (${item.from} – ${item.to}, ${length}).`;
}

// ─── What he's doing now ─────────────────────────────────────────────────────
/** His latest role, what he's studying, and the project with a video: worked out from the dates, as of `now`. */
export function currentStatus(now = new Date()): string[] {
  const lines: string[] = [];
  const job = EXPERIENCE[0];
  if (job) {
    lines.push(isPresent(job.to)
      ? `He currently works as ${job.role} at ${job.company}, since ${job.from}.`
      : `His most recent role was ${job.role} at ${job.company} (${job.from} – ${job.to}). ${describeEnd(job, now)}.`);
  }
  EDUCATION.forEach((item, index) => { if (isPresent(item.to)) lines.push(describeStudy(index, now)); });
  const featured = videoForProject(suggestedProject().id);
  if (featured) lines.push(`You can watch the ${timestamp(featured.duration)} intro to his project ${featured.title} in the Player app.`);
  return lines;
}

// ─── This site ───────────────────────────────────────────────────────────────
export const siteStack = "This portfolio is built with Next.js 16, React 19 and TypeScript, styled with Tailwind CSS and animated with GSAP. Everything, me included, runs in your browser.";

// ─── Contact ─────────────────────────────────────────────────────────────────
export const contact = {
  email: PROFILE.email,
  phone: displayPhone(PROFILE.phone),
  website: shortUrl(PROFILE.website),
  github: shortUrl(PROFILE.github),
  linkedin: shortUrl(PROFILE.linkedin),
  location: PROFILE.location,
};

export const contactSummary = () =>
  `Email: ${contact.email}\nPhone: ${contact.phone}\nWebsite: ${contact.website}\nGitHub: ${contact.github}\nLinkedIn: ${contact.linkedin}`;

// ─── Videos ──────────────────────────────────────────────────────────────────
/** Words that point at a video without naming it. */
const VIDEO_WORDS = ["video", "videos", "intro video", "trailer", "walkthrough", "movie", "film", "clip", "mp4", "teaser", "promo", "screencast", "demo video", "intro", "introduction video"];

const namesVideo = (padded: string, video: VideoItem) => video.keywords.some((keyword) => padded.includes(` ${keyword} `));

/** Does the text mention a video, by what it is ("the intro video") or by name ("clockwork")? */
export function mentionsVideo(text: string): boolean {
  const padded = ` ${text} `;
  return VIDEO_WORDS.some((word) => padded.includes(` ${word} `)) || VIDEOS.some((video) => namesVideo(padded, video));
}

/** The video the text is about: named ("the clockwork intro"), or the one of a project it mentions, or the first one if any video will do. */
export function findVideo(text: string): VideoItem | null {
  const padded = ` ${text} `;
  const named = VIDEOS.find((video) => namesVideo(padded, video));
  if (named) return named;
  const project = findProject(text);
  const ofProject = project === null ? undefined : videoOfProject(projects()[project]);
  return ofProject ?? (mentionsVideo(text) ? VIDEOS[0] ?? null : null);
}

/** Words that ask for a part of the video without describing it, left out when matching. */
const CHAPTER_FILLER = /\b(jump|skip|go|take|part|parts|where|play|show|watch|video|intro|clockwork|clock|work|studio|section|bit|scene|chapter|moment|please|say|says|talk|talks|mention|mentions|cover|covers|see)\b/g;

const chapterIndexes = new Map<string, Index<Doc>>();

/** The chapter of a video that best matches a description ("the spam bit"), if one does. */
export function findChapter(video: VideoItem, text: string): VideoChapter | null {
  let index = chapterIndexes.get(video.id);
  if (!index) {
    index = buildIndex(video.chapters.map((chapter, position) => ({ id: String(position), text: `${chapter.title}. ${chapter.about}`, tags: (chapter.keywords ?? []).join(" ") })));
    chapterIndexes.set(video.id, index);
  }
  const question = text.replace(CHAPTER_FILLER, " ").replace(/\s+/g, " ").trim();
  if (!question) return null;
  const [top] = search(index, question, 1);
  return top && top.coverage >= 0.55 ? video.chapters[Number(top.doc.id)] : null;
}

/** A time in the video: "0:46", "1:05", "30 seconds", "one minute 10 in", or null. "Halfway" is half the length. */
export function findVideoTime(text: string, video: VideoItem): number | null {
  const clock = text.match(/\b(\d{1,2}):(\d{2})\b/);
  if (clock) return Math.min(video.duration, Number(clock[1]) * 60 + Number(clock[2]));
  if (/\b(halfway|half way|the middle|midpoint)\b/.test(text)) return Math.round(video.duration / 2);
  const minutes = text.match(/\b(\d+(?:\.\d+)?) ?(?:minutes?|mins?|m)\b/);
  const seconds = text.match(/\b(\d+(?:\.\d+)?) ?(?:seconds?|secs?|s)\b/);
  if (minutes || seconds) return Math.min(video.duration, (minutes ? Number(minutes[1]) * 60 : 0) + (seconds ? Number(seconds[1]) : 0));
  return null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
/** ["a", "b", "c"] → "a, b and c" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
