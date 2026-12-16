// Helpers every intent uses to decide whether a question fits it: forgiving about typos, strict about
// short words that are easy to confuse.

import { sameWord } from "./text";
import type { Query } from "./types";

/** Any of the words or phrases, forgiving a typo in longer words ("calender", "brigthness"). */
export const has = (q: Query, ...terms: string[]) =>
  terms.some((term) => (term.includes(" ") ? ` ${q.text} `.includes(` ${term} `) : q.words.some((word) => sameWord(word, term))));

/** Exact words only, for short or easily confused ones ("on", "time" vs "timer", "lock" vs "clock"). */
export const hasExact = (q: Query, ...terms: string[]) =>
  terms.some((term) => (term.includes(" ") ? ` ${q.text} ` : ` ${q.words.join(" ")} `).includes(` ${term} `));

export const startsWith = (q: Query, pattern: RegExp) => pattern.test(q.text);

export const COMMAND_VERBS = ["open", "launch", "start", "run", "show", "bring up", "go to", "take me to", "pull up", "load"];
export const isOpen = (q: Query) => hasExact(q, ...COMMAND_VERBS);

export const isShort = (q: Query, max = 3) => q.words.length <= max;

/** A follow-up that names something new: "and in London?", "what about Docker?", "how about the netflix one". */
export const isFollowUp = (q: Query) => startsWith(q, /^(and|what about|how about|ok and|also)\b/) || isShort(q, 3);

/** The pronouns and names that mean Adwaith: "what does he do", "tell me about Adwaith". */
export const aboutHim = (q: Query) => hasExact(q, "he", "him", "his", "himself", "adwaith", "kalabham", "vinod");
