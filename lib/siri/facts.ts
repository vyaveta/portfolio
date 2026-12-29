// Siri's facts: one short, true statement each, written from constants/profile.ts, constants/resume.ts and
// constants/videos.ts. When a question doesn't fit any of Siri's fixed skills, it searches these (see
// ./retrieval.ts) and answers with the best match, or says it doesn't know. Because they're built from the
// same data as the Resume window, they're as current as that data.

import { APPS } from "@/constants/apps";
import { EDUCATION, EXPERIENCE, LEARNING, PROJECTS, SKILLS } from "@/constants/resume";
import { VIDEOS, timestamp } from "@/constants/videos";
import { asHeDid, contact, describeEnd, describeProject, describeStudy, describeTenure, introduction, listJoin, projects, siteStack } from "./knowledge";
import { buildIndex, search, type Doc, type Hit, type Index } from "./retrieval";
import type { Memory, SiriCard, SiriReply } from "./types";

export type Fact = Doc & {
  /** What Siri says. It's a function because some facts depend on today's date. */
  say: (now: Date) => string;
  /** Below 1 for facts that repeat what more specific ones say, so those win. */
  weight?: number;
  /** Where it comes from, shown beneath the answer: "Résumé · blyp". */
  source: string;
  /** What "there", "it" and "that one" should mean after this answer. */
  about?: Pick<Memory, "job" | "project" | "school" | "video">;
  card?: SiriCard;
  chips?: string[];
};

/** More words that find each skill category, since the résumé's headings are terse. */
const CATEGORY_TAGS: Record<string, string> = {
  languages: "programming language code coding",
  frontend: "front end ui client browser web interface",
  backend: "back end server api",
  database: "databases db sql nosql",
  hosting: "deploy deployment cloud servers",
  tools: "tooling workflow",
};

