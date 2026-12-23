// What Siri can do around the desktop, one intent each: small talk, apps, settings, the clock and maths. Every
// intent scores how well a question fits (0–1), and the best score answers (see ./index.ts). The intents about
// Adwaith, his work and the intro video are in ./about.ts, and the ones for the Calendar in ./calendar.ts. To teach
// Siri something new, add an intent.

import { APPS, getApp, type AppId } from "@/constants/apps";
import { TRACKS } from "@/constants/music";
import { MAX_DESKTOPS, desktopInfo } from "@/lib/desktops";
import { getMusic } from "@/lib/music";
import { ACCENT_COLORS, WALLPAPERS, getSettings } from "@/lib/settings";
import { formatClockTime, getClockState, repeatSummary, stopwatchElapsed, timerLeft } from "@/lib/clock";
import { ABOUT_INTENTS } from "./about";
import { CALENDAR_INTENTS } from "./calendar";
import { calculate, formatNumber } from "./math";
import { listJoin } from "./knowledge";
import { has, hasExact, isFollowUp, isOpen, isShort, startsWith } from "./match";
import { STARTER_SUGGESTIONS } from "./suggestions";
import { describeDuration, parseClockTime, parseDuration, parseRepeatDays, sameWord } from "./text";
import type { Intent, Memory, Query, SiriReply } from "./types";
import { findZone, now, timeIn, timeText } from "./zones";

export { STARTER_SUGGESTIONS };

// ─── Matching helpers ────────────────────────────────────────────────────────
const OFF_WORDS = ["off", "disable", "deactivate", "stop", "hide", "remove", "no"];
const turnsOff = (q: Query) => hasExact(q, ...OFF_WORDS) || has(q, "disable", "deactivate");
const turnsOn = (q: Query) => hasExact(q, "on", "enable", "activate", "show", "start");


// ─── Apps ────────────────────────────────────────────────────────────────────
const APP_ALIASES: Record<string, AppId> = {
  settings: "system-settings", preferences: "system-settings", "control panel": "system-settings",
  portfolio: "finder", files: "finder", folders: "finder", browser: "safari", articles: "safari", blog: "safari", internet: "safari",
  gallery: "photos", pictures: "photos", photos: "photos", skills: "terminal", terminal: "terminal", console: "terminal",
  "apple music": "music", songs: "music", itunes: "music", calc: "calculator", alarm: "clock", alarms: "clock", timer: "clock",
  stopwatch: "clock", "world clock": "clock", linked: "linkedin", "linked in": "linkedin", git: "github", contacts: "contact",
  "address book": "contact", resume: "resume", "app store": "app-store", "appstore": "app-store",
  "all windows": "mission-control", "window overview": "mission-control", "show windows": "mission-control", expose: "mission-control", exposé: "mission-control",
};

/** The app a question mentions: by alias, name or label, forgiving typos ("calculater", "notse"). */
function findApp(q: Query): AppId | null {
  const text = ` ${q.text} `;
  for (const [alias, id] of Object.entries(APP_ALIASES)) if (text.includes(` ${alias} `)) return id;
  const candidates = APPS.filter((app) => !app.system && app.id !== "siri");
  for (const app of candidates) {
    const names = [app.name, app.desktopLabel, app.id].filter(Boolean).map((name) => name!.toLowerCase());
    if (names.some((name) => (name.includes(" ") ? text.includes(` ${name} `) : q.words.some((word) => sameWord(word, name))))) return app.id;
  }
  return null;
}

/** True on a phone, which has one app open at a time: no windows to overview and no desktops to switch between. */
const onPhone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 700px)").matches;

// ─── Desktops (Spaces) ───────────────────────────────────────────────────────
// "new desktop", "go to desktop 2", "next desktop", "which desktop am I on?". Worded narrowly on purpose: the word
// "desktop" also turns up in questions about the wallpaper, the icons and "what's new on the desktop".
// ("open desktop 2" goes to it, so "open" only counts with "new" or "another".)
const NEW_DESKTOP = /\b(?:(?:new|another|extra)\s+(?:desktop|space)|(?:add|create|make)\s+(?:a\s+|an\s+|one\s+)?(?:desktop|space))\b/;
const RELATIVE_DESKTOP = /\b(next|previous|prev|last|first)\s+(?:desktop|space)\b|\b(?:desktop|space)\s+(?:to the\s+)?(left|right)\b/;
const NUMBERED_DESKTOP = /\b(?:desktop|space)\s*(\d)\b/;
const ASKS_DESKTOP = /\b(?:which|what)\s+(?:desktop|space)\b|\bhow many\s+(?:desktops|spaces)\b/;
const aboutDesktops = (q: Query) =>
  !has(q, "wallpaper", "background", "picture", "icons", "widgets") &&
  (NEW_DESKTOP.test(q.text) || RELATIVE_DESKTOP.test(q.text) || NUMBERED_DESKTOP.test(q.text) || ASKS_DESKTOP.test(q.text));

const countDesktops = (count: number) => (count === 1 ? "There's only one desktop" : `There are only ${count} desktops`);

