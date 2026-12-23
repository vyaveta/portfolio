import type { AppId } from "@/constants/apps";
import type { CalendarEvent } from "@/lib/calendar";
import type { Settings } from "@/lib/settings";

/**
 * What Siri can ask the OS to do. The brain only proposes these; components/os-experience.tsx carries
 * them out, so a smarter brain later (see docs/SIRI_PLAN.md) can't do anything outside this list.
 */
export type SiriAction =
  | { type: "open-app"; appId: AppId }
  | { type: "settings"; patch: Partial<Settings> }
  | { type: "open-url"; url: string }
  | { type: "lock" }
  | { type: "timer"; op: "start"; ms: number }
  | { type: "timer"; op: "pause" | "resume" | "cancel" }
  | { type: "alarm"; op: "add"; hour: number; minute: number; label: string; days: number[] }
  | { type: "alarm"; op: "off"; ids: string[] }
  | { type: "stopwatch"; op: "start" | "stop" | "lap" | "reset" }
  /** Adds a desktop and goes to it, or goes to desktop number `to` (1 is Desktop 1). */
  | { type: "desktop"; op: "new" }
  | { type: "desktop"; op: "go"; to: number }
  /** The song in Music: "play" picks it up where it was. */
  | { type: "music"; op: "play" | "pause" | "next" | "previous" }
  /** Plays a video from constants/videos.ts in the Player, from `at` seconds in. */
  | { type: "play-video"; videoId: string; at?: number; autoplay?: boolean }
  /** Puts an event on the Calendar, or takes one off it. */
  | { type: "calendar"; op: "add"; event: CalendarEvent }
  | { type: "calendar"; op: "remove"; id: string };

/** A picture with a button under an answer: the video's poster, which plays it when tapped. */
export type SiriCard = { kind: "video"; videoId: string; /** Where it starts, in seconds. */ at?: number; title: string; subtitle: string };

export type SiriReply = {
  text: string;
  actions?: SiriAction[];
  /** Follow-up questions shown as chips. */
  suggestions?: string[];
  /** Where the answer comes from, shown small beneath it: "Résumé · ParkMate". */
  source?: string;
  card?: SiriCard;
  /** Which intent answered ("search" when it came from the facts, "fallback" when nothing fit). For tests and debugging. */
  by?: string;
};

/** A question, cleaned up once and shared by every intent. */
export type Query = {
  /** As typed or heard. */
  raw: string;
  /** Lower-case, contractions and shorthand expanded, number words as digits. */
  text: string;
  words: string[];
  /** The same, with number words left as words: what the facts are searched with. */
  plain: string;
};

/** What the conversation is about, so follow-ups ("and in London?", "turn it off", "tell me more") work. */
export type Memory = {
  /** The intent that answered last. */
  intent?: string;
  /** Last city asked about, for "and in Paris?". */
  zone?: string;
  /** Last switch changed, for "turn it off". */
  toggle?: "nightShift" | "wifi" | "bluetooth" | "focusMode" | "appearance";
  /** Last project discussed, for "tell me more" and "open the demo". */
  project?: number;
  /** A link to open on "open it" / "show me". */
  link?: string;
  /** What "tell me more" should say next. */
  more?: SiriReply;
  /** Which of the four below was discussed last, so "it" and "there" know what they point at. */
  focus?: "job" | "project" | "school" | "video";
  /** Last job discussed (an index into the résumé's experience), for "how long was he there?". */
  job?: number;
  /** Last course or school discussed. */
  school?: number;
  /** Last video discussed (its id), for "play it" and "jump to the end". */
  video?: string;
  /** The Calendar event Siri just added (so "undo that" knows which), or, with no id, a title still waiting for its day and time. */
  event?: { title: string; id?: string };
  /** What Siri said last, for "say that again" and "how do you know that?". */
  said?: { text: string; source?: string; heard?: string[] };
  /** When the last question was asked (ms): memory fades after a few minutes. */
  at?: number;
};

/**
 * One thing Siri knows how to do. `score` says how well a question fits (0 = not at all, 1 = certainly);
 * the best-scoring intent answers. Scores let intents overlap without the order of a list deciding.
 */
export type Intent = {
  id: string;
  /** Commands can be chained: "dark mode and open notes". */
  command?: boolean;
  /** Doesn't count as something Siri said, so "say that again" still repeats the answer before it. */
  quiet?: boolean;
  /** Example phrasings: used for "Did you mean…?" when nothing fits. */
  examples: string[];
  score: (query: Query, memory: Memory) => number;
  run: (query: Query, memory: Memory) => SiriReply;
};
