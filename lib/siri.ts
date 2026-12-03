// Siri's "brain". For now it runs entirely in the browser with simple intent matching, so it is free,
// instant and works offline. docs/SIRI_PLAN.md describes swapping in a free, open-source language model
// later: that model will return the same SiriReply shape, and this matcher stays as the fallback.

import { APPS, type AppId } from "@/constants/apps";
import { terminalFilesystem, type TerminalFile } from "@/constants/terminal";
import { WALLPAPERS, getSettings, type Settings } from "@/lib/settings";

export type SiriAction =
  | { type: "open-app"; appId: AppId }
  | { type: "settings"; patch: Partial<Settings> }
  | { type: "open-url"; url: string }
  | { type: "lock" };

export type SiriReply = {
  text: string;
  actions?: SiriAction[];
  /** Follow-up questions shown as chips. */
  suggestions?: string[];
};

export const STARTER_SUGGESTIONS = ["Who is Adwaith?", "What are Adwaith's skills?", "Show me the projects", "Turn on dark mode"];

// ─── Portfolio knowledge, read from the same data the Terminal app shows ─────
function findFile(files: TerminalFile[], id: string): TerminalFile | undefined {
  for (const file of files) {
    if (file.id === id) return file;
    const found = file.children && findFile(file.children, id);
    if (found) return found;
  }
}

const fileText = (id: string) => findFile(terminalFilesystem, id)?.content?.trim() ?? "";

/** "Label: value" lines from a profile file, minus its heading. */
const bodyLines = (id: string) => fileText(id).split("\n").slice(1).map((line) => line.trim()).filter(Boolean);

function projects() {
  const folder = terminalFilesystem.find((file) => file.id === "projects");
  return (folder?.children ?? []).map((project) => {
    const description = project.children?.find((file) => file.title === "description.txt")?.content ?? "";
    const [name, summary] = description.split("\n");
    return { name: name || project.title, summary: summary ?? "" };
  });
}