// ─── Small talk ──────────────────────────────────────────────────────────────
const JOKES = [
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "There are 10 kinds of people: those who understand binary and those who don't.",
  "I'd tell you a UDP joke, but you might not get it.",
  "A SQL query walks into a bar, walks up to two tables and asks: \"Can I join you?\"",
  "Why did the developer go broke? Because he used up all his cache.",
  "How many programmers does it take to change a light bulb? None, that's a hardware problem.",
  "I would tell you a joke about CSS, but it wouldn't be in the right place.",
  "Debugging: being the detective in a crime movie where you are also the murderer.",
];
let jokeIndex = Math.floor(Math.random() * JOKES.length);
let lastChance: "coin" | "dice" | "number" = "coin";
const nextJoke = (): SiriReply => {
  jokeIndex = (jokeIndex + 1) % JOKES.length;
  return { text: JOKES[jokeIndex], suggestions: ["Another one", "Who is Adwaith?"] };
};


const HELP_TEXT = [
  "Here's some of what I can do:",
  "• About Adwaith: “What are his skills?”, “Does he know Redux?”, “Tell me about the Netflix clone”, “Email him”",
  "• Apps: “Open Notes”, “Show me his GitHub”",
  "• Windows: “Show all windows”, “New desktop”, “Go to desktop 2”",
  "• Settings: “Dark mode”, “Volume 40%”, “Make the Dock bigger”, “Purple accent”, “Next wallpaper”",
  "• Clock: “Set a timer for 10 minutes”, “Wake me up at 7am on weekdays”, “Start the stopwatch”, “Time in Tokyo”",
  "• Calendar: “What's on my calendar tomorrow?”, “When's my next event?”, “Add lunch with Sam tomorrow at noon to my calendar”, “Undo that”",
  "• Maths: “What's 15% of 240?”",
  "You can chain commands too: “Dark mode and open Notes”.",
].join("\n");

// ─── Settings helpers ────────────────────────────────────────────────────────
type Toggle = NonNullable<Memory["toggle"]>;
const TOGGLES: { key: Exclude<Toggle, "appearance">; name: string; match: (q: Query) => boolean }[] = [
  { key: "nightShift", name: "Night Shift", match: (q) => has(q, "night shift", "nightshift", "warm screen", "blue light") },
  { key: "wifi", name: "Wi-Fi", match: (q) => hasExact(q, "wifi", "wi fi", "wi-fi", "wireless") },
  { key: "bluetooth", name: "Bluetooth", match: (q) => has(q, "bluetooth") },
  { key: "focusMode", name: "Focus", match: (q) => has(q, "focus mode", "do not disturb", "dnd", "focus") },
];

function setToggle(key: Toggle, on: boolean, memory: Memory): SiriReply {
  memory.toggle = key;
  if (key === "appearance") {
    return { text: on ? "Dark mode is on." : "Switched to Light mode.", actions: [{ type: "settings", patch: { appearance: on ? "dark" : "light" } }] };
  }
  const name = TOGGLES.find((item) => item.key === key)!.name;
  return { text: `${name} is ${on ? "on" : "off"}.`, actions: [{ type: "settings", patch: { [key]: on } }] };
}

const isDarkNow = () => {
  const { appearance } = getSettings();
  if (appearance === "auto") return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  return appearance === "dark";
};

/** "40%", "to 40", "at 40", "max", "half": a level from 0 to 100, or null. */
function level(q: Query): number | null {
  if (hasExact(q, "max", "maximum", "full", "100 percent")) return 100;
  if (hasExact(q, "half", "halfway")) return 50;
  if (hasExact(q, "min", "minimum", "lowest")) return 0;
  if (/\bby \d/.test(q.text)) return null; // "up by 10" is a change, not a level
  const n = q.text.match(/(\d{1,3})\s*(%|percent)?/);
  return n ? Math.min(100, Math.max(0, Number(n[1]))) : null;
}

/** How much "louder" / "up by 10" changes a level: the number after "by", or 20. */
const step = (q: Query, up: boolean) => (up ? 1 : -1) * Number(q.text.match(/\bby (\d{1,3})/)?.[1] ?? 20);

// ─── Clock helpers ───────────────────────────────────────────────────────────
function alarmLabel(text: string): string {
  const named = text.match(/\b(?:called|named|labell?ed|label|titled|saying)\s+(.+)$/);
  const purpose = text.match(/\bfor (?!\d|an? |every|each|on |the |tomorrow|today|tonight|weekdays|weekends)([a-z][a-z ]{1,30})$/);
  const raw = (named?.[1] ?? purpose?.[1] ?? "").replace(/\b(every|each|on|at|tomorrow|today|tonight|am|pm)\b.*$/, "").trim();
  return raw ? raw.replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Alarm";
}

function whenAlarmRings(hour: number, minute: number, days: number[]) {
  if (days.length) return repeatSummary(days).toLowerCase().replace(/^every /, "every ");
  const at = now();
  const today = at.getHours() * 60 + at.getMinutes() < hour * 60 + minute;
  return today ? "today" : "tomorrow";
}

