// A small search engine for Siri's facts. It finds the facts that best answer a question, with no AI model and
// nothing sent anywhere. How it works:
//
//  1. Words are tidied: lower-cased, typos corrected against the words the facts actually use, synonyms merged
//     ("built", "made" and "created" all become "build") and endings trimmed ("automating" → "automat").
//  2. Every fact is scored with BM25, the classic ranking formula behind most search engines: a word that
//     only a few facts use counts for much more than one they all use.
//  3. Each result also says how much of the question it covered. That is how Siri tells "found it" from
//     "nothing about that here", and says so instead of guessing.

import { distance } from "./text";

export type Doc = {
  id: string;
  /** What the fact says. This is what gets searched. */
  text: string;
  /** More words that should find this fact, without showing up in it. */
  tags?: string;
};

export type Hit<T extends Doc> = {
  doc: T;
  score: number;
  /** The words of the question this fact contains, as the question spelled them. */
  heard: string[];
  /** 0–1: how much of the question (weighted by how telling each word is) the fact covers. */
  coverage: number;
  /** The weight of the most telling word the fact shares with the question: high for "ParkMate", low for "project". */
  telling: number;
};

// ─── Words ───────────────────────────────────────────────────────────────────
/** Words that carry no meaning of their own, plus the ones every fact has in common ("Adwaith", "he"). */
const STOPWORDS = new Set((
  "a an the and or but if then than so as of to in on at by for from with into about over under after before between through " +
  "during without within up down out off again further once here there when where why how all any both each few more most other " +
  "some such no nor not only own same too very can will just don should now is are was were be been being am do does did doing " +
  "have has had having i me my we our you your yours he him his himself she her it its they them their what which who whom whose " +
  "this that these those would could shall may might must also tell show give say let please yes okay hey hi hello thing things " +
  "adwaith kalabham vinod mr guy person candidate ive know knows really actually exactly " +
  // Words about asking and showing rather than about the subject: "does the video mention spam" is about spam.
  "use used using uses anyone anybody someone somebody everyone everything anything something ever many much one " +
  "mention mentions mentioned talk talks talked cover covers covered include includes included contain contains discuss discusses discussed " +
  "explain explains explained describe describes described find finds see sees look looks looking get gets got want wants need needs"
).split(" "));

/** Different words for the same idea, so a question can be worded differently from the fact. Applied before trimming. */
const SYNONYM_GROUPS: Record<string, string[]> = {
  build: ["built", "make", "makes", "made", "create", "creates", "created", "creating", "creation", "creations", "develop", "develops", "developed", "developing", "architect", "architected"],
  improve: ["boost", "boosted", "boosts", "boosting", "increase", "increased", "increases", "increasing", "raise", "raised", "raising", "enhance", "enhanced", "upgrade", "upgraded", "improved", "improving", "improves", "improvement", "improvements", "better"],
  performance: ["speed", "speeds", "speedy", "faster", "fast", "quick", "quicker", "efficiency", "efficient", "performant", "optimize", "optimise", "optimized", "optimised", "optimizing", "optimising", "optimization", "optimisation", "slow", "latency", "lag"],
  reduce: ["cut", "lower", "lowered", "decrease", "decreased", "eliminate", "eliminated", "eliminating", "minimize", "minimise"],
  mentor: ["mentored", "mentoring", "mentors", "teach", "teaches", "taught", "teaching", "coach", "coached", "coaching", "train", "trained", "training", "guide", "guided", "guiding", "lead", "led", "leading", "leader", "leadership", "supervise", "supervised"],
  app: ["apps", "application", "applications"],
  location: ["lives", "living", "based", "located", "reside", "resides", "residing", "home", "hometown", "city", "country", "town", "region", "area"],
  study: ["studies", "studied", "studying", "student", "learn", "learns", "learned", "learnt", "learning", "course", "courses", "class", "classes", "education", "school", "college", "university", "degree", "lessons", "lecture"],
  work: ["job", "jobs", "employer", "employers", "employment", "employed", "employee", "career", "profession", "professional", "occupation", "position", "workplace", "company", "companies", "organisation", "organization", "firm"],
  database: ["db", "databases", "datastore", "datastores"],
  deploy: ["deployed", "deploys", "deploying", "deployment", "host", "hosted", "hosting", "publish", "published", "ship", "shipped", "release", "released", "launch", "launched"],
  team: ["teams", "colleague", "colleagues", "coworker", "coworkers", "teammate", "teammates"],
  intern: ["interns", "internship", "internships", "trainee", "apprentice"],
  video: ["videos", "clip", "recording", "footage", "trailer", "teaser", "promo", "walkthrough", "demo"],
};

