import type { AppId } from "@/constants/apps";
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
  | { type: "stopwatch"; op: "start" | "stop" | "lap" | "reset" };

export type SiriReply = {
  text: string;
  actions?: SiriAction[];
  /** Follow-up questions shown as chips. */
  suggestions?: string[];
};

/** A question, cleaned up once and shared by every intent. */
export type Query = {
  /** As typed or heard. */
  raw: string;
  /** Lower-case, contractions and shorthand expanded, number words as digits. */
  text: string;
  words: string[];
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
  /** Example phrasings: used for "Did you mean…?" when nothing fits. */
  examples: string[];
  score: (query: Query, memory: Memory) => number;
  run: (query: Query, memory: Memory) => SiriReply;
};
