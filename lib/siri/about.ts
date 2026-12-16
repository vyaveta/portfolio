// Everything Siri can say about Adwaith: who he is, his skills, projects and jobs, how long and where he has
// worked, what he's doing now, and the Clock-Work Studio intro video. All of it comes from ./knowledge.ts, which
// reads the same data as the Resume window, so Siri never says anything the résumé doesn't.

import { PROFILE } from "@/constants/profile";
import { VIDEOS, chapterAt, timestamp, type VideoChapter, type VideoItem } from "@/constants/videos";
import { describeMonths, monthsBetween } from "./dates";
import { isDefinition } from "./facts";
import {
  careerLength, contact, contactSummary, currentStatus, currentlyLearning, describeEnd, describeProject, describeStudy, describeTenure,
  education, experience, experienceHighlights, findChapter, findJob, findProject, findSchool, findTech, findVideo, findVideoTime,
  focus, introduction, jobs, listJoin, projects, skillGroups, suggestedProject, videoOfProject,
} from "./knowledge";
import { aboutHim, has, hasExact, isFollowUp, isOpen, isShort, startsWith } from "./match";
import type { Intent, Memory, Query, SiriAction, SiriCard, SiriReply } from "./types";
import { now, timeIn, zoneOf } from "./zones";

// ─── Video helpers ───────────────────────────────────────────────────────────
const videoCard = (video: VideoItem, chapter?: VideoChapter): SiriCard => chapter
  ? { kind: "video", videoId: video.id, at: chapter.at, title: chapter.title, subtitle: `${timestamp(chapter.at)} · ${video.title}` }
  : { kind: "video", videoId: video.id, title: video.title, subtitle: `${timestamp(video.duration)} · ${video.tagline}` };

const play = (video: VideoItem, at = 0): SiriAction => ({ type: "play-video", videoId: video.id, at, autoplay: true });

/** Chips that jump into the middle of a video: a chapter a third and two thirds of the way in. */
const chapterChips = (video: VideoItem) => [1 / 3, 2 / 3].map((fraction) => `Jump to “${video.chapters[Math.floor(video.chapters.length * fraction)].title}”`);

const WATCH_VERBS = ["play", "watch", "view", "stream", "replay", "restart", "resume"];
const JUMP_PHRASES = ["jump to", "skip to", "go to", "take me to", "seek to", "fast forward to", "start at", "start from", "play from", "begin at", "begin from", "forward to", "rewind to", "the part", "the bit", "the section", "the scene", "the moment", "the chapter"];

/** What a question wants from a video: to play it, to go somewhere in it, or to hear about it. */
type VideoRequest = {
  video: VideoItem;
  /** The video was mentioned, as opposed to only being what we were just talking about. */
  explicit: boolean;
  chapter: VideoChapter | null;
  /** A moment in the video, in seconds: "0:46", "30 seconds in". */
  at: number | null;
  /** Asked to go somewhere ("jump to…"), not just to start it. */
  jump: boolean;
  watch: boolean;
  /** Asked about it (how long, what's in it) rather than to play it. */
  info: boolean;
  restart: boolean;
};

function videoRequest(q: Query, m: Memory): VideoRequest | null {
  const named = findVideo(q.text);
  const remembered = VIDEOS.find((video) => video.id === m.video);
  const jump = JUMP_PHRASES.some((phrase) => ` ${q.text} `.includes(` ${phrase} `));
  // With no video mentioned, a question still counts if we were just talking about one ("play it", "jump to the end"),
  // or if it asks to jump to something only a video has ("skip to the spam protection part").
  const video = named ?? (remembered && (m.intent?.startsWith("video") || m.focus === "video" || m.focus === "project") ? remembered : null)
    ?? (jump ? VIDEOS.find((item) => findChapter(item, q.text)) ?? null : null);
  if (!video) return null;
  const explicit = named !== null;
  const info = has(q, "how long", "duration", "length", "runtime", "how many chapters", "chapters", "what is in", "what is it about", "what does it cover", "summary", "summarise", "summarize", "describe", "contents", "what happens", "tell me about", "what is the", "about the")
    || (hasExact(q, "about") && !jump);
  // "Open" only means "play" when the video is named: "open notes" mustn't start it just because we were talking about one.
  const watch = explicit ? hasExact(q, ...WATCH_VERBS) || isOpen(q) : hasExact(q, "play", "watch", "replay", "restart") && (hasExact(q, "it", "that", "this", "again", "video") || isShort(q, 2));
  return {
    video, explicit, jump, watch, info,
    chapter: findChapter(video, q.text),
    at: findVideoTime(q.text, video),
    restart: hasExact(q, "restart", "replay", "again", "beginning", "start over", "from the top"),
  };
}