const SYNONYM = new Map<string, string>();
for (const [canonical, words] of Object.entries(SYNONYM_GROUPS)) for (const word of words) SYNONYM.set(word, canonical);

/**
 * Trims a word to its root: plurals, -ing, -ed, -er, -ment, -ation. Crude, but it only has to be consistent:
 * the question and the facts both go through it, so "automating" and "automation" meet at "automat".
 */
export function stem(word: string): string {
  if (word.length < 4 || /\d/.test(word)) return word;
  let w = word;
  if (/(ies|ied)$/.test(w) && w.length > 4) w = `${w.slice(0, -3)}y`;
  else if (w.endsWith("sses")) w = w.slice(0, -2);
  else if (w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  // [ending, what it becomes, the shortest the rest may be]: "automatically" and "automatic" both reach "automat".
  const rules: [RegExp, string, number][] = [[/ically$/, "", 4], [/ation$/, "at", 3], [/ment$/, "", 3], [/ing$/, "", 3], [/ed$/, "", 3], [/er$/, "", 3], [/ly$/, "", 3], [/ic$/, "", 5]];
  for (const [pattern, replacement, shortest] of rules) {
    if (pattern.test(w) && w.replace(pattern, replacement).length >= shortest) { w = w.replace(pattern, replacement); break; }
  }
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  // "mapping" → "mapp" → "map", but "scroll" and "class" keep both letters.
  if (w.length > 3 && /([^aeiouls])\1$/.test(w)) w = w.slice(0, -1);
  return w;
}

/** Names that are written as two words, or hyphenated, but mean one thing. */
const COMPOUNDS: [RegExp, string][] = [[/clock[ -]work/g, "clockwork"], [/park[ -]mate/g, "parkmate"], [/e[ -]commerce/g, "ecommerce"]];

/** Splits text into lower-case words, writing "Next.js", "C++" and "ui/ux" so they stay one word. */
export function words(text: string): string[] {
  let tidy = text.toLowerCase().replace(/c\+\+/g, "cpp").replace(/c#/g, "csharp");
  for (const [pattern, whole] of COMPOUNDS) tidy = tidy.replace(pattern, whole);
  return tidy
    .replace(/(?<=[a-z])\.(?=[a-z])/g, "") // next.js → nextjs
    .replace(/[’']/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** A word as the index knows it: synonym merged, then trimmed. Stopwords come back as null. */
export function canonical(word: string): string | null {
  if (STOPWORDS.has(word)) return null;
  return stem(SYNONYM.get(word) ?? word);
}

// ─── The index ───────────────────────────────────────────────────────────────
export type Index<T extends Doc> = {
  docs: T[];
  /** Each fact's words, in order. */
  tokens: string[][];
  /** How many facts use each word. */
  frequency: Map<string, number>;
  averageLength: number;
  /** Every word the facts spell, for correcting typos in a question. */
  spellings: Map<string, number>;
};

export function buildIndex<T extends Doc>(docs: T[]): Index<T> {
  const frequency = new Map<string, number>();
  const spellings = new Map<string, number>();
  const tokens = docs.map((doc) => {
    const raw = words(`${doc.text} ${doc.tags ?? ""}`);
    for (const word of raw) spellings.set(word, (spellings.get(word) ?? 0) + 1);
    // Tags count twice, so a fact about "Kochi" is found by "where does he live" even though its text is short.
    const own = [...words(doc.text), ...words(doc.tags ?? ""), ...words(doc.tags ?? "")];
    const list = own.flatMap((word) => canonical(word) ?? []);
    for (const word of new Set(list)) frequency.set(word, (frequency.get(word) ?? 0) + 1);
    return list;
  });
  const averageLength = tokens.reduce((sum, list) => sum + list.length, 0) / Math.max(1, tokens.length);
  return { docs, tokens, frequency, averageLength, spellings };
}

/** How telling a word is: high when few facts use it, low when most do. */
const idf = (index: Index<Doc>, term: string) => {
  const n = index.frequency.get(term) ?? 0;
  const total = index.docs.length;
  return Math.log(1 + (total - n + 0.5) / (n + 0.5));
};

/** Fixes a typo by swapping it for the nearest word the facts use. Short words are left alone: too easy to confuse. */
function correct(word: string, index: Index<Doc>): string {
  if (word.length < 5 || /\d/.test(word) || STOPWORDS.has(word) || SYNONYM.has(word) || index.spellings.has(word)) return word;
  const limit = word.length >= 8 ? 2 : 1;
  let best: { word: string; edits: number; uses: number } | null = null;
  for (const [candidate, uses] of index.spellings) {
    if (Math.abs(candidate.length - word.length) > limit) continue;
    const edits = distance(word, candidate);
    if (edits > limit) continue;
    if (!best || edits < best.edits || (edits === best.edits && uses > best.uses)) best = { word: candidate, edits, uses };
  }
  return best?.word ?? word;
}

export type Analysis = {
  /** The question's words as the index knows them, once each, each with the word the question used for it. */
  terms: { term: string; typed: string }[];
  /** Words the facts never use, even after correcting typos: the question asks about something they don't hold. */
  unknown: string[];
};

export function analyse(index: Index<Doc>, question: string): Analysis {
  const terms: Analysis["terms"] = [];
  const unknown: string[] = [];
  for (const typed of words(question)) {
    const term = canonical(correct(typed, index));
    if (!term || terms.some((item) => item.term === term)) continue;
    terms.push({ term, typed });
    if (!index.frequency.has(term)) unknown.push(term);
  }
  return { terms, unknown };
}

const K1 = 1.2;
const B = 0.5;

/** The facts that best match a question, best first. Facts that share no word with it aren't returned. */
export function search<T extends Doc>(index: Index<T>, question: string, limit = 4, boost?: (doc: T) => number): Hit<T>[] {
  const { terms } = analyse(index, question);
  if (!terms.length) return [];
  // A word no fact uses still counts against coverage, at the weight of the most telling word.
  const maxIdf = Math.log(1 + (index.docs.length + 0.5) / 1.5);
  const weight = (term: string) => (index.frequency.has(term) ? idf(index, term) : maxIdf);
  const total = terms.reduce((sum, { term }) => sum + weight(term), 0);

  const hits: Hit<T>[] = [];
  index.docs.forEach((doc, position) => {
    const list = index.tokens[position];
    let score = 0;
    let covered = 0;
    let telling = 0;
    const heard: string[] = [];
    for (const { term, typed } of terms) {
      const tf = list.reduce((sum, word) => sum + (word === term ? 1 : 0), 0);
      if (!tf) continue;
      const w = weight(term);
      score += w * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * list.length) / index.averageLength)));
      covered += w;
      telling = Math.max(telling, w);
      heard.push(typed);
    }
    if (score > 0) hits.push({ doc, score: score * (boost?.(doc) ?? 1), heard, coverage: covered / total, telling });
  });
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