function buildFacts(): Fact[] {
  const facts: Fact[] = [];

  // The summary repeats what the jobs below it say in detail, so it only wins when nothing more specific does.
  facts.push({ id: "about", text: introduction(), tags: "who about summary overview background profile developer intro", say: () => introduction(), source: "Résumé · About me", weight: 0.55 });

  EXPERIENCE.forEach((job, index) => {
    const place = `${job.role} at ${job.company}`;
    facts.push({
      id: `job-${index}`,
      text: `${place} in ${job.place}, ${job.from} to ${job.to}.`,
      tags: `job work employer career position role experience company where worked ${job.formerly ?? ""}`,
      say: (now) => `He worked as ${job.role} at ${job.company} in ${job.place}: ${describeTenure(job, now)}. ${describeEnd(job, now)}.`,
      source: `Résumé · ${job.company}`,
      about: { job: index },
      chips: [`What did he do at ${job.company}?`, "Tell me more"],
    });
    job.highlights.forEach((highlight, position) => {
      facts.push({
        id: `job-${index}-${position}`,
        text: `${highlight} ${job.company} ${job.role}`,
        say: () => `At ${job.company}, ${asHeDid(highlight)}`,
        source: `Résumé · ${job.company}`,
        about: { job: index },
        chips: [`How long was he at ${job.company}?`],
      });
    });
  });

  projects().forEach((project, index) => {
    const video = VIDEOS.find((item) => item.project === project.id);
    facts.push({
      id: `project-${index}`,
      text: `${project.name}. ${project.summary} Built with ${project.tech.join(", ")}.`,
      tags: `${project.keywords.join(" ")} project ${video ? "video intro demo" : ""}`,
      say: () => describeProject(project),
      source: `Projects · ${project.name}`,
      about: { project: index, ...(video ? { video: video.id } : {}) },
      chips: [project.link === "Live Site" ? "Open the live site" : project.link === "GitHub" ? "Open the repo" : "Open the post", ...(video ? ["Play the intro video"] : [])],
    });
  });

  SKILLS.forEach(({ category, items }) => {
    facts.push({
      id: `skills-${category.toLowerCase()}`,
      text: `${category}: ${items.join(", ")}.`,
      tags: `skills skill tech technologies stack ${CATEGORY_TAGS[category.toLowerCase()] ?? ""}`,
      say: () => `For ${category.toLowerCase()}, Adwaith uses ${listJoin(items)}.`,
      source: `Résumé · Skills · ${category}`,
      chips: ["What are all his skills?"],
    });
  });

  EDUCATION.forEach((item, index) => {
    facts.push({
      id: `study-${index}`,
      text: `${item.course} at ${item.school}, ${item.from} to ${item.to}.`,
      tags: "study studying education school college university course learning currently",
      say: (now) => describeStudy(index, now),
      source: `Résumé · Education`,
      about: { school: index },
    });
  });
  if (LEARNING) {
    facts.push({
      id: "learning",
      text: `Right now he is learning ${LEARNING}.`,
      tags: "learning studying currently now exploring",
      say: () => `Right now Adwaith is exploring ${LEARNING}.`,
      source: "Résumé · Currently learning",
    });
  }

  facts.push(
    { id: "location", text: `He is based in ${contact.location}.`, tags: "location live lives based city country where home kochi kerala india", say: () => `He's based in ${contact.location}.`, source: "Profile" },
    { id: "email", text: `His email is ${contact.email}.`, tags: "email mail contact reach write message", say: () => `Adwaith's email is ${contact.email}.`, source: "Profile · Contact", chips: ["Email him"] },
    { id: "phone", text: `His phone number is ${contact.phone}.`, tags: "phone call number mobile whatsapp contact", say: () => `Adwaith's phone number is ${contact.phone}.`, source: "Profile · Contact", chips: ["Call him"] },
    { id: "github", text: `His code is on GitHub at ${contact.github}.`, tags: "github code repository repositories repo source open source", say: () => `His code is on GitHub: ${contact.github}.`, source: "Profile · Contact", chips: ["Open his GitHub"] },
    { id: "linkedin", text: `He is on LinkedIn at ${contact.linkedin}.`, tags: "linkedin professional profile network social", say: () => `He's on LinkedIn at ${contact.linkedin}.`, source: "Profile · Contact", chips: ["Open his LinkedIn"] },
    { id: "website", text: `His website is ${contact.website}.`, tags: "website site portfolio url web", say: () => `His website is ${contact.website}.`, source: "Profile · Contact" },
    { id: "resume", text: "His résumé is a PDF you can open or download.", tags: "resume cv pdf download curriculum vitae", say: () => "His résumé is a PDF: ask me to open it, or find it in the Resume app.", source: "Profile", chips: ["Open his résumé"] },
  );

  for (const video of VIDEOS) {
    const project = PROJECTS.findIndex((item) => item.id === video.project);
    const about = { video: video.id, ...(project >= 0 ? { project } : {}) };
    facts.push({
      id: `video-${video.id}`,
      text: `${video.title}: ${video.tagline} ${video.summary}`,
      tags: `video intro walkthrough watch demo ${video.keywords.join(" ")}`,
      say: () => `${video.title} has a ${timestamp(video.duration)} intro video. ${video.summary}`,
      source: `Video · ${video.title}`,
      about,
      card: { kind: "video", videoId: video.id, title: video.title, subtitle: `${timestamp(video.duration)} · ${video.tagline}` },
      chips: ["Play the video", "What's in the video?"],
    });
    for (const chapter of video.chapters) {
      facts.push({
        id: `video-${video.id}-${chapter.at}`,
        text: `${chapter.title}. ${chapter.about}`,
        tags: `video intro ${video.title} ${(chapter.keywords ?? []).join(" ")}`,
        say: () => `In the ${video.title} intro video, at ${timestamp(chapter.at)}: “${chapter.title}”. ${chapter.about}`,
        source: `Video · ${video.title} · ${timestamp(chapter.at)}`,
        about,
        card: { kind: "video", videoId: video.id, at: chapter.at, title: chapter.title, subtitle: `${timestamp(chapter.at)} · ${video.title}` },
        chips: ["Play that part", "Play the whole video"],
      });
    }
  }

  const apps = APPS.filter((app) => !app.system && app.id !== "siri").map((app) => app.name);
  facts.push(
    { id: "site", text: siteStack, tags: "site website portfolio built made technology stack framework code how", say: () => siteStack, source: "This site", chips: ["Open his GitHub"] },
    { id: "apps", text: `This portfolio is a macOS-style desktop with ${apps.length} apps: ${apps.join(", ")}.`, tags: "apps applications what is on this site desktop dock launchpad spotlight explore", say: () => `This portfolio is a macOS-style desktop with ${apps.length} apps: ${listJoin(apps)}.`, source: "This site" },
    { id: "shortcuts", text: "Keyboard shortcuts on this desktop: F3 is Mission Control and shows every open window and the desktops, Control with the left or right arrow switches desktops, F4 is Launchpad, Command or Control with Space is Spotlight, Option Space is Siri, Option W closes the window, Option M minimizes it, Control Option with an arrow tiles it to half the screen. The Help menu lists them all.", tags: "keyboard shortcuts keys hotkeys mission control expose all windows overview desktops spaces switch f3 f4 launchpad spotlight tile snap half", say: () => "Shortcuts: F3 is Mission Control (every open window and your desktops), Ctrl + ← or → switches desktops, F4 is Launchpad, ⌘ or Ctrl + Space is Spotlight, ⌥ Space is me, ⌥ W closes a window, ⌥ M minimizes it, and ⌃⌥ with an arrow tiles it to half the screen. Help → Keyboard Shortcuts, in the menu bar, has them all.", source: "This site", chips: ["Open Mission Control"] },
    { id: "siri", text: "I'm Siri, a small assistant that runs in your browser, with no AI model and no server.", tags: "siri assistant private privacy local offline ai internet chatgpt gpt openai llm gemini claude chatbot", say: () => "I'm a small assistant that runs entirely in your browser: no AI model, no server, and nothing you ask leaves this page.", source: "This site" },
  );

  return facts;
}

let index: Index<Fact> | null = null;
const facts = (): Index<Fact> => (index ??= buildIndex(buildFacts()));

/**
 * Favours facts that hold the kind of answer being asked for: "how many projects" prefers one that says "17 projects",
 * a question about a percentage prefers one with a number, and "when" prefers one with a year.
 */