// ─── Work helpers ────────────────────────────────────────────────────────────
const asksDuration = (q: Query) => has(q, "how long", "how many years", "how many months", "years of experience", "how much experience", "how experienced", "duration", "tenure", "for how long");
const asksWhen = (q: Query) => has(q, "when did", "when was", "when does", "when will", "since when", "what year", "what date", "start date", "end date", "when is");
const WORK_WORDS = ["experience", "work", "working", "worked", "career", "employed", "coding", "developer", "developing", "programming", "professional", "professionally", "job", "role"];
const STARTED = ["join", "joined", "start", "started", "begin", "began", "since when"];
const ENDED = ["leave", "left", "quit", "end", "ended", "finish", "finished", "resign", "resigned", "last day"];

/** How many of each kind of link the projects have: "4 live sites, 2 on GitHub and 1 LinkedIn post". */
function describeLinks(): string {
  const all = projects();
  const count = (link: string) => all.filter((project) => project.link === link).length;
  const parts: [number, string][] = [[count("Live Site"), "live site"], [count("GitHub"), "on GitHub"], [count("LinkedIn Post"), "LinkedIn post"]];
  return listJoin(parts.filter(([n]) => n).map(([n, label]) => `${n} ${label}${label.startsWith("on") || n === 1 ? "" : "s"}`));
}

/** The résumé's bullet points that have a number in them, the ones with a percentage first. */
function numberedHighlights(): { company: string; line: string }[] {
  const all = jobs().flatMap((job) => job.highlights.filter((line) => /\d/.test(line)).map((line) => ({ company: job.company, line })));
  return [...all.filter((item) => item.line.includes("%")), ...all.filter((item) => !item.line.includes("%"))];
}