/** The intro file is written by Adwaith in the first person; Siri retells it ("Adwaith is a…"). */
function introduction() {
  const [, headline = "", ...rest] = fileText("about-me").split("\n").map((line) => line.trim()).filter(Boolean);
  const description = headline.replace(/^an?\s+/i, (article) => article.toLowerCase());
  return [`Adwaith is ${description}`, ...rest].join("\n\n");
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const APP_ALIASES: Record<string, AppId> = {
  settings: "system-settings",
  preferences: "system-settings",
  portfolio: "finder",
  files: "finder",
  browser: "safari",
  articles: "safari",
  blog: "safari",
  gallery: "photos",
  pictures: "photos",
  skills: "terminal",
  "apple music": "music",
  songs: "music",
};

function findApp(text: string): AppId | null {
  for (const [alias, id] of Object.entries(APP_ALIASES)) if (text.includes(alias)) return id;
  const app = APPS.find((item) => !item.system && item.id !== "siri" &&
    [item.name, item.desktopLabel, item.id].some((name) => name && text.includes(name.toLowerCase())));
  return app?.id ?? null;
}

const has = (text: string, ...words: string[]) => words.some((word) => new RegExp(`\\b${word}\\b`).test(text));
const number = (text: string) => { const match = text.match(/(\d{1,3})\s*%?/); return match ? Math.min(100, Number(match[1])) : null; };
const turnsOff = (text: string) => has(text, "off", "disable", "stop", "deactivate");

const JOKES = [
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "There are 10 kinds of people: those who understand binary and those who don't.",
  "I'd tell you a UDP joke, but you might not get it.",
];

// ─── Intents ─────────────────────────────────────────────────────────────────
export function answer(input: string): SiriReply {
  const text = input.toLowerCase().replace(/[?!.,]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return { text: "What can I help you with?", suggestions: STARTER_SUGGESTIONS };

  // Commands first: "open notes", "turn on dark mode", "volume 40%"…
  if (has(text, "open", "launch", "start", "show") && !has(text, "projects?", "skills?", "resume", "cv")) {
    const appId = findApp(text);
    if (appId) {
      const app = APPS.find((item) => item.id === appId)!;
      return { text: `Opening ${app.name}.`, actions: [{ type: "open-app", appId }] };
    }
  }

  if (has(text, "dark mode", "dark")) {
    return turnsOff(text)
      ? { text: "Switched to Light mode.", actions: [{ type: "settings", patch: { appearance: "light" } }] }
      : { text: "Dark mode is on.", actions: [{ type: "settings", patch: { appearance: "dark" } }] };
  }
  if (has(text, "light mode", "light")) return { text: "Switched to Light mode.", actions: [{ type: "settings", patch: { appearance: "light" } }] };

  if (has(text, "volume", "louder", "quieter", "mute", "unmute")) {
    const current = getSettings().volume;
    const volume = has(text, "unmute") ? 70 : has(text, "mute") ? 0 : number(text) ?? (has(text, "up", "louder", "increase") ? Math.min(100, current + 20) : Math.max(0, current - 20));
    return { text: volume === 0 ? "Sound is muted." : `Volume set to ${volume}%.`, actions: [{ type: "settings", patch: { volume } }] };
  }

  if (has(text, "brightness", "brighter", "dimmer", "dim")) {
    const current = getSettings().brightness;
    const brightness = Math.max(20, number(text) ?? (has(text, "up", "brighter", "increase") ? Math.min(100, current + 20) : current - 20));
    return { text: `Brightness set to ${brightness}%.`, actions: [{ type: "settings", patch: { brightness } }] };
  }

  if (has(text, "night shift")) {
    const on = !turnsOff(text);
    return { text: `Night Shift is ${on ? "on" : "off"}.`, actions: [{ type: "settings", patch: { nightShift: on } }] };
  }

  for (const [key, word] of [["wifi", "wi fi|wifi|wi-fi"], ["bluetooth", "bluetooth"]] as const) {
    if (new RegExp(word).test(text)) {
      const on = !turnsOff(text);
      return { text: `${key === "wifi" ? "Wi-Fi" : "Bluetooth"} is ${on ? "on" : "off"}.`, actions: [{ type: "settings", patch: { [key]: on } }] };
    }
  }

  if (has(text, "wallpaper", "background")) {
    const index = WALLPAPERS.findIndex((item) => item.id === getSettings().wallpaper);
    const next = WALLPAPERS[(index + 1) % WALLPAPERS.length];
    return { text: `Here's ${next.name}.`, actions: [{ type: "settings", patch: { wallpaper: next.id } }] };
  }

  if (has(text, "lock")) return { text: "Locking the screen.", actions: [{ type: "lock" }] };

  if (has(text, "music", "song", "play")) {
    return { text: "Opening Music. Press play to start the song.", actions: [{ type: "open-app", appId: "music" }] };
  }

  // Questions about Adwaith.
  if (has(text, "skills?", "stack", "technologies", "tech", "languages", "know")) {
    return { text: `Adwaith works with:\n${bodyLines("about-skills").join("\n")}`, suggestions: ["Show me the projects", "How can I contact Adwaith?"] };
  }

  if (has(text, "projects?", "work", "built", "portfolio")) {
    const list = projects().map((project) => `• ${project.name}: ${project.summary}`).join("\n");
    return { text: `Here's some of Adwaith's work:\n${list}`, actions: [{ type: "open-app", appId: "finder" }], suggestions: ["What are Adwaith's skills?"] };
  }

  if (has(text, "contact", "email", "hire", "reach", "linkedin", "github", "twitter")) {
    return { text: `You can reach Adwaith here:\n${bodyLines("about-contact").join("\n")}`, actions: [{ type: "open-app", appId: "contact" }] };
  }

  if (has(text, "resume", "cv")) {
    return { text: "Here's Adwaith's résumé.", actions: [{ type: "open-url", url: "/files/resume.pdf" }] };
  }

  if (has(text, "who", "about", "adwaith", "tell me")) {
    if (has(text, "you") && !has(text, "adwaith")) {
      return { text: "I'm Siri, the assistant in Adwaith's portfolio. Ask me about Adwaith, or tell me to open an app or change a setting.", suggestions: STARTER_SUGGESTIONS };
    }
    return { text: introduction(), suggestions: ["What are Adwaith's skills?", "Show me the projects"] };
  }

  if (has(text, "time")) return { text: `It's ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.` };
  if (has(text, "date", "day", "today")) return { text: `Today is ${new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}.` };

  if (has(text, "help") || text.includes("can you do")) {
    return { text: "I can tell you about Adwaith's skills, projects and contact details, open any app, and change settings like dark mode, volume, brightness, Wi-Fi and the wallpaper.", suggestions: STARTER_SUGGESTIONS };
  }

  if (has(text, "joke", "funny")) return { text: JOKES[Math.floor(Math.random() * JOKES.length)] };
  if (has(text, "hi", "hello", "hey", "yo")) return { text: "Hi there! What can I help you with?", suggestions: STARTER_SUGGESTIONS };
  if (has(text, "thanks", "thank")) return { text: "You're welcome!" };

  return {
    text: "I'm not sure about that one yet. I can tell you about Adwaith, open apps, or change settings like dark mode and volume.",
    suggestions: STARTER_SUGGESTIONS,
  };
}