function favour(question: string): (fact: Fact) => number {
  const counted = question.match(/\bhow many (\w+)/i)?.[1];
  const countedPattern = counted && counted.length > 3 ? new RegExp(`\\d[\\d.,]*[mk%+]?\\s+(?:[\\w-]+\\s+){0,2}${counted.slice(0, Math.max(4, counted.length - 2))}`, "i") : null;
  const wantsNumber = /\b(how much|percent|percentage|number of|stats|numbers)\b|%/i.test(question);
  const wantsDate = /\b(when|since|how long|what year|start|started|began|begin|join|joined|leave|left|ended)\b/i.test(question);
  return (fact) => {
    const number = countedPattern ? (countedPattern.test(fact.text) ? 1.8 : 1) : wantsNumber && /\d/.test(fact.text) ? 1.25 : 1;
    return (fact.weight ?? 1) * number * (wantsDate && /\b(19|20)\d\d\b/.test(fact.text) ? 1.25 : 1);
  };
}

/** The facts that best match a question, with how well. */
export function lookUp(question: string, limit = 5): Hit<Fact>[] {
  return search(facts(), question, limit, favour(question));
}

/**
 * Siri only answers from the facts when the question is about Adwaith, so "what is the best programming language?"
 * doesn't get his list of languages. A question is about him when it names something of his (a company, project,
 * course or technology, or the video) or says "he", "his" or "Adwaith". Even then the fact has to cover enough of
 * it: the fraction of the question (by how telling its words are) that the fact contains. Without either, the
 * fact has to cover all of it, with words only a few facts use ("cron jobs", "what job boards does it search").
 */
export type Anchor = "named" | "him" | null;

const MIN_COVERAGE: Record<"named" | "him" | "bare", number> = { named: 0.45, him: 0.55, bare: 0.95 };
/** A question that names nothing of his must hit a word only a few facts use. */
const BARE_TELLING = 2.5;

export const aboutHim = (question: string) => /\b(he|him|his|himself|adwaith|kalabham|vinod|you|your|yours|portfolio|resume|cv)\b/i.test(question);

/** "What is TypeScript?", "explain cron jobs", "how does Redux work?": asking for an explanation, which Siri can't give.
 *  ("What are the keyboard shortcuts?" isn't: those are this desktop's.) */
export const isDefinition = (question: string) =>
  !aboutHim(question) && !/\bshortcuts?\b/i.test(question) && /^(what (is|are) (an? |the )?\S+( \S+){0,3}|explain\b.*|define\b.*|what does \S+( \S+){0,2} mean|how (does|do) .+ work|meaning of .+)$/.test(question.trim());

/** What the question is anchored to: a name from his story, or just "he"/"his". */
export function anchorOf(question: string, named: boolean): Anchor {
  return named ? "named" : aboutHim(question) ? "him" : null;
}

/** Is this hit good enough to answer from? */
export function isConfident(hit: Hit<Fact>, question: string, anchor: Anchor): boolean {
  if (anchor) return hit.coverage >= MIN_COVERAGE[anchor];
  return hit.coverage >= MIN_COVERAGE.bare && hit.telling >= BARE_TELLING;
}

/**
 * Answers a question from the facts, or returns null when they don't hold the answer. If a few facts match about
 * equally, they're all said; the rest wait behind "Tell me more". `named` says whether the question mentions
 * something of his by name.
 */
export function answerFromFacts(question: string, named: boolean, memory: Memory, now = new Date()): SiriReply | null {
  const anchor = anchorOf(question, named);
  // Explaining a technology isn't something Siri can do; it can only say how it shows up in his work.
  const definition = isDefinition(question);
  if (definition && !anchor) return null;
  const hits = lookUp(question);
  const [top] = hits;
  if (!top || !isConfident(top, question, anchor)) return null;

  const close = hits.slice(1).filter((hit) => hit.score >= top.score * 0.8 && isConfident(hit, question, anchor)).slice(0, 2);
  const shown = [top, ...close];
  const rest = hits.filter((hit) => !shown.includes(hit) && isConfident(hit, question, anchor)).slice(0, 3);

  const found = shown.length === 1 ? top.doc.say(now) : `Here's what I found:\n${shown.map((hit) => `• ${hit.doc.say(now)}`).join("\n")}`;
  const text = definition ? `I can't explain that in general: I only know about Adwaith. Here's where it comes up in his work:\n${found}` : found;
  const sources = [...new Set(shown.map((hit) => hit.doc.source))];
  Object.assign(memory, top.doc.about);
  if (rest.length) memory.more = { text: `A little more:\n${rest.map((hit) => `• ${hit.doc.say(now)}`).join("\n")}`, source: [...new Set(rest.map((hit) => hit.doc.source))].join(" · ") };
  memory.said = { text, source: sources.join(" · "), heard: [...new Set(shown.flatMap((hit) => hit.heard))] };

  return {
    text,
    source: sources.join(" · "),
    card: shown.length === 1 ? top.doc.card : undefined,
    suggestions: top.doc.chips,
    by: "search",
  };
}
