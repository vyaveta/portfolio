"use client";

// What Spotlight finds, on the phone and on the Mac: apps, everything on the résumé (projects, skills, jobs), ways to
// get in touch, Settings panes, the song and the video, and sums, worked out as you type. Anything else can go to
// Siri, whose answers are local too (lib/siri).

import type { ComponentType } from "react";
import { AtSign, Briefcase, Calculator, Code, Download, GraduationCap, Moon, Phone, Sun, UserPlus, type LucideProps } from "lucide-react";
import { getApp, type AppDefinition, type AppId } from "@/constants/apps";
import { TRACKS } from "@/constants/music";
import { PROFILE, displayPhone } from "@/constants/profile";
import { EDUCATION, EXPERIENCE, PROJECTS, SKILLS } from "@/constants/resume";
import { PANELS } from "@/constants/settings-panels";
import { VIDEOS } from "@/constants/videos";
import { callAdwaith, downloadResume, emailAdwaith, saveContact } from "@/lib/contact";
import { playTrack } from "@/lib/music";
import { requestPlace } from "@/lib/places";
import { requestVideo } from "@/lib/player";
import { updateSettings } from "@/lib/settings";
import { calculate, formatNumber } from "@/lib/siri/math";

export type SearchIcon =
  | { app: AppDefinition }
  | { project: string }
  | { image: string; /** Wide, like a video's still. */ wide?: boolean }
  | { glyph: ComponentType<LucideProps>; color: string };

export type SearchResult = {
  id: string;
  title: string;
  detail?: string;
  icon: SearchIcon;
  /** Runs first… */
  run?: () => void;
  /** …then this app opens… */
  open?: AppId;
  /** …or Siri is asked this. */
  ask?: string;
  /** Copies this instead, and search stays open. */
  copy?: string;
  /** How well it fits, 0–100. */
  score: number;
};

export type SearchSection = { title: string; results: SearchResult[] };

/** Other words an app goes by. */
const APP_WORDS: Partial<Record<AppId, string>> = {
  finder: "portfolio projects files folders finder",
  safari: "safari browser web links reading blog",
  photos: "photos pictures images wallpapers camera gallery",
  contact: "contacts email phone hire reach",
  terminal: "terminal skills shell command line stack",
  spotify: "playlist songs",
  music: "songs player faded",
  resume: "cv résumé curriculum vitae hire",
  "app-store": "projects work built apps store",
  "system-settings": "settings preferences options",
  clock: "alarm timer stopwatch time",
  calendar: "events dates schedule",
  player: "video movie quicktime",
  "mission-control": "windows desktops spaces expose",
};

const splitWords = (text: string) => text.toLowerCase().split(/[\s\-–—./&()]+/).filter(Boolean);

/** How well `name` fits what was typed: the name itself first, then its start, then a word in it, then any of the
 *  `extra` words it's also known by. */
function fit(typed: string, name: string, extra = ""): number {
  const text = name.toLowerCase();
  if (text === typed) return 100;
  if (text.startsWith(typed)) return 92;
  const words = splitWords(text);
  if (words.some((word) => word.startsWith(typed))) return 82;
  // Every word typed starts one of its words, in any order: "store cry" finds Crystal Stores.
  const parts = splitWords(typed);
  if (parts.length > 1 && parts.every((part) => words.some((word) => word.startsWith(part)))) return 78;
  if (typed.length > 2 && text.includes(typed)) return 60;
  if (typed.length > 1) {
    const others = splitWords(extra);
    if (others.includes(typed)) return 56;
    if (parts.length && parts.every((part) => [...words, ...others].some((word) => word.startsWith(part)))) return 48;
  }
  return 0;
}

const best = (results: SearchResult[], count: number) => results.filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, count);

function projects(typed: string): SearchResult[] {
  return PROJECTS.map((project) => {
    const byName = fit(typed, project.name, project.keywords.join(" "));
    // Something it's built with: "react" lists the projects that use it.
    const tech = byName ? undefined : project.tech.find((item) => fit(typed, item) >= 82);
    return {
      id: `project-${project.id}`,
      title: project.name,
      detail: tech ? `Built with ${tech}` : project.summary,
      icon: { project: project.id },
      run: () => requestPlace("app-store", project.id),
      open: "app-store",
      score: byName || (tech ? 50 : 0),
    };
  });
}

function people(typed: string): SearchResult[] {
  const name = PROFILE.firstName;
  const items: (Omit<SearchResult, "score"> & { words: string })[] = [
    { id: "email", title: `Email ${name}`, detail: PROFILE.email, icon: { glyph: AtSign, color: "#0a84ff" }, run: emailAdwaith, words: "mail message contact hire write reach adwaith" },
    { id: "call", title: `Call ${name}`, detail: displayPhone(PROFILE.phone), icon: { glyph: Phone, color: "#34c759" }, run: callAdwaith, words: "phone number ring mobile contact reach adwaith" },
    { id: "resume-pdf", title: "Download Résumé", detail: "PDF", icon: { glyph: Download, color: "#ff453a" }, run: downloadResume, words: "resume cv pdf hire document save" },
    { id: "save-contact", title: "Save Contact", detail: "vCard for your address book", icon: { glyph: UserPlus, color: "#8e8e93" }, run: saveContact, words: "vcard address book adwaith contact" },
  ];
  return items.map(({ words, ...item }) => ({ ...item, score: fit(typed, item.title, words) }));
}