export const ABOUT_INTENTS: Intent[] = [
  // Who he is
  {
    id: "about",
    examples: ["Who is Adwaith?", "Tell me about him"],
    score: (q) => {
      const subject = hasExact(q, "adwaith", "him", "he", "kalabham", "vinod", "the developer", "the owner", "this guy");
      if (subject && has(q, "who is", "who", "about", "introduce", "tell me", "describe", "summary", "bio")) return 0.85;
      if (subject && has(q, "what does he do", "what does adwaith do", "for a living", "his job", "his role", "his profession", "what he does")) return 0.85;
      if (has(q, "who made this", "who built this", "whose portfolio", "who owns this", "whose site")) return 0.85;
      return hasExact(q, "adwaith") && isShort(q, 2) ? 0.6 : 0;
    },
    run: (_, m) => {
      // "Tell me more" brings his latest role and what he's studying, worked out as of today.
      const status = currentStatus(now()).slice(0, 2).join(" ");
      m.more = { text: `${status} He mostly works with ${listJoin(focus())}.`, suggestions: ["What are his skills?", "Show me the projects"] };
      return { text: introduction(), source: "Résumé · About me", suggestions: ["What is he up to now?", "Show me the projects", "How can I contact him?"] };
    },
  },
  {
    id: "skills",
    examples: ["What are his skills?", "What backend tech does he use?"],
    score: (q) => {
      const category = skillGroups().find((group) => has(q, group.category.toLowerCase().replace(/\s+/g, " ")));
      const skillWords = has(q, "skills", "skill", "stack", "tech stack", "technologies", "technology", "languages", "tools", "frameworks", "what does he know", "what can he do", "good at", "expertise", "proficient");
      if (skillWords) return 0.85;
      return category && (q.words.length <= 6 || has(q, "what", "which", "use")) ? 0.8 : 0;
    },
    run: (q) => {
      const groups = skillGroups();
      const category = groups.find((group) => has(q, group.category.toLowerCase()));
      if (category) return { text: `For ${category.category.toLowerCase()}, Adwaith uses ${listJoin(category.skills)}.`, source: `Résumé · Skills · ${category.category}`, suggestions: ["What are all his skills?", "Does he know Redux?"] };
      return { text: `Adwaith works with:\n${groups.map((group) => `• ${group.category}: ${group.skills.join(", ")}`).join("\n")}`, source: "Résumé · Skills", suggestions: ["Does he know Prisma?", "Show me the projects"] };
    },
  },
  {
    id: "skill-check",
    examples: ["Does he know Redux?", "Can he use Prisma?"],
    score: (q, m) => {
      const tech = findTech(q.text);
      if (!tech) return 0;
      if (isDefinition(q.plain)) return 0.7;
      if (has(q, "does he", "do you", "can he", "is he", "know", "knows", "use", "uses", "experience with", "familiar", "worked with", "work with", "good at", "skilled", "any")) return 0.9;
      return m.intent === "skill-check" && isFollowUp(q) ? 0.88 : isShort(q, 2) ? 0.5 : 0.3;
    },
    run: (q) => {
      const tech = findTech(q.text)!;
      const learning = currentlyLearning().find((item) => item.toLowerCase().includes(tech.name.toLowerCase()));
      const reply = ((): SiriReply => {
        if (tech.known && tech.source === "intro") {
          return { text: `Yes, Adwaith's intro says he specialises in ${tech.name.replace(/^javascript$/i, "JavaScript")}.`, suggestions: ["What are all his skills?"] };
        }
        if (tech.known) {
          const group = skillGroups().find((item) => item.skills.includes(tech.name));
          const used = projects().filter((project) => project.tech.some((item) => item.toLowerCase().includes(tech.name.toLowerCase().replace(/\.js$/, ""))));
          const inProjects = used.length ? ` He used it in ${listJoin(used.map((project) => project.name))}.` : "";
          return { text: `Yes, ${tech.name} is one of Adwaith's skills${group ? ` (${group.category.toLowerCase()})` : ""}.${inProjects}`, source: "Résumé · Skills", suggestions: ["What about TypeScript?", "What are all his skills?"] };
        }
        if (learning) return { text: `He's currently exploring ${learning}, so it's something he's learning right now.`, suggestions: ["What is he learning?"] };
        return { text: `${tech.name} isn't in the skills Adwaith lists here. He might still know it: the quickest way to find out is to ask him at ${contact.email}.`, suggestions: ["Email him", "What are his skills?"] };
      })();
      // "What is TypeScript?" asks for an explanation, which Siri can't give. It can say how it fits into his work.
      return isDefinition(q.plain) ? { ...reply, text: `I can't explain ${tech.name} in general, since I only know about Adwaith. ${reply.text}` } : reply;
    },
  },
  {
    id: "learning",
    examples: ["What is he learning?"],
    // Exact words: "meaning" is one typo from "learning".
    score: (q) => (hasExact(q, "learning", "exploring", "learn", "studying now", "learn next", "currently") && !has(q, "machine learning") ? 0.88 : 0),
    run: (_, m) => {
      const items = currentlyLearning();
      m.school = 0;
      m.focus = "school";
      return { text: items.length ? `Right now Adwaith is exploring ${listJoin(items)}.` : "His portfolio doesn't say what he's learning at the moment.", source: "Résumé · Currently learning" };
    },
  },
  {
    id: "status",
    examples: ["What is he up to now?", "What is he doing these days?"],
    score: (q) => {
      const him = aboutHim(q) || hasExact(q, "you", "your");
      const doing = has(q, "what is he doing", "what he is doing", "what is he up to", "what he is up to", "what has he been up to", "what is he working on", "what he is working on", "doing now", "doing these days", "doing currently", "doing nowadays", "doing lately");
      if (him && doing) return 0.93;
      if (him && has(q, "right now", "at the moment", "these days", "nowadays", "lately", "recently", "latest", "currently") && !hasExact(q, "learning", "learn", "studying")) return 0.9;
      return has(q, "what is new", "any updates", "any news", "latest news", "update on him") && isShort(q, 5) ? 0.85 : 0;
    },
    run: (_, m) => {
      const lines = currentStatus(now());
      const featured = videoOfProject(suggestedProject());
      m.focus = featured ? "video" : m.focus;
      if (featured) m.video = featured.id;
      return {
        text: lines.join("\n"),
        source: "Résumé · worked out from today's date",
        card: featured ? videoCard(featured) : undefined,
        suggestions: ["Play the intro video", "What is he learning?", "How long was he at ParkMate?"],
      };
    },
  },
  {
    id: "projects",
    examples: ["Show me the projects", "Which projects use Redux?"],
    score: (q) => {
      if (!has(q, "projects", "project", "portfolio pieces", "what has he built", "what has he made", "things he built", "his work", "case studies", "apps he made")) return 0;
      if (findProject(q.text) !== null || has(q, "next project", "previous project")) return 0;
      // "Which projects use React Native?" beats the yes/no skill check.
      return findTech(q.text) ? 0.93 : 0.85;
    },
    run: (q, m) => {
      const all = projects();
      const tech = findTech(q.text);
      const list = tech ? all.filter((project) => project.tech.some((item) => item.toLowerCase().includes(tech.name.toLowerCase().replace(/\.js$/, "")))) : all;
      if (!list.length) return { text: `None of the projects listed here use ${tech!.name}.`, suggestions: ["Show me all projects"] };
      m.project = all.indexOf(list[0]);
      m.focus = "project";
      m.more = { text: describeProject(list[0]) };
      const lines = list.map((project) => `• ${project.name}: ${project.summary}`).join("\n");
      return {
        text: `${tech ? `Projects using ${tech.name}:` : "Here's some of Adwaith's work:"}\n${lines}`,
        source: "Résumé · Projects",
        actions: tech ? undefined : [{ type: "open-app", appId: "finder" }],
        suggestions: list.slice(0, 3).map((project) => `Tell me about ${project.name}`),
      };
    },
  },
  {
    id: "project-detail",
    examples: ["Tell me about the Netflix clone"],
    score: (q, m) => {
      const index = findProject(q.text);
      if (index !== null) return isOpen(q) && has(q, "demo", "video") ? 0.6 : 0.9;
      if (m.project !== undefined && has(q, "next project", "next one", "another project", "previous project")) return 0.88;
      return 0;
    },
    run: (q, m) => {
      const all = projects();
      let index = findProject(q.text);
      if (index === null) index = has(q, "previous") ? (m.project! - 1 + all.length) % all.length : (m.project! + 1) % all.length;
      const project = all[index];
      m.project = index;
      m.focus = "project";
      m.link = project.demo;
      const open = { "Live Site": "Open the live site", GitHub: "Open the repo", "LinkedIn Post": "Open the post" }[project.link];
      const video = videoOfProject(project);
      if (!video) return { text: describeProject(project), source: `Projects · ${project.name}`, suggestions: [open, "Next project"] };
      m.video = video.id;
      const alias = video.title !== project.name ? `, shown as “${video.title}”` : "";
      return {
        text: `${describeProject(project)}\n\nIt has a ${timestamp(video.duration)} intro video${alias}: ask me to play it.`,
        source: `Projects · ${project.name}`,
        card: videoCard(video),
        suggestions: ["Play the intro video", open, "Next project"],
      };
    },
  },
  {
    id: "open-demo",
    command: true,
    examples: ["Open the live site"],
    score: (q, m) => {
      const named = findProject(q.text);
      if ((named !== null || m.link) && has(q, "demo", "live", "live site", "repo", "repository", "post", "video", "watch")) return 0.92;
      return m.link && isShort(q, 3) && hasExact(q, "open it", "show me", "show it", "play it", "watch it", "open that") ? 0.88 : 0;
    },
    run: (q, m) => {
      const named = findProject(q.text);
      const url = named !== null ? projects()[named].demo : m.link;
      if (!url) return { text: "Which project? Ask me to show the projects first." };
      return { text: "Opening it.", actions: [{ type: "open-url", url }] };
    },
  },
  {
    id: "project-pick",
    examples: ["What's his best project?", "Which project should I look at first?"],
    score: (q) => (has(q, "best project", "favourite project", "favorite project", "most impressive project", "biggest project", "coolest project", "top project", "main project", "flagship", "which project should", "which one should i look", "where should i start", "most complex project", "proudest project") ? 0.93 : 0),
    run: (_, m) => {
      const project = suggestedProject();
      const index = projects().findIndex((item) => item.id === project.id);
      const video = videoOfProject(project);
      m.project = index;
      m.focus = "project";
      m.link = project.demo;
      if (video) m.video = video.id;
      const extras = [project.link === "Live Site" ? "a live site" : null, video ? `a ${timestamp(video.duration)} intro video` : null, `${project.tech.length} technologies`].filter(Boolean) as string[];
      return {
        text: `If you only look at one, I'd start with ${project.name}: ${project.summary} It has ${listJoin(extras)}. His résumé doesn't rank his projects, so that's my pick, not his.`,
        source: `Projects · ${project.name}`,
        card: video ? videoCard(video) : undefined,
        suggestions: [video ? "Play the intro video" : "Open the live site", "Show me the projects"],
      };
    },
  },

  // Work history
  {
    id: "experience",
    examples: ["What's his experience?", "Where did he work?"],
    score: (q) => {
      if (findJob(q.text) !== null || asksDuration(q) || asksWhen(q)) return 0;
      const asks = has(q, "experience", "worked at", "work history", "career", "job", "jobs", "employer", "employers", "company", "companies", "years of", "how long has he", "where did he work", "where does he work", "where has he worked", "who did he work for", "who does he work for", "workplace");
      return asks && !findTech(q.text) ? 0.88 : 0;
    },
    run: (_, m) => {
      const items = experience();
      if (items.length) m.more = { text: experienceHighlights(), source: "Résumé · Experience" };
      m.job = 0;
      m.focus = "job";
      const names = jobs().map((job) => job.company);
      return {
        text: items.length ? `From his résumé:\n${items.map((item) => `• ${item}`).join("\n")}` : "His résumé here doesn't list experience.",
        source: "Résumé · Experience",
        suggestions: ["Tell me more", ...names.slice(0, 2).map((name) => `How long was he at ${name}?`)],
      };
    },
  },
  {
    id: "job-detail",
    examples: ["What did he do at ParkMate?", "Tell me about Brototype"],
    score: (q, m) => {
      if (findJob(q.text) === null || asksDuration(q) || asksWhen(q)) return 0;
      if (has(q, "tell me about", "about", "what did he do", "what does he do", "what was", "role", "job", "work", "worked", "responsibilities", "duties", "did he do", "highlights", "achievements", "do at")) return 0.9;
      if (m.focus === "job" && isFollowUp(q)) return 0.88;
      return isShort(q, 2) ? 0.7 : 0.4;
    },
    run: (q, m) => {
      const index = findJob(q.text)!;
      const job = jobs()[index];
      m.job = index;
      m.focus = "job";
      const shown = job.highlights.slice(0, 3);
      const rest = job.highlights.slice(3);
      if (rest.length) m.more = { text: `The rest at ${job.company}:\n${rest.map((line) => `• ${line}`).join("\n")}`, source: `Résumé · ${job.company}` };
      const others = jobs().filter((_, position) => position !== index);
      return {
        text: `${job.role} at ${job.company}, ${job.place}: ${describeTenure(job, now())}. ${describeEnd(job, now())}.\n\n${shown.map((line) => `• ${line}`).join("\n")}`,
        source: `Résumé · ${job.company}`,
        suggestions: [...(rest.length ? ["Tell me more"] : []), `How long was he at ${job.company}?`, ...others.slice(0, 1).map((other) => `What did he do at ${other.company}?`)],
      };
    },
  },
  {
    id: "tenure",
    examples: ["How many years of experience does he have?", "How long was he at ParkMate?", "When did he join ParkMate?"],
    score: (q) => {
      if (!asksDuration(q) && !asksWhen(q)) return 0;
      if (findJob(q.text) !== null || findSchool(q.text) !== null) return 0.94;
      if (aboutHim(q) && (hasExact(q, ...WORK_WORDS) || hasExact(q, ...STARTED, ...ENDED) || has(q, "studying", "learning", "studied"))) return 0.93;
      return has(q, "years of experience", "how much experience", "how experienced") ? 0.93 : 0;
    },
    run: (q, m) => {
      const when = now();
      const jobIndex = findJob(q.text);
      const studies = education();
      const schoolIndex = findSchool(q.text) ?? (jobIndex === null && has(q, "studying", "learning", "studied", "course") ? 0 : null);
      const started = hasExact(q, ...STARTED) || has(q, "since when");
      const ended = hasExact(q, ...ENDED) || has(q, "last day");

      if (jobIndex !== null) {
        const job = jobs()[jobIndex];
        m.job = jobIndex;
        m.focus = "job";
        const stillThere = describeEnd(job, when);
        const text = ended && !started
          ? (stillThere.startsWith("He works") ? `He hasn't left: he's still at ${job.company}, since ${job.from}.` : `He left ${job.company} in ${job.to}. ${stillThere}.`)
          : started && !ended
            ? `He joined ${job.company} in ${job.from}, as ${job.role}.`
            : `He ${stillThere.startsWith("He works") ? "has been" : "was"} at ${job.company} for ${describeTenure(job, when)}. ${stillThere}.`;
        return { text, source: `Résumé · ${job.company}`, suggestions: [`What did he do at ${job.company}?`, "How many years of experience does he have?"] };
      }
      if (schoolIndex !== null && schoolIndex < studies.length) {
        m.school = schoolIndex;
        m.focus = "school";
        return { text: describeStudy(schoolIndex, when), source: "Résumé · Education", suggestions: ["What is he learning?"] };
      }

      // No job named: his whole career. The résumé's own claim goes next to what the dates add up to.
      const all = jobs();
      const { text: total, claimed } = careerLength(when);
      const perJob = all.map((job) => `${describeMonths(monthsBetween(job.from, job.to, when))} at ${job.company}`);
      const first = all[all.length - 1];
      let text: string;
      if (started && !ended) text = `His first role started in ${first.from}: ${first.role} at ${first.company}. ${all.length > 1 ? `He joined ${all[0].company} in ${all[0].from}.` : ""}`.trim();
      else if (ended && !started) text = all.map((job) => (describeEnd(job, when).startsWith("He works") ? `He's still at ${job.company}.` : `He left ${job.company} in ${job.to}.`)).reverse().join(" ");
      else text = `${claimed ? `His résumé says ${claimed} of hands-on experience. ` : ""}Going by the dates he has worked for ${total}: ${listJoin(perJob.slice().reverse())}.`;
      return { text, source: "Résumé · Experience", suggestions: all.slice(0, 2).map((job) => `What did he do at ${job.company}?`) };
    },
  },
  {
    id: "metrics",
    examples: ["What are his biggest achievements?", "What impact did he have?"],
    score: (q) => {
      if (has(q, "achievements", "achievement", "accomplishments", "accomplishment", "impact", "numbers", "stats", "statistics", "proud", "metrics", "measurable", "key wins", "results")) return 0.92;
      const superlative = has(q, "biggest", "best", "greatest", "most impressive", "proudest", "major", "key", "main", "top");
      return superlative && has(q, "improvement", "win", "contribution", "thing he did", "accomplishment", "achievement", "result", "impact", "work") && !has(q, "project") ? 0.9 : 0;
    },
    run: (_, m) => {
      const items = numberedHighlights();
      if (!items.length) return { text: "His résumé doesn't list any numbers I can quote." };
      const shown = items.slice(0, 4);
      m.job = 0;
      m.focus = "job";
      if (items.length > shown.length) m.more = { text: `A few more numbers:\n${items.slice(4, 8).map((item) => `• At ${item.company}: ${item.line}`).join("\n")}`, source: "Résumé · Experience" };
      return {
        text: `The numbers on his résumé:\n${shown.map((item) => `• At ${item.company}: ${item.line}`).join("\n")}`,
        source: "Résumé · Experience",
        suggestions: [...(items.length > shown.length ? ["Tell me more"] : []), "What did he do at ParkMate?"],
      };
    },
  },
  {
    id: "counts",
    examples: ["How many projects does he have?", "How many skills does he list?"],
    score: (q) => {
      if (!has(q, "how many", "number of", "count of", "total number")) return 0;
      if (findJob(q.text) !== null || has(q, "years", "months", "year", "month")) return 0;
      return has(q, "projects", "project", "skills", "skill", "technologies", "technology", "tools", "frameworks", "companies", "company", "jobs", "employers", "roles", "apps", "applications", "videos", "video", "chapters") ? 0.92 : 0;
    },
    run: (q) => {
      const all = projects();
      if (has(q, "chapters")) {
        const video = VIDEOS[0];
        return video ? { text: `The ${video.title} intro has ${video.chapters.length} chapters, from “${video.chapters[0].title}” to “${video.chapters.at(-1)!.title}”.`, suggestions: chapterChips(video) } : { text: "There are no videos here." };
      }
      if (has(q, "videos", "video")) return { text: `There ${VIDEOS.length === 1 ? "is 1 video" : `are ${VIDEOS.length} videos`}: ${listJoin(VIDEOS.map((video) => `${video.title} (${timestamp(video.duration)})`))}.`, suggestions: ["Play the intro video"] };
      if (has(q, "skills", "skill", "technologies", "technology", "tools", "frameworks")) {
        const groups = skillGroups();
        const total = groups.reduce((sum, group) => sum + group.skills.length, 0);
        return { text: `He lists ${total} skills in ${groups.length} groups: ${listJoin(groups.map((group) => `${group.category} (${group.skills.length})`))}.`, source: "Résumé · Skills", suggestions: ["What are his skills?"] };
      }
      if (has(q, "companies", "company", "jobs", "employers", "roles")) {
        const all2 = jobs();
        return { text: `He has had ${all2.length} role${all2.length === 1 ? "" : "s"}: ${listJoin(all2.map((job) => `${job.role} at ${job.company}`))}.`, source: "Résumé · Experience", suggestions: ["What's his experience?"] };
      }
      if (has(q, "apps", "applications") && has(q, "site", "portfolio", "desktop", "here", "this")) return { text: "I can list them: ask me “what apps are on this site?”", suggestions: ["What apps are on this site?"] };
      return { text: `He lists ${all.length} projects: ${describeLinks()}.`, source: "Résumé · Projects", suggestions: ["Show me the projects", "What's his best project?"] };
    },
  },
  {
    id: "education",
    examples: ["What did he study?", "What course is he taking?"],
    score: (q) => (has(q, "education", "study", "studied", "studying", "degree", "college", "university", "qualification", "graduate", "graduated", "school", "course", "courses", "certification", "certificate") || hasExact(q, "btech", "b tech") || findSchool(q.text) !== null ? 0.88 : 0),
    run: (_, m) => {
      const items = education();
      if (!items.length) return { text: "His résumé here doesn't mention education." };
      m.school = 0;
      m.focus = "school";
      return { text: items.map((_item, index) => describeStudy(index, now())).join("\n"), source: "Résumé · Education", suggestions: ["How long has he been studying?", "What is he up to now?"] };
    },
  },
  {
    id: "personal",
    examples: ["Where does he live?"],
    score: (q) => (has(q, "where does he live", "where is he from", "where is he based", "where is adwaith", "location", "how old", "his age", "birthday", "married", "girlfriend", "salary", "hobbies") ? 0.85 : 0),
    run: (q) => has(q, "where", "location")
      ? { text: `He's based in ${contact.location}.`, source: "Profile", suggestions: ["What time is it for him?", "How can I contact him?"] }
      : { text: "That isn't something Adwaith shares in his portfolio. You could ask him directly.", suggestions: ["How can I contact him?"] },
  },
  {
    id: "his-time",
    examples: ["What time is it for him?", "Is it a good time to call him?"],
    score: (q) => {
      const him = aboutHim(q);
      const asks = has(q, "local time", "time zone", "timezone", "time is it for him", "what time is it there", "his time", "time there", "time for him", "what time does he");
      if (asks && (him || has(q, "there", "kochi"))) return 0.94;
      if (him && has(q, "what time", "awake", "asleep", "sleeping", "good time to", "okay to call", "ok to call", "business hours", "office hours")) return 0.94;
      return has(q, "good time to call", "good time to email", "good time to reach", "good time to message") ? 0.94 : 0;
    },
    run: (q) => {
      const zone = zoneOf(contact.location) ?? zoneOf(PROFILE.country);
      if (!zone) return { text: "I don't know which time zone he's in." };
      const { time, day, relation, hour, zoneName } = timeIn(zone);
      const asksToCall = has(q, "call", "ring", "phone", "good time", "awake", "asleep", "sleeping", "reach", "message", "disturb", "email", "ok to", "okay to", "business hours", "office hours");
      const verdict = hour >= 9 && hour < 20 ? "That's a good time to call."
        : hour >= 7 && hour < 22 ? "It's a bit early or late for a call, but fine for a message."
          : "It's the middle of the night there, so an email is better.";
      return { text: `It's ${time}${day} in ${PROFILE.city}, ${relation} (${zoneName}).${asksToCall ? ` ${verdict}` : ""}`, source: "Profile · worked out from the clock", suggestions: ["Email him", "Call him"] };
    },
  },
  {
    id: "availability",
    examples: ["Is he open to work?"],
    score: (q) => (has(q, "open to work", "available", "availability", "hire", "hiring", "freelance", "looking for a job", "job offer", "recruit", "can i hire") ? 0.88 : 0),
    run: () => ({
      text: `The portfolio doesn't state his availability, so the best way is to ask him directly:\n${contactSummary()}`,
      actions: [{ type: "open-app", appId: "contact" }],
      suggestions: ["Email him", "Open his résumé"],
    }),
  },
  {
    id: "contact",
    examples: ["How can I contact him?", "What's his email?"],
    score: (q) => {
      if (isOpen(q) && hasExact(q, "github", "linkedin", "linked in")) return 0.4;
      return has(q, "contact", "reach", "get in touch", "email address", "his email", "phone", "number", "mobile", "his github", "his linkedin", "his website", "social", "socials", "connect with") ? 0.86 : 0;
    },
    run: (q) => {
      if (has(q, "website")) return { text: `His website is ${contact.website}.` };
      if (has(q, "email")) return { text: `Adwaith's email is ${contact.email}.`, suggestions: ["Email him"] };
      if (has(q, "phone", "number", "mobile", "call")) return { text: `Adwaith's phone number is ${contact.phone}.`, suggestions: ["Call him"] };
      if (hasExact(q, "github")) return { text: `He's ${contact.github} on GitHub.`, suggestions: ["Open his GitHub"] };
      if (hasExact(q, "linkedin", "linked in")) return { text: `He's on LinkedIn at ${contact.linkedin}.`, suggestions: ["Open his LinkedIn"] };
      return { text: `You can reach Adwaith here:\n${contactSummary()}`, actions: [{ type: "open-app", appId: "contact" }], suggestions: ["Email him", "Open his LinkedIn"] };
    },
  },
  {
    id: "email-call",
    command: true,
    examples: ["Email him", "Call Adwaith"],
    score: (q) => (startsWith(q, /^(please )?(email|mail|e-mail|send (him |adwaith )?(an? )?(email|mail|message|text|note)|write|message|text|call|phone|ring)\b/) && !has(q, "email address", "what is") ? 0.9 : 0),
    run: (q) => {
      const call = has(q, "call", "phone", "ring");
      const action: SiriAction = { type: "open-url", url: call ? `tel:${PROFILE.phone}` : `mailto:${PROFILE.email}` };
      return { text: call ? `Calling Adwaith on ${contact.phone}.` : `Starting an email to ${contact.email}.`, actions: [action] };
    },
  },
  {
    id: "resume",
    command: true,
    examples: ["Open his résumé"],
    score: (q) => (hasExact(q, "resume") && !has(q, "analyzer", "analyser") ? (has(q, "experience", "education", "study") ? 0.5 : 0.92) : 0),
    run: () => ({ text: "Here's Adwaith's résumé.", actions: [{ type: "open-url", url: PROFILE.resume }] }),
  },
  {
    id: "this-site",
    examples: ["How was this site built?"],
    score: (q) => (has(q, "this site", "this website", "this portfolio", "this page", "source code", "how was this", "how is this made", "how did he build this", "built with", "made with") && !findProject(q.text) ? 0.85 : 0),
    run: () => ({
      text: "This portfolio is built with Next.js 16, React 19 and TypeScript, styled with Tailwind CSS and animated with GSAP. Everything, me included, runs in your browser.",
      suggestions: ["Open his GitHub", "Who is Adwaith?"],
    }),
  },

  // The intro video
  {
    id: "video-play",
    command: true,
    examples: ["Play the intro video", "Watch the Clockwork intro"],
    score: (q, m) => {
      const request = videoRequest(q, m);
      if (!request || request.info) return 0;
      // A place in the video is the chapter intent's job.
      if (request.chapter || request.at !== null) return 0;
      if (request.watch) return 0.96;
      return request.explicit && isShort(q, 3) ? 0.8 : 0;
    },
    run: (q, m) => {
      const { video } = videoRequest(q, m)!;
      m.video = video.id;
      m.focus = "video";
      const project = projects().findIndex((item) => item.id === video.project);
      if (project >= 0) m.project = project;
      return {
        text: `Playing the ${video.title} intro. It runs ${timestamp(video.duration)}.`,
        actions: [play(video, 0)],
        card: videoCard(video),
        source: `Video · ${video.title}`,
        suggestions: ["What's in the video?", ...chapterChips(video)],
      };
    },
  },
  {
    id: "video-chapter",
    command: true,
    examples: ["Jump to the part about spam protection", "Skip to the approval step", "Go to 0:46"],
    score: (q, m) => {
      const request = videoRequest(q, m);
      if (!request || (!request.chapter && request.at === null)) return 0;
      if (request.explicit) return 0.95;
      return request.jump ? 0.93 : 0;
    },
    run: (q, m) => {
      const { video, chapter, at, jump, watch, restart } = videoRequest(q, m)!;
      m.video = video.id;
      m.focus = "video";
      const target = chapter ?? chapterAt(video, at ?? 0);
      const start = at !== null && !chapter ? at : target.at;
      const goes = jump || watch || restart || hasExact(q, "take", "show", "open");
      const place = timestamp(start);
      if (!goes) {
        return {
          text: `At ${place} in the ${video.title} intro, “${target.title}”: ${target.about}`,
          source: `Video · ${video.title} · ${place}`,
          card: videoCard(video, target),
          suggestions: ["Play that part", "Play the whole video"],
        };
      }
      return {
        text: `Jumping to ${place}, “${target.title}”: ${target.about}`,
        actions: [play(video, start)],
        source: `Video · ${video.title} · ${place}`,
        card: videoCard(video, target),
        suggestions: ["What's in the video?", ...chapterChips(video).filter((chip) => !chip.includes(target.title))],
      };
    },
  },
  {
    id: "video-info",
    examples: ["How long is the video?", "What's in the intro video?"],
    score: (q, m) => {
      const request = videoRequest(q, m);
      if (!request || request.chapter || request.at !== null) return 0;
      return request.info ? 0.94 : 0;
    },
    run: (q, m) => {
      const { video } = videoRequest(q, m)!;
      m.video = video.id;
      m.focus = "video";
      const length = `${timestamp(video.duration)} (${Math.round(video.duration)} seconds)`;
      const asksLength = has(q, "how long", "duration", "length", "runtime");
      const asksChapters = has(q, "chapters", "how many chapters");
      const text = asksChapters
        ? `It has ${video.chapters.length} chapters:\n${video.chapters.map((chapter) => `• ${timestamp(chapter.at)} ${chapter.title}`).join("\n")}`
        : `${asksLength ? `The ${video.title} intro is ${length} long. ` : ""}${video.summary}${asksLength ? "" : ` It runs ${length}, in ${video.chapters.length} chapters.`}`;
      return { text, source: `Video · ${video.title}`, card: videoCard(video), suggestions: ["Play the video", ...chapterChips(video)] };
    },
  },

  {
    id: "more",
    examples: ["Tell me more"],
    score: (q, m) => (m.more && /^(tell me more|more|go on|continue|what else|keep going|more details|details|and|and then|tell me more about (him|it|that))$/.test(q.text) ? 0.9 : 0),
    run: (_, m) => m.more!,
  },
];