// ─── Intents ─────────────────────────────────────────────────────────────────
export const ASSISTANT_INTENTS: Intent[] = [
  // Small talk
  {
    id: "greeting",
    examples: ["Hi", "Good morning"],
    score: (q) => (has(q, "hello", "hey", "hiya", "howdy", "greetings", "good morning", "good afternoon", "good evening") || hasExact(q, "hi", "yo", "sup", "hola", "namaste"))
      ? (isShort(q, 4) ? 0.75 : 0.25) : 0,
    run: () => {
      const hour = now().getHours();
      const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
      return { text: `${part}! What can I help you with?`, suggestions: STARTER_SUGGESTIONS };
    },
  },
  {
    id: "how-are-you",
    examples: ["How are you?"],
    score: (q) => (has(q, "how are you", "how is it going", "how you doing", "how are things", "what is up") ? 0.85 : 0),
    run: () => ({ text: "I'm doing great, thanks for asking! Ready to tell you all about Adwaith.", suggestions: ["Who is Adwaith?", "Show me the projects"] }),
  },
  {
    id: "thanks",
    examples: ["Thanks"],
    score: (q) => (has(q, "thanks", "thank you", "cheers", "appreciate it") ? (isShort(q, 5) ? 0.85 : 0.4) : 0),
    run: () => ({ text: ["You're welcome!", "Happy to help.", "Any time!"][Math.floor(Math.random() * 3)] }),
  },
  {
    id: "bye",
    examples: ["Goodbye"],
    score: (q) => (has(q, "bye", "goodbye", "see you", "good night", "later", "cya") && isShort(q, 4) ? 0.8 : 0),
    run: () => ({ text: "Bye for now! Press ⌥Space whenever you need me." }),
  },
  {
    id: "compliment",
    examples: ["You're awesome"],
    score: (q) => (has(q, "you are", "you rock", "love you", "i like you") && has(q, "awesome", "great", "smart", "cool", "amazing", "best", "rock", "love", "like", "nice", "clever", "helpful") ? 0.75 : 0),
    run: () => ({ text: "That's kind of you! Adwaith built me, so the credit goes to him." }),
  },
  {
    id: "insult",
    examples: ["You're dumb"],
    score: (q) => (has(q, "you are", "you suck", "useless") && has(q, "dumb", "stupid", "useless", "bad", "suck", "terrible", "idiot") ? 0.75 : 0),
    run: () => ({ text: "Fair. I'm a simple assistant that runs in your browser, without a big AI model. Try “help” to see what I'm good at.", suggestions: ["Help"] }),
  },
  {
    id: "siri-self",
    examples: ["Who are you?", "How do you work?"],
    score: (q) => (has(q, "who are you", "what are you", "your name", "are you siri", "is this siri", "are you real", "are you human", "are you an ai", "are you ai", "are you chatgpt", "how do you work", "who made you", "who built you", "who created you") ? 0.9 : 0),
    run: (q) => {
      if (has(q, "who made you", "who built you", "who created you")) return { text: "Adwaith built me as part of this portfolio.", suggestions: ["Who is Adwaith?"] };
      if (has(q, "how do you work", "are you an ai", "are you ai", "are you chatgpt", "are you real", "are you human")) {
        return { text: "I'm a small rule-based assistant that runs entirely in your browser: no servers, no AI model, nothing you type leaves this page. I match what you say against what I know how to do, forgive typos, and remember the last thing we talked about." };
      }
      return { text: "I'm Siri, the assistant in Adwaith's portfolio. Ask me about Adwaith, or tell me to open an app, change a setting or set a timer.", suggestions: STARTER_SUGGESTIONS };
    },
  },
  {
    id: "help",
    examples: ["What can you do?", "Help"],
    score: (q) => (hasExact(q, "help") || has(q, "what can you do", "what can i ask", "what do you know", "commands", "what can i say", "how do i use") ? 0.85 : 0),
    run: () => ({ text: HELP_TEXT, suggestions: STARTER_SUGGESTIONS }),
  },
  {
    id: "joke",
    examples: ["Tell me a joke"],
    score: (q, m) => (has(q, "joke", "jokes", "make me laugh", "something funny") ? 0.9 : m.intent === "joke" && has(q, "another", "another one", "one more", "again") ? 0.9 : 0),
    run: () => nextJoke(),
  },
  {
    id: "chance",
    examples: ["Flip a coin", "Roll a dice", "Random number between 1 and 100"],
    score: (q, m) => (has(q, "flip a coin", "toss a coin", "coin flip", "heads or tails", "roll a die", "roll a dice", "roll the dice", "roll dice", "random number", "pick a number") ? 0.9
      : m.intent === "chance" && isShort(q, 3) && has(q, "again", "another", "one more") ? 0.9 : 0),
    run: (q) => {
      // "Flip again", "roll again", "again": repeat the last kind of draw.
      if (has(q, "coin", "heads", "tails", "flip", "toss")) lastChance = "coin";
      else if (has(q, "dice", "roll") || hasExact(q, "die")) lastChance = "dice";
      else if (has(q, "random number", "pick a number")) lastChance = "number";
      if (lastChance === "coin") return { text: `It's ${Math.random() < 0.5 ? "heads" : "tails"}.`, suggestions: ["Flip again"] };
      if (lastChance === "dice") return { text: `You rolled a ${1 + Math.floor(Math.random() * 6)}.`, suggestions: ["Roll again"] };
      const numbers = (q.text.match(/\d+/g) ?? []).map(Number);
      const [low, high] = numbers.length >= 2 ? [Math.min(numbers[0], numbers[1]), Math.max(numbers[0], numbers[1])] : [1, numbers[0] ?? 100];
      return { text: `${low + Math.floor(Math.random() * (high - low + 1))}.` };
    },
  },
  {
    id: "offline",
    examples: ["What's the weather?"],
    score: (q) => (has(q, "weather", "temperature outside", "forecast", "rain today", "news", "headlines", "stock price") ? 0.8 : 0),
    run: (q) => ({ text: `I can't check ${has(q, "news", "headlines") ? "the news" : has(q, "stock") ? "stock prices" : "the weather"}: I run offline in your browser, without internet lookups. Want me to search the web for it instead?`, suggestions: [`Search the web for ${q.raw.replace(/[?.!]/g, "")}`] }),
  },
  {
    id: "web-search",
    command: true,
    examples: ["Search the web for Next.js 16"],
    score: (q) => (startsWith(q, /^(search( the web| online| google)?( for)?|google|look up|look for)\s+\S/) ? 0.88 : 0),
    run: (q) => {
      const term = q.raw.replace(/^\s*(search( the web| online| google)?( for)?|google|look up|look for)\s+/i, "").trim();
      return { text: `Searching the web for “${term}”.`, actions: [{ type: "open-url", url: `https://www.google.com/search?q=${encodeURIComponent(term)}` }] };
    },
  },

  // Apps
  {
    id: "open-app",
    command: true,
    examples: ["Open Notes", "Show me his GitHub"],
    score: (q) => {
      const app = findApp(q);
      if (!app) return 0;
      // "Show me his skills" is a question about Adwaith, not a request for the Skills (Terminal) app.
      if (hasExact(q, "skills", "skill", "resume") && !hasExact(q, "app", "terminal")) return 0.3;
      if (isOpen(q)) return 0.88;
      return isShort(q, 2) ? 0.55 : 0.2; // just an app's name: "notes", "calculator"
    },
    run: (q, m) => {
      const appId = findApp(q)!;
      const app = getApp(appId)!;
      m.link = undefined;
      // Mission Control arranges windows, and a phone shows one app at a time.
      if (app.desktopOnly && onPhone()) {
        return { text: `${app.name} is for the laptop view: it shows all the open windows, and a phone only has one app open at a time.` };
      }
      if (app.url) return { text: `Opening Adwaith's ${app.name}.`, actions: [{ type: "open-app", appId }] };
      return { text: `Opening ${app.name}.`, actions: [{ type: "open-app", appId }] };
    },
  },

  // Settings
  {
    id: "appearance",
    command: true,
    examples: ["Turn on dark mode", "Switch to light mode"],
    score: (q, m) => {
      if (hasExact(q, "dark mode", "light mode", "dark theme", "light theme", "night mode", "dark appearance", "light appearance")) return 0.92;
      if (has(q, "theme", "appearance") && has(q, "switch", "toggle", "change", "flip", "auto", "automatic")) return 0.85;
      if (hasExact(q, "dark", "light") && isShort(q, 3) && !has(q, "screen", "brightness")) return 0.7;
      return m.toggle === "appearance" && isShort(q, 3) && hasExact(q, "it", "off", "on") ? 0.5 : 0;
    },
    run: (q, m) => {
      if (has(q, "auto", "automatic", "system")) { m.toggle = "appearance"; return { text: "Appearance now follows your system.", actions: [{ type: "settings", patch: { appearance: "auto" } }] }; }
      if (has(q, "toggle", "switch theme", "flip", "change theme", "other theme")) return setToggle("appearance", !isDarkNow(), m);
      const wantsDark = hasExact(q, "dark", "night mode") ? !turnsOff(q) : hasExact(q, "light") ? turnsOff(q) : !isDarkNow();
      return setToggle("appearance", wantsDark, m);
    },
  },
  {
    id: "accent",
    command: true,
    examples: ["Make the accent colour purple"],
    score: (q) => (has(q, "accent", "highlight color", "highlight colour", "theme color", "theme colour") || (has(q, "color", "colour") && ACCENT_COLORS.some((c) => hasExact(q, c.name.toLowerCase())))) ? 0.9
      // "make it purple"
      : ACCENT_COLORS.some((c) => hasExact(q, c.name.toLowerCase())) && isShort(q, 4) && !has(q, "mode", "theme", "wallpaper") ? 0.8 : 0,
    run: (q) => {
      const color = ACCENT_COLORS.find((item) => hasExact(q, item.name.toLowerCase()) || (item.name === "Graphite" && hasExact(q, "grey", "gray")));
      if (!color) return { text: `Which colour? I have ${listJoin(ACCENT_COLORS.map((item) => item.name))}.`, suggestions: ["Purple accent", "Green accent"] };
      return { text: `Accent colour set to ${color.name}.`, actions: [{ type: "settings", patch: { accent: color.value } }] };
    },
  },
  {
    id: "volume",
    command: true,
    examples: ["Volume to 40%", "Mute"],
    score: (q) => (has(q, "volume", "louder", "quieter", "softer") || hasExact(q, "mute", "unmute", "sound up", "sound down", "too loud", "turn it up", "turn it down")) ? 0.9 : 0,
    run: (q) => {
      const current = getSettings().volume;
      let volume: number;
      if (hasExact(q, "unmute")) volume = current || 70;
      else if (hasExact(q, "mute")) volume = 0;
      else volume = level(q) ?? Math.min(100, Math.max(0, current + step(q, has(q, "up", "louder", "increase", "raise", "higher", "more"))));
      return { text: volume === 0 ? "Sound is muted." : `Volume set to ${volume}%.`, actions: [{ type: "settings", patch: { volume } }], suggestions: ["Louder", "Quieter"] };
    },
  },
  {
    id: "brightness",
    command: true,
    examples: ["Brightness 80%", "Make the screen dimmer"],
    score: (q) => (has(q, "brightness", "brighter", "dimmer", "too bright", "too dark") || (has(q, "screen", "display") && has(q, "darker", "dim", "bright", "lighter"))) ? 0.9 : 0,
    run: (q) => {
      const current = getSettings().brightness;
      const dimmer = has(q, "too bright", "dimmer", "darker", "lower", "decrease", "reduce") || hasExact(q, "dim", "down", "less");
      const brighter = !dimmer && (has(q, "brighter", "increase", "raise", "lighter", "too dark") || hasExact(q, "up", "more"));
      const brightness = Math.max(20, Math.min(100, level(q) ?? current + step(q, brighter)));
      return { text: `Brightness set to ${brightness}%.`, actions: [{ type: "settings", patch: { brightness } }] };
    },
  },
  {
    id: "toggle",
    command: true,
    examples: ["Turn on Night Shift", "Turn off Wi-Fi", "Turn on do not disturb"],
    score: (q) => (TOGGLES.some((item) => item.match(q)) ? 0.9 : 0),
    run: (q, m) => {
      const item = TOGGLES.find((toggle) => toggle.match(q))!;
      const current = Boolean(getSettings()[item.key]);
      const on = has(q, "toggle") ? !current : turnsOff(q) ? false : turnsOn(q) || !hasExact(q, "is", "status") ? true : current;
      return setToggle(item.key, on, m);
    },
  },
  {
    id: "toggle-it",
    command: true,
    examples: ["Turn it off"],
    score: (q, m) => (m.toggle && isShort(q, 4) && (hasExact(q, "it", "that") || isShort(q, 1)) && (hasExact(q, "off", "on") || has(q, "toggle", "undo")) ? 0.85 : 0),
    run: (q, m) => {
      const key = m.toggle!;
      const current = key === "appearance" ? isDarkNow() : Boolean(getSettings()[key]);
      const on = has(q, "toggle", "undo") ? !current : hasExact(q, "on");
      return setToggle(key, on, m);
    },
  },
  {
    id: "desktop",
    command: true,
    examples: ["Hide the widgets", "Show desktop icons"],
    score: (q) => (has(q, "widgets", "desktop icons") && (turnsOff(q) || turnsOn(q) || has(q, "toggle")) ? 0.88 : 0),
    run: (q) => {
      const key = has(q, "widgets") ? "showWidgets" : "showDesktopIcons";
      const on = has(q, "toggle") ? !getSettings()[key] : !turnsOff(q);
      return { text: `${key === "showWidgets" ? "Widgets" : "Desktop icons"} ${on ? "shown" : "hidden"}.`, actions: [{ type: "settings", patch: { [key]: on } }] };
    },
  },
  {
    id: "dock",
    command: true,
    examples: ["Make the Dock bigger"],
    score: (q) => (has(q, "dock") && (has(q, "bigger", "larger", "smaller", "size", "magnification", "magnify", "zoom") || level(q) !== null) ? 0.88 : 0),
    run: (q) => {
      if (has(q, "magnification", "magnify", "zoom")) {
        const on = !turnsOff(q);
        return { text: `Dock magnification ${on ? "on" : "off"}.`, actions: [{ type: "settings", patch: { dockMagnification: on } }] };
      }
      const current = getSettings().dockSize;
      const dockSize = Math.min(80, Math.max(40, has(q, "smaller", "tiny", "small") ? current - 8 : current + 8));
      return { text: dockSize === current ? `The Dock is already as ${dockSize === 80 ? "big" : "small"} as it goes.` : "Done.", actions: [{ type: "settings", patch: { dockSize } }] };
    },
  },
  {
    id: "wallpaper",
    command: true,
    examples: ["Change the wallpaper", "Set the wallpaper to Ventura"],
    score: (q) => (has(q, "wallpaper", "background", "desktop picture") ? 0.9 : 0),
    run: (q) => {
      const named = WALLPAPERS.find((item) => item.name.toLowerCase().split(/\W+/).some((word) => word.length > 3 && !["macos", "default"].includes(word) && q.words.some((typed) => sameWord(typed, word))));
      const current = WALLPAPERS.findIndex((item) => item.id === getSettings().wallpaper);
      const next = named ?? WALLPAPERS[(current + (has(q, "previous", "back", "last") ? WALLPAPERS.length - 1 : 1)) % WALLPAPERS.length];
      return { text: `Here's ${next.name}.`, actions: [{ type: "settings", patch: { wallpaper: next.id } }], suggestions: ["Next wallpaper"] };
    },
  },
  {
    id: "lock",
    command: true,
    examples: ["Lock the screen"],
    score: (q) => (hasExact(q, "lock", "lock screen", "lock the screen", "lock my mac", "lock it") ? 0.88 : 0),
    run: () => ({ text: "Locking the screen.", actions: [{ type: "lock" }] }),
  },
  {
    id: "desktops",
    command: true,
    examples: ["New desktop", "Go to desktop 2", "Next desktop", "Which desktop am I on?"],
    score: (q) => (aboutDesktops(q) ? 0.9 : 0),
    run: (q) => {
      if (onPhone()) return { text: "Desktops are for the laptop view: a phone has one app open at a time, so there's nothing to switch between." };
      const { count, showing } = desktopInfo();
      const here = showing + 1;
      if (NEW_DESKTOP.test(q.text)) {
        if (count >= MAX_DESKTOPS) return { text: `There are already ${MAX_DESKTOPS} desktops, which is as many as fit in Mission Control.` };
        return { text: `Adding Desktop ${count + 1}.`, actions: [{ type: "desktop", op: "new" }] };
      }
      if (ASKS_DESKTOP.test(q.text)) {
        return { text: count === 1 ? "There's one desktop, and you're on it. Say “new desktop” to add another." : `There are ${count} desktops, and you're on Desktop ${here}.` };
      }
      const numbered = q.text.match(NUMBERED_DESKTOP);
      const relative = q.text.match(RELATIVE_DESKTOP);
      const word = relative?.[1] ?? relative?.[2];
      const target = numbered ? Number(numbered[1]) : word === "last" ? count : word === "first" ? 1 : word === "next" || word === "right" ? here + 1 : here - 1;
      if (target > count) return { text: numbered ? `${countDesktops(count)}. Say “new desktop” to add one.` : "This is the last desktop. Say “new desktop” to add another." };
      if (target < 1) return { text: numbered ? `There's no Desktop ${target}.` : "This is the first desktop." };
      if (target === here) return { text: `You're already on Desktop ${here}.` };
      return { text: `Switching to Desktop ${target}.`, actions: [{ type: "desktop", op: "go", to: target }] };
    },
  },
  {
    id: "music",
    command: true,
    examples: ["Play some music"],
    score: (q) => ((hasExact(q, "play") || has(q, "put on")) && has(q, "music", "song", "songs", "something", "faded", "track") ? 0.9 : has(q, "play faded") ? 0.9 : 0),
    run: () => {
      const { track, playing } = getMusic();
      const song = track ?? TRACKS[0];
      if (!song) return { text: "There's no music on this Mac yet." };
      if (playing) return { text: `“${song.title}” is already playing.`, suggestions: ["Pause the music"] };
      return { text: `Playing “${song.title}” by ${song.artist}.`, actions: [{ type: "music", op: "play" }], suggestions: ["Pause the music", "What song is this?"] };
    },
  },
  {
    id: "music-control",
    command: true,
    examples: ["Pause the music", "What song is this?"],
    score: (q, m) => {
      if (!has(q, "music", "song", "songs", "track", "faded") && !(m.intent?.startsWith("music") && isShort(q, 4))) return 0;
      return has(q, "pause", "stop", "resume", "unpause", "continue", "skip", "next", "previous", "restart", "what's playing", "what is playing", "what song", "which song", "what is this song", "who sings") ? 0.92 : 0;
    },
    run: (q) => {
      const { track, playing } = getMusic();
      if (!track) return { text: "Nothing's playing.", suggestions: ["Play some music"] };
      if (has(q, "pause", "stop")) return playing ? { text: "Paused.", actions: [{ type: "music", op: "pause" }], suggestions: ["Resume the music"] } : { text: "It's already paused.", suggestions: ["Resume the music"] };
      if (has(q, "resume", "unpause", "continue")) return { text: `Playing “${track.title}”.`, actions: [{ type: "music", op: "play" }] };
      if (has(q, "previous", "restart")) return { text: `“${track.title}”, from the top.`, actions: [{ type: "music", op: "previous" }] };
      if (has(q, "skip", "next")) return { text: TRACKS.length > 1 ? "Next song." : `“${track.title}” is the only song here, so here it is again.`, actions: [{ type: "music", op: "next" }] };
      return { text: `This is “${track.title}” by ${track.artist}, from ${track.album}.` };
    },
  },

  // Clock
  {
    id: "timer-set",
    command: true,
    examples: ["Set a timer for 10 minutes", "Remind me in 20 minutes"],
    score: (q, m) => {
      const duration = parseDuration(q.text);
      const timerWord = hasExact(q, "timer", "countdown", "count down");
      if (duration && (timerWord || has(q, "remind me in", "alert me in", "ping me in") || (hasExact(q, "remind") && / in \d/.test(q.text)))) return 0.95;
      if (timerWord && has(q, "set", "start", "create", "make", "new", "add") && !has(q, "cancel", "stop", "pause", "resume", "left", "remaining")) return 0.8;
      if (duration && m.intent === "timer-ask") return 0.9;
      return 0;
    },
    run: (q, m) => {
      const ms = parseDuration(q.text);
      if (!ms) { m.intent = "timer-ask"; return { text: "For how long?", suggestions: ["5 minutes", "10 minutes", "25 minutes"] }; }
      const { timer } = getClockState();
      const replacing = timer.state !== "idle" ? ` I replaced the timer that had ${describeDuration(timerLeft(timer, Date.now()))} left.` : "";
      const ends = timeText(new Date(Date.now() + ms));
      // "Remind me to drink water in 30 minutes" → "…to remind you to drink water".
      const task = q.text.match(/remind me to (.+?) in \d/)?.[1];
      return {
        text: `Timer set for ${describeDuration(ms)}${task ? `, to remind you to ${task}` : ""}. It ends at ${ends}.${replacing}`,
        actions: [{ type: "timer", op: "start", ms }],
        suggestions: ["How long is left?", "Cancel the timer"],
      };
    },
  },
  {
    id: "timer-control",
    command: true,
    examples: ["How long is left on the timer?", "Pause the timer", "Cancel the timer"],
    score: (q, m) => {
      const aboutTimer = hasExact(q, "timer", "countdown") || (m.intent?.startsWith("timer") && isShort(q, 5));
      if (!aboutTimer) return 0;
      return has(q, "cancel", "stop", "delete", "remove", "pause", "hold", "resume", "continue", "unpause", "left", "remaining", "how long", "how much time", "status") ? 0.93 : 0;
    },
    run: (q) => {
      const { timer } = getClockState();
      if (timer.state === "idle") return { text: "There's no timer running.", suggestions: ["Set a timer for 5 minutes"] };
      if (has(q, "cancel", "stop", "delete", "remove")) return { text: "Timer cancelled.", actions: [{ type: "timer", op: "cancel" }] };
      if (has(q, "resume", "continue", "unpause")) return timer.state === "paused" ? { text: "Timer resumed.", actions: [{ type: "timer", op: "resume" }] } : { text: "The timer is already running." };
      if (has(q, "pause", "hold")) return timer.state === "running" ? { text: "Timer paused.", actions: [{ type: "timer", op: "pause" }] } : { text: "The timer is already paused." };
      const left = describeDuration(timerLeft(timer, Date.now()));
      return { text: timer.state === "paused" ? `The timer is paused with ${left} left.` : `${left} left on your timer.` };
    },
  },
  {
    id: "alarm-set",
    command: true,
    examples: ["Set an alarm for 7am", "Wake me up at 6:30 on weekdays"],
    score: (q, m) => {
      const alarmWord = hasExact(q, "alarm") || has(q, "wake me", "wake up call");
      const time = parseClockTime(q.text);
      if (alarmWord && has(q, "list", "my alarms", "what alarms", "show alarms", "off", "cancel", "delete", "remove", "disable") && !has(q, "set", "wake me")) return 0;
      if (alarmWord && time) return 0.95;
      if (alarmWord && has(q, "set", "create", "add", "new", "make")) return 0.8;
      if (time && m.intent === "alarm-ask") return 0.9;
      return 0;
    },
    run: (q, m) => {
      const time = parseClockTime(q.text);
      if (!time) { m.intent = "alarm-ask"; return { text: "What time should I set it for?", suggestions: ["7am", "6:30am on weekdays"] }; }
      // "Wake me up at 6:30" means the morning, even when it's already past 6:30 am.
      if (has(q, "wake me", "wake up", "morning") && !/\b(pm|p m)\b/.test(q.text) && time.hour >= 12 && time.hour < 24) time.hour -= 12;
      const days = parseRepeatDays(q.text);
      const label = alarmLabel(q.text);
      return {
        text: `Your alarm${label !== "Alarm" ? ` “${label}”` : ""} is set for ${formatClockTime(time.hour, time.minute)} ${whenAlarmRings(time.hour, time.minute, days)}.`,
        actions: [{ type: "alarm", op: "add", hour: time.hour, minute: time.minute, label, days }],
        suggestions: ["What alarms do I have?"],
      };
    },
  },
  {
    id: "alarm-manage",
    command: true,
    examples: ["What alarms do I have?", "Turn off my 7am alarm"],
    score: (q) => (hasExact(q, "alarm", "alarms") && has(q, "list", "my alarms", "what alarms", "show", "which", "off", "cancel", "delete", "remove", "disable", "any", "have") ? 0.9 : 0),
    run: (q) => {
      const { alarms } = getClockState();
      const on = alarms.filter((alarm) => alarm.enabled);
      if (has(q, "off", "cancel", "delete", "remove", "disable", "stop")) {
        const time = parseClockTime(q.text);
        const targets = time ? on.filter((alarm) => alarm.hour === time.hour && alarm.minute === time.minute) : has(q, "all", "every") || on.length === 1 ? on : [];
        if (!on.length) return { text: "You don't have any alarms on." };
        if (!targets.length) return { text: time ? `There's no alarm on at ${formatClockTime(time.hour, time.minute)}.` : "Which one? Say its time, like “turn off my 7am alarm”, or “turn off all alarms”." };
        return { text: targets.length === 1 ? `Your ${formatClockTime(targets[0].hour, targets[0].minute)} alarm is off.` : `All ${targets.length} alarms are off.`, actions: [{ type: "alarm", op: "off", ids: targets.map((alarm) => alarm.id) }] };
      }
      if (!on.length) return { text: alarms.length ? `You have ${alarms.length} alarm${alarms.length === 1 ? "" : "s"}, but none are on.` : "You don't have any alarms.", suggestions: ["Set an alarm for 7am"] };
      const list = on.map((alarm) => `• ${formatClockTime(alarm.hour, alarm.minute)}${alarm.label && alarm.label !== "Alarm" ? `, ${alarm.label}` : ""}${alarm.days.length ? ` (${repeatSummary(alarm.days)})` : ""}`).join("\n");
      return { text: `You have ${on.length} alarm${on.length === 1 ? "" : "s"} on:\n${list}` };
    },
  },
  {
    id: "stopwatch",
    command: true,
    examples: ["Start the stopwatch"],
    score: (q, m) => (hasExact(q, "stopwatch", "stop watch") || (m.intent === "stopwatch" && isShort(q, 3) && has(q, "stop", "lap", "reset", "start", "pause"))) ? 0.93 : 0,
    run: (q) => {
      const { stopwatch } = getClockState();
      const elapsed = describeDuration(stopwatchElapsed(stopwatch, Date.now()));
      if (has(q, "reset", "clear")) return { text: "Stopwatch reset.", actions: [{ type: "stopwatch", op: "reset" }] };
      if (hasExact(q, "lap")) return stopwatch.running ? { text: `Lap ${stopwatch.laps.length + 1} at ${elapsed}.`, actions: [{ type: "stopwatch", op: "lap" }] } : { text: "The stopwatch isn't running." };
      if (has(q, "stop", "pause", "halt")) return stopwatch.running ? { text: `Stopped at ${elapsed}.`, actions: [{ type: "stopwatch", op: "stop" }] } : { text: "The stopwatch isn't running." };
      if (has(q, "how long", "time", "elapsed", "status")) return { text: stopwatch.running || stopwatch.elapsed ? `${elapsed} on the stopwatch.` : "The stopwatch hasn't started." };
      return stopwatch.running ? { text: "The stopwatch is already running." } : { text: "Stopwatch started.", actions: [{ type: "stopwatch", op: "start" }], suggestions: ["Lap", "Stop the stopwatch"] };
    },
  },
  {
    id: "world-time",
    examples: ["What time is it in Tokyo?"],
    score: (q, m) => {
      const zone = findZone(q);
      if (!zone) return 0;
      if (hasExact(q, "time") && !hasExact(q, "timer")) return 0.94;
      return m.intent === "world-time" && isFollowUp(q) ? 0.9 : 0;
    },
    run: (q, m) => {
      const { zone, name } = findZone(q)!;
      m.zone = zone;
      const { time, day, relation } = timeIn(zone);
      return { text: `It's ${time}${day} in ${name}, ${relation}.`, suggestions: ["And in New York?", "What about Tokyo?"] };
    },
  },
  {
    id: "time",
    examples: ["What time is it?"],
    score: (q) => ((has(q, "what time", "the time", "time now", "current time", "time is it") || (hasExact(q, "time") && isShort(q, 1))) && !hasExact(q, "timer") ? 0.85 : 0),
    run: () => ({ text: `It's ${timeText(now())}.` }),
  },
  {
    id: "date",
    examples: ["What's the date today?"],
    score: (q) => (has(q, "what date", "the date", "todays date", "what day", "which day", "day is it", "day is tomorrow", "date tomorrow") ? 0.85 : 0),
    run: (q) => {
      const date = now();
      if (has(q, "tomorrow")) date.setDate(date.getDate() + 1);
      const text = date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
      return { text: `${has(q, "tomorrow") ? "Tomorrow is" : "Today is"} ${text}.` };
    },
  },
  {
    id: "math",
    examples: ["What's 15% of 240?"],
    score: (q) => (calculate(q.text) ? 0.92 : 0),
    run: (q) => {
      const { expression, value } = calculate(q.text)!;
      const pretty = expression.replace(/\*/g, "×").replace(/\//g, "÷").replace(/\s*%of\s*/g, "% of ").replace(/\s+%/g, "%")
        .replace(/√\s*/g, "√").replace(/\s*\^\s*/g, "^").replace(/\s+/g, " ").trim();
      return { text: `${pretty} = ${formatNumber(value)}` };
    },
  },
];

/** Everything Siri can do. */
export const INTENTS: Intent[] = [...ASSISTANT_INTENTS, ...ABOUT_INTENTS, ...CALENDAR_INTENTS];