function background(typed: string): SearchResult[] {
  return [
    ...EXPERIENCE.map((job) => ({
      id: `job-${job.company}`, title: job.company, detail: `${job.role} · ${job.from} – ${job.to}`, icon: { glyph: Briefcase, color: "#ff9f0a" }, open: "resume" as const,
      score: fit(typed, job.company, `${job.formerly ?? ""} ${job.role} job work experience ${job.place}`),
    })),
    ...EDUCATION.map((item) => ({
      id: `school-${item.school}`, title: item.school, detail: item.course, icon: { glyph: GraduationCap, color: "#bf5af2" }, open: "resume" as const,
      score: fit(typed, item.school, `${item.course} education course study`),
    })),
  ];
}

function skills(typed: string): SearchResult[] {
  return SKILLS.flatMap(({ category, items }) => items.map((skill) => ({
    id: `skill-${skill}`, title: skill, detail: category, icon: { glyph: Code, color: "#30b0c7" }, open: "terminal" as const,
    // The category's own name lists all of it: "database".
    score: fit(typed, skill) || (category.toLowerCase() === typed || (typed.length > 3 && category.toLowerCase().startsWith(typed)) ? 45 : 0),
  })));
}

function media(typed: string): SearchResult[] {
  return [
    ...TRACKS.map((track) => ({
      id: `song-${track.id}`, title: track.title, detail: `${track.artist} — ${track.album}`, icon: { image: track.cover }, run: () => playTrack(track),
      score: fit(typed, track.title, `${track.artist} ${track.album} song music play`),
    })),
    ...VIDEOS.map((video) => ({
      id: `video-${video.id}`, title: video.fileName, detail: video.tagline, icon: { image: video.poster, wide: true }, run: () => requestVideo(video.id), open: "player" as const,
      score: fit(typed, video.fileName, `${video.title} ${video.keywords.join(" ")} video movie watch intro`),
    })),
  ];
}

function settings(typed: string, dark: boolean): SearchResult[] {
  return [
    {
      id: "dark-mode", title: dark ? "Turn Off Dark Mode" : "Turn On Dark Mode", detail: "Appearance", icon: { glyph: dark ? Sun : Moon, color: "#5e5ce6" },
      run: () => updateSettings({ appearance: dark ? "light" : "dark" }),
      score: fit(typed, "Dark Mode", "light theme appearance night"),
    },
    ...PANELS.map((panel) => ({
      id: `settings-${panel.id}`, title: panel.label, detail: "Settings", icon: { glyph: panel.icon, color: panel.color },
      run: () => requestPlace("system-settings", panel.id), open: "system-settings" as const,
      score: fit(typed, panel.label, panel.keywords),
    })),
  ];
}

/** Everything that fits, best section first. `label` names an app the way this device does. */
export function search(query: string, { apps, label, dark }: { apps: AppDefinition[]; label: (app: AppDefinition) => string; dark: boolean }): SearchSection[] {
  const typed = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!typed) return [];
  const sections: SearchSection[] = [];

  const sum = calculate(typed);
  if (sum) {
    const value = formatNumber(sum.value);
    sections.push({ title: "Calculator", results: [{ id: "sum", title: value, detail: `${query.trim().replace(/\s*=\s*$/, "")} =`, icon: { glyph: Calculator, color: "#ff9f0a" }, copy: value, score: 100 }] });
  }

  const found: SearchSection[] = [
    { title: "Applications", results: best(apps.map((app) => ({ id: `app-${app.id}`, title: label(app), icon: { app }, open: app.id, score: Math.max(fit(typed, label(app), APP_WORDS[app.id]), fit(typed, app.name)) })), 8) },
    { title: "Projects", results: best(projects(typed), 5) },
    { title: "Contact", results: best(people(typed), 3) },
    { title: "Skills", results: best(skills(typed), 5) },
    { title: "Experience", results: best(background(typed), 3) },
    { title: "Music & Videos", results: best(media(typed), 3) },
    { title: "Settings", results: best(settings(typed, dark), 4) },
  ];
  // The section with the best match comes first; sections that tie keep the order above.
  sections.push(...found.filter((section) => section.results.length).sort((a, b) => b.results[0].score - a.results[0].score));

  sections.push({ title: "Siri", results: [{ id: "siri", title: `Ask Siri “${query.trim()}”`, icon: { app: getApp("siri")! }, ask: query.trim(), score: 1 }] });
  return sections;
}

/** Shown before anything is typed. */
export function suggestions(): SearchResult[] {
  const video = VIDEOS[0];
  const [track] = TRACKS;
  return [
    { id: "all-projects", title: "See what I’ve built", detail: `${PROJECTS.length} projects in the App Store`, icon: { app: getApp("app-store")! }, open: "app-store", score: 1 },
    ...(video ? [{ id: `video-${video.id}`, title: `Watch ${video.title}`, detail: video.tagline, icon: { image: video.poster, wide: true }, run: () => requestVideo(video.id), open: "player" as const, score: 1 }] : []),
    { id: "email", title: `Email ${PROFILE.firstName}`, detail: PROFILE.email, icon: { glyph: AtSign, color: "#0a84ff" }, run: emailAdwaith, score: 1 },
    ...(track ? [{ id: `song-${track.id}`, title: `Play ${track.title}`, detail: track.artist, icon: { image: track.cover }, run: () => playTrack(track), score: 1 }] : []),
  ];
}
