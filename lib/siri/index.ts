// Siri's brain: a small assistant that runs entirely in the browser. It's free, instant, works offline, makes no
// network requests and uses no AI model. The only things that ever leave the page are links you ask it to open
// (the live site of a project, an email, a call).
//
// How it answers:
//  1. The question is cleaned up (./text.ts): contractions, shorthand, number words → digits.
//  2. Every intent (./intents.ts, ./about.ts, ./calendar.ts) scores how well it fits; the best one answers. Typos are forgiven.
//  3. Chained commands are split and all carried out: "dark mode and open notes".
//  4. A short memory makes follow-ups work: "and in London?", "turn it off", "tell me more", "5 minutes".
//     It also remembers the last job, project, course or video, so "what did he do there?" knows where "there" is.
//  5. If no intent fits, the question is searched against facts built from his résumé and the intro video
//     (./facts.ts, ./retrieval.ts): a small BM25 search that forgives typos and answers only when it's sure.
//  6. When nothing fits, it suggests the closest things it can do.
//
// docs/SIRI_PLAN.md used to describe adding an AI backend. That was decided against: Siri stays local code and
// local logic.

import { VIDEOS } from "@/constants/videos";
import { answerFromFacts } from "./facts";
import { INTENTS } from "./intents";
import { findJob, findProject, findSchool, findTech, findVideo, jobs, projects } from "./knowledge";
import { STARTER_SUGGESTIONS } from "./suggestions";
import { normalize, sameWord, wordsToDigits } from "./text";
import type { Intent, Memory, Query, SiriReply } from "./types";

export type { SiriAction, SiriCard, SiriReply } from "./types";
export { STARTER_SUGGESTIONS };

/** Below this, no intent is sure enough to answer. */
const THRESHOLD = 0.5;
/** Memory fades after this long without a question. */
const MEMORY_MS = 5 * 60_000;
/** Words that point back at what was just discussed: "what did he do there?", "when did that end?". */
const POINTS_BACK = /\b(there|it|its|that|this|those|them|then|same)\b/;

let memory: Memory = {};

/** Forget the conversation (follow-ups won't refer back to it). */
export function resetConversation() {
  memory = {};
}

function toQuery(raw: string): Query {
  const plain = normalize(raw);
  const text = wordsToDigits(plain);
  return { raw, text, words: text ? text.split(" ") : [], plain };
}

function best(query: Query): { intent: Intent; score: number } | null {
  let top: { intent: Intent; score: number } | null = null;
  for (const intent of INTENTS) {
    const score = intent.score(query, memory);
    if (score > (top?.score ?? 0)) top = { intent, score };
  }
  return top && top.score >= THRESHOLD ? top : null;
}

function run(intent: Intent, query: Query): SiriReply {
  const more = memory.more;
  memory.intent = intent.id; // an intent may change this, e.g. to wait for "5 minutes" after "set a timer"
  const reply: SiriReply = { ...intent.run(query, memory), by: "intent" };
  // "Tell me more" only follows the answer that offered it.
  if (memory.more === more) memory.more = undefined;
  // What was just said, for "say that again" and "how do you know that?" (those two don't count themselves).
  if (!intent.quiet) memory.said = { text: reply.text, source: reply.source };
  return reply;
}

const known = (value: unknown) => value !== null && value !== undefined;

/** Does the question name something from his story: a company, project, course, technology or the video? */
const namesSomething = (query: Query) =>
  [findJob(query.text), findProject(query.text), findSchool(query.text), findTech(query.text), findVideo(query.text)].some(known);

/** The name of whatever was last discussed, which "there", "it" and "that one" refer to. */
function topic(): string | null {
  switch (memory.focus) {
    case "job": return memory.job === undefined ? null : jobs()[memory.job]?.company ?? null;
    case "project": return memory.project === undefined ? null : projects()[memory.project]?.name ?? null;
    case "video": return VIDEOS.find((video) => video.id === memory.video)?.keywords[0] ?? null;
    default: return null;
  }
}

/** The intents first, then a search of the facts. Null when neither knows. */
function understand(query: Query): SiriReply | null {
  const match = best(query);
  if (match) return run(match.intent, query);
  return answerFromFacts(query.plain, namesSomething(query), memory);
}

/**
 * "Dark mode and open notes then set a timer for 5 minutes" → three commands. Only splits when every part
 * is a command on its own, so "rock and roll" or "an hour and a half" stay whole.
 */
function splitCommands(raw: string): Query[] | null {
  // Split the raw text, so commas still count: "night shift on, volume 30 and open music".
  const parts = raw.split(/\s*(?:[,;]|\band then\b|\bthen\b|\band also\b|\band\b|\balso\b)\s*/i).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const queries = parts.map(toQuery).filter((query) => query.text);
  const allCommands = queries.every((query) => {
    const match = best(query);
    return match?.intent.command && match.score >= 0.7;
  });
  return allCommands ? queries : null;
}

/** Closest example phrasings to a question nothing matched: "Did you mean…?" chips. */
function closestExamples(query: Query): string[] {
  const words = query.words.filter((word) => word.length > 2);
  if (!words.length) return STARTER_SUGGESTIONS;
  const scored = INTENTS.flatMap((intent) => intent.examples.map((example) => {
    const exampleWords = normalize(example).split(" ").filter((word) => word.length > 2);
    const overlap = exampleWords.filter((word) => words.some((typed) => sameWord(typed, word) || typed === word)).length;
    return { example, score: overlap / Math.max(1, exampleWords.length) };
  }));
  const top = scored.filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map((item) => item.example);
  return top.length ? top : STARTER_SUGGESTIONS;
}

/** For debugging: which intents a question matches, best first. Doesn't change the conversation. */
export function explain(input: string): { id: string; score: number }[] {
  const query = toQuery(input);
  return INTENTS.map((intent) => ({ id: intent.id, score: intent.score(query, memory) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
}

export function answer(input: string): SiriReply {
  if (memory.at && Date.now() - memory.at > MEMORY_MS) memory = {};
  memory.at = Date.now();

  const query = toQuery(input);
  if (!query.text) return { text: "What can I help you with?", suggestions: STARTER_SUGGESTIONS };

  const chained = splitCommands(input);
  if (chained) {
    const replies = chained.map((part) => run(best(part)!.intent, part));
    return {
      text: replies.map((reply) => reply.text).join("\n"),
      actions: replies.flatMap((reply) => reply.actions ?? []),
      suggestions: replies.at(-1)?.suggestions,
      by: "intent",
    };
  }

  const match = best(query);
  if (match) return run(match.intent, query);

  // Nothing fixed fits. A question like "what did he do there?" only makes sense after the last answer, so spell
  // out what "there" is (the company, project or video we were on) and try again. If it doesn't point back with a
  // word like that, search the facts as asked first, and only then try it in context ("when did he leave?").
  const name = topic();
  const inContext = name ? toQuery(`${input} ${name}`) : null;
  const pointsBack = inContext !== null && POINTS_BACK.test(query.text);
  const reply = (inContext && pointsBack ? understand(inContext) : null)
    ?? answerFromFacts(query.plain, namesSomething(query), memory)
    ?? (inContext && !pointsBack ? understand(inContext) : null);
  if (reply) return reply;

  memory.intent = undefined;
  return {
    text: "I'm not sure about that one. I can tell you about Adwaith and his work, play the Clock-Work intro video, open apps, change settings, set timers and alarms, keep your calendar, and do quick maths.",
    suggestions: closestExamples(query),
    by: "fallback",
  };
}
