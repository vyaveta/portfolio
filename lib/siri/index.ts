// Siri's brain: a small, rule-based assistant that runs entirely in the browser. It's free, instant,
// works offline and sends nothing anywhere.
//
// How it answers:
//  1. The question is cleaned up (./text.ts): contractions, shorthand, number words → digits.
//  2. Every intent (./intents.ts) scores how well it fits; the best one answers. Typos are forgiven.
//  3. Chained commands are split and all carried out: "dark mode and open notes".
//  4. A short memory makes follow-ups work: "and in London?", "turn it off", "tell me more", "5 minutes".
//  5. When nothing fits, it suggests the closest things it can do.
//
// docs/SIRI_PLAN.md describes adding a free, open-source language model later. That model would return the
// same SiriReply shape, and this brain stays as the instant, offline first pass and fallback.

import { INTENTS, STARTER_SUGGESTIONS } from "./intents";
import { normalize, sameWord, wordsToDigits } from "./text";
import type { Intent, Memory, Query, SiriReply } from "./types";

export type { SiriAction, SiriReply } from "./types";
export { STARTER_SUGGESTIONS };

/** Below this, no intent is sure enough to answer. */
const THRESHOLD = 0.5;
/** Memory fades after this long without a question. */
const MEMORY_MS = 5 * 60_000;

let memory: Memory = {};

/** Forget the conversation (follow-ups won't refer back to it). */
export function resetConversation() {
  memory = {};
}

function toQuery(raw: string): Query {
  const text = wordsToDigits(normalize(raw));
  return { raw, text, words: text ? text.split(" ") : [] };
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
  const reply = intent.run(query, memory);
  // "Tell me more" only follows the answer that offered it.
  if (memory.more === more) memory.more = undefined;
  return reply;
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
    };
  }

  const match = best(query);
  if (match) return run(match.intent, query);

  memory.intent = undefined;
  return {
    text: "I'm not sure about that one. I can tell you about Adwaith, open apps, change settings, set timers and alarms, and do quick maths.",
    suggestions: closestExamples(query),
  };
}
