// The Calendar, by asking: "What's on my calendar tomorrow?", "When's my next meeting?", "Add lunch with Sam
// tomorrow at noon to my calendar", "Undo that", "Cancel my dentist appointment". The events are the ones this
// browser keeps (lib/calendar.ts), so nothing here goes anywhere else.
//
// Like every intent these only propose: adding or removing an event is a `calendar` action that
// components/os-experience.tsx carries out.

import {
  EDITABLE_CALENDARS, addDays, agendaOn, calendarInfo, dayKey, daysBetween, describeWhen, getCalendarState, newEventId,
  parseQuickEvent, spanOf, startOfDay, startOfWeek, spansBetween, timeKey, timeLabel,
  type CalendarEvent, type CalendarInfo, type QuickEvent, type Span,
} from "@/lib/calendar";
import { aboutHim, has, hasExact, isOpen, isShort } from "./match";
import type { Intent, Memory, Query, SiriReply } from "./types";
import { now } from "./zones";

// ─── Which days a question is about ──────────────────────────────────────────
type Range = {
  from: Date;
  to: Date;
  /** What follows "you have 3 events": "today", "on Friday", "this week". */
  label: string;
  /** One day, so the list needs no day headings. */
  single: boolean;
};

const shortDay = (date: Date) => date.toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** "today", "tomorrow", "on Friday" within the week, and "on Fri, Dec 25" beyond it. */
function dayPhrase(day: Date, today: Date): string {
  const gap = daysBetween(today, day);
  if (gap === 0) return "today";
  if (gap === 1) return "tomorrow";
  if (gap > 1 && gap < 7) return `on ${day.toLocaleDateString(undefined, { weekday: "long" })}`;
  return `on ${day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`;
}

const SPAN_WORDS = /\b(?:this|next|the) (?:week|weekend|month)\b/;

/** Does the question say when: "tomorrow", "on friday", "dec 25", "this week"? */
const saysWhen = (text: string, at: Date) => SPAN_WORDS.test(text) || /\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(text) || parseQuickEvent(text, at).dated;

/** The days asked about. With nothing said, it's today, as "what's on my calendar?" means. */
function askedRange(text: string, at: Date): Range {
  const today = startOfDay(at);
  const weekStart = startOfWeek(today);
  const one = (day: Date, label = dayPhrase(day, today)): Range => ({ from: day, to: addDays(day, 1), label, single: true });
  if (/\bday after tomorrow\b/.test(text)) return one(addDays(today, 2), "the day after tomorrow");
  const weekend = text.match(/\b(this|the|next) weekend\b/);
  if (weekend) {
    const later = weekend[1] === "next";
    const sunday = today.getDay() === 0 && !later; // it's the weekend now: just today is left
    const from = sunday ? today : addDays(weekStart, later ? 13 : 6);
    return { from, to: addDays(from, sunday ? 1 : 2), label: later ? "next weekend" : "this weekend", single: sunday };
  }
  if (/\bnext week\b/.test(text)) return { from: addDays(weekStart, 7), to: addDays(weekStart, 14), label: "next week", single: false };
  if (/\b(?:this|the|rest of the) week\b/.test(text)) return { from: today, to: addDays(weekStart, 7), label: "this week", single: today.getDay() === 6 };
  if (/\bnext month\b/.test(text)) {
    const from = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    return { from, to: new Date(from.getFullYear(), from.getMonth() + 1, 1), label: "next month", single: false };
  }
  if (/\bthis month\b/.test(text)) return { from: today, to: new Date(today.getFullYear(), today.getMonth() + 1, 1), label: "this month", single: false };
  if (/\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(text)) return one(today);
  const parsed = parseQuickEvent(text, at);
  return parsed.dated ? one(startOfDay(parsed.start)) : one(today);
}

// ─── Answering ───────────────────────────────────────────────────────────────
const MAX_LINES = 12;
const eventWord = (count: number) => (count === 1 ? "1 event" : `${count} events`);

/** One event in a list: when, then what. */
function eventLine(span: Span, day: Date): string {
  const { event } = span;
  if (event.allDay) return `• All day · ${event.title}${span.last > span.first ? ` (${shortDay(span.first)} – ${shortDay(span.last)})` : ""}`;
  if (span.from < day) return `• Until ${timeLabel(span.to)} · ${event.title}`;
  if (span.to > addDays(day, 1)) return `• From ${timeLabel(span.from)} · ${event.title}`;
  return `• ${timeLabel(span.from)} – ${timeLabel(span.to)} · ${event.title}`;
}

/** What's on in the range. The résumé's months-long stretches (the Career calendar) are history, not plans, so they're left out. */
function listAgenda(range: Range, at: Date, asksFree = false): SiriReply {
  const state = getCalendarState();
  const days: { day: Date; spans: Span[] }[] = [];
  for (let day = range.from; day < range.to; day = addDays(day, 1)) {
    // An event lasting several days is listed once, on the first day of the range it touches.
    const firstShown = (span: Span) => (span.first > range.from ? span.first : range.from).getTime() === day.getTime();
    const spans = agendaOn(day, state, at).filter((span) => span.event.calendar !== "career" && firstShown(span));
    if (spans.length) days.push({ day, spans });
  }
  const total = days.reduce((sum, item) => sum + item.spans.length, 0);
  const next = ["What's my next event?", "Open Calendar"];
  if (!total) return { text: asksFree ? `Yes, you're free ${range.label}: there's nothing on your calendar.` : `You have nothing on your calendar ${range.label}.`, suggestions: next };

  const lines: string[] = [];
  let shown = 0;
  for (const { day, spans } of days) {
    if (shown >= MAX_LINES) break;
    if (!range.single) lines.push(day.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }));
    for (const span of spans) {
      if (shown >= MAX_LINES) break;
      lines.push(eventLine(span, day));
      shown += 1;
    }
  }
  if (total > shown) lines.push(`…and ${total - shown} more.`);
  return { text: `You have ${eventWord(total)} ${range.label}:\n${lines.join("\n")}`, suggestions: next };
}

/** The first thing coming up: a timed event from now on, or failing that the next all-day one. */
function nextEvent(at: Date): SiriReply {
  const today = startOfDay(at);
  const upcoming = spansBetween(getCalendarState(), today, addDays(today, 180), at).filter((span) => span.event.calendar !== "career" && span.to > at);
  const span = upcoming.find((item) => !item.event.allDay && item.from >= at) ?? upcoming.find((item) => item.event.allDay && item.first > today);
  if (!span) return { text: "You don't have anything coming up in the next few months.", suggestions: ["Open Calendar"] };
  const when = `${dayPhrase(span.first, at)}${span.event.allDay ? "" : ` at ${timeLabel(span.from)}`}`;
  return { text: `Your next event is ${span.event.title} ${when}.`, suggestions: ["What's on my calendar today?", "Open Calendar"] };
}

// ─── Asking about the calendar ───────────────────────────────────────────────
const NOUNS = ["calendar", "schedule", "agenda", "events", "meetings", "appointments", "plans"];
/** Words that make a question about adding or removing instead. ("schedule" is left out: "what's my schedule" is a noun.) */
const EDITING = /\b(?:add|put|create|book|block|delete|remove|cancel|undo|remind)\b/;

const asksNext = (q: Query) =>
  !aboutHim(q) && !EDITING.test(q.text) &&
  (/\b(?:next|upcoming)\s+(?:event|meeting|appointment)s?\b/.test(q.text) ||
    (/\b(?:next|coming up|upcoming)\b/.test(q.text) && /\b(?:on|in) (?:my|the|our) (?:calendar|schedule|agenda)\b/.test(q.text)));

/** "What's on my calendar tomorrow?", "What's my schedule?", "Do I have any meetings today?", "Am I free on Friday?". */
function asksAgenda(q: Query, at: Date): boolean {
  const t = q.text;
  // "What's on his calendar?" is about Adwaith, and "do you have any plans?" is small talk.
  if (aboutHim(q) || hasExact(q, "alarm", "alarms", "timer", "stopwatch", "app", "you", "your") || EDITING.test(t)) return false;
  const noun = has(q, ...NOUNS);
  // "Show my calendar" opens the app; "show me what's on my calendar" asks.
  if (isOpen(q) && has(q, "calendar") && !/\b(?:what|any|anything)\b/.test(t)) return false;
  if (noun && /\bwhat\b.*\b(?:on|in)\b.*\b(?:my|our|the)\b/.test(t)) return true;
  if (noun && /^(?:check|read|tell me|give me|list|look at|go over|go through|brief me)\b/.test(t)) return true;
  if (noun && /\bwhat\b.*\b(?:my|our)\b/.test(t)) return true;
  if (noun && /\b(?:my|our)\b/.test(t) && saysWhen(t, at)) return true;
  if (/\b(?:do|did) i have\b|\bhave i got\b|\bam i (?:free|busy|available)\b|\bhow busy\b/.test(t) && (noun || saysWhen(t, at))) return true;
  if (/\b(?:any|anything|something)\b/.test(t) && (noun || (/\b(?:on|planned|scheduled|coming up)\b/.test(t) && saysWhen(t, at)))) return true;
  return false;
}

// ─── Adding ──────────────────────────────────────────────────────────────────
const ADDING = /\b(?:add|put|create|make|schedule|book|block|pencil|save|enter|log|set up|setup)\b/;
const ONTO_CALENDAR = /\b(?:to|on|in|into|onto)\s+(?:my|the|our)\s+(?:(?:work|home)\s+)?calendar\b/;
const POLITE = String.raw`^(?:please\s+)?(?:(?:can|could|would|will) you\s+)?(?:please\s+)?`;
const NEW_EVENT = new RegExp(`${POLITE}(?:add|create|make|schedule|set up|book|put|new)\\s+(?:(?:an?|the|my|new|another)\\s+)*(?:calendar\\s+)?(?:event|meeting|appointment|reminder)\\b`);
const SCHEDULE_IT = new RegExp(`${POLITE}schedule\\s+\\S`);
const REMIND_ME = new RegExp(`${POLITE}remind me (?:to|about|of)\\s+\\S`);

/** What's left of "add lunch with Sam tomorrow at noon to my calendar" once the asking is taken off: the title and the time. */
function eventText(raw: string): string {
  return raw
    .replace(/[.!?]+\s*$/, "")
    .replace(/["“”]/g, "")
    .replace(/\b(?:to|on|in|into|onto)\s+(?:my|the|our)\s+(?:(?:work|home)\s+)?calendar\b/gi, " ")
    .replace(/\b(?:hey siri|siri|please|pls|plz)\b,?/gi, " ")
    .replace(/^\s*(?:(?:can|could|would|will) you\s+)?/i, "")
    .replace(/^\s*(?:(?:add|create|make|schedule|set up|book|put|pencil in|block|plan|new)\s+)+/i, "")
    .replace(/^\s*remind me\s+(?:to|about|of)\s+/i, "")
    .replace(/^\s*(?:(?:an?|the|my|new|another)\s+)+/i, "")
    .replace(/^\s*(?:calendar\s+)?(?:event|reminder)\s+(?:(?:called|named|titled|for|about|to)\s+)?/i, "")
    .replace(/^\s*(?:meeting|appointment)\s+(?:called|named|titled)\s+/i, "")
    .replace(/^(?:calendar\s+)?(?:event|reminder)$/i, "") // "add an event": nothing said about which
    .trim();
}

function addScore(q: Query, at: Date): number {
  const t = q.text;
  if (hasExact(q, "alarm", "alarms", "timer", "stopwatch") || /\b(?:delete|remove|cancel|undo|clear)\b/.test(t)) return 0;
  if (ONTO_CALENDAR.test(t) && ADDING.test(t)) return 0.93;
  if (NEW_EVENT.test(t)) return 0.93;
  if (SCHEDULE_IT.test(t) && parseQuickEvent(eventText(q.raw), at).dated) return 0.9;
  // "Remind me in 20 minutes" is a timer; "remind me to call mom tomorrow at 5" is an event.
  if (REMIND_ME.test(t) && !/\bin \d+ (?:seconds?|minutes?|hours?)\b/.test(t) && parseQuickEvent(eventText(q.raw), at).dated) return 0.88;
  return 0;
}

/** The calendar the event goes on: the one named ("on my work calendar"), else the first of the person's own that's switched on. */
function calendarFor(text: string): CalendarInfo {
  const named = text.match(/\b(work|home) calendar\b/i)?.[1].toLowerCase();
  const { hidden } = getCalendarState();
  return EDITABLE_CALENDARS.find((calendar) => calendar.id === named) ?? EDITABLE_CALENDARS.find((calendar) => !hidden.includes(calendar.id)) ?? EDITABLE_CALENDARS[0];
}

function putOnCalendar(title: string, parsed: QuickEvent, calendar: CalendarInfo, memory: Memory, at: Date): SiriReply {
  const event: CalendarEvent = {
    id: newEventId(),
    calendar: calendar.id,
    title,
    start: parsed.allDay ? dayKey(parsed.start) : timeKey(parsed.start),
    end: parsed.allDay ? dayKey(parsed.end) : timeKey(parsed.end),
    allDay: parsed.allDay,
  };
  memory.event = { title, id: event.id };
  return {
    text: `Added “${title}” to your ${calendar.name} calendar: ${describeWhen(spanOf(event))}.`,
    actions: [{ type: "calendar", op: "add", event }],
    suggestions: ["Undo that", `What's on my calendar ${dayPhrase(startOfDay(parsed.start), at)}?`],
  };
}

function addEvent(q: Query, memory: Memory): SiriReply {
  const at = now();
  const parsed = parseQuickEvent(eventText(q.raw), at);
  if (parsed.dated) return putOnCalendar(parsed.title, parsed, calendarFor(q.text), memory, at);
  // No day or time said: ask, and let "tomorrow at 3pm" finish it (see calendar-when).
  memory.intent = "calendar-ask";
  memory.event = { title: parsed.title };
  if (parsed.title === "New Event") {
    return { text: "Sure. What's the event, and when is it? For example: “Lunch with Sam tomorrow at noon”.", suggestions: ["Lunch tomorrow at noon", "Meeting on Friday at 3pm"] };
  }
  return { text: `When is “${parsed.title}”?`, suggestions: ["Tomorrow at 10am", "Friday at 3pm", "Next Monday"] };
}

// ─── Removing ────────────────────────────────────────────────────────────────
const REMOVING = /\b(?:delete|remove|cancel|clear|scrap|drop|erase)\b/;
const UNDOING = /\b(?:undo|scratch that|never ?mind|take (?:that|it) (?:off|back))\b/;
const EVENT_NOUN = /\b(?:event|events|meeting|meetings|appointment|appointments|reminder|reminders)\b/;
/** Words that say what kind of thing is being removed, not which one. */
const KIND_WORDS = new Set(["event", "events", "meeting", "meetings", "appointment", "appointments", "reminder", "reminders", "called", "named", "titled"]);

/** Right after Siri added an event, or asked when one is. */
const justAdded = (memory: Memory) => Boolean(memory.event?.id) && (memory.intent === "calendar-add" || memory.intent === "calendar-when");
const waiting = (memory: Memory) => memory.intent === "calendar-ask" && Boolean(memory.event) && !memory.event?.id;

/** "Cancel my dentist appointment on Friday" without the asking: what names the event, and the day if one was said. */
function removalTarget(raw: string, at: Date): { tokens: string[]; parsed: QuickEvent } {
  const text = raw
    .replace(/[.!?]+\s*$/, "")
    .replace(/["“”]/g, "")
    .replace(/\b(?:from|off|in|on)\s+(?:my|the|our)\s+(?:(?:work|home)\s+)?calendar\b/gi, " ")
    .replace(/\b(?:hey siri|siri|please|pls|plz)\b,?/gi, " ")
    .replace(/^\s*(?:(?:can|could|would|will) you\s+)?(?:(?:delete|remove|cancel|clear|scrap|drop|erase)\s+)+/i, "")
    .replace(/^\s*(?:(?:my|the|an?|that|this|all)\s+)+/i, "");
  const parsed = parseQuickEvent(text, at);
  const tokens = parsed.title === "New Event" ? [] : parsed.title.toLowerCase().split(/\s+/).filter((word) => word && !KIND_WORDS.has(word));
  return { tokens, parsed };
}

function removeByName(q: Query): SiriReply {
  const at = now();
  const { tokens, parsed } = removalTarget(q.raw, at);
  if (has(q, "all", "every", "everything")) return { text: "I only remove one event at a time. Which one? Say its name, like “cancel my dentist appointment”." };
  if (!tokens.length && !parsed.dated) return { text: "Which event? Say its name, like “cancel my dentist appointment”." };
  // Only the person's own events can go: the résumé's months and the holidays are read-only.
  let matches = getCalendarState().events.map(spanOf).filter((span) => tokens.every((token) => span.event.title.toLowerCase().includes(token)));
  if (parsed.dated) {
    const day = startOfDay(parsed.start);
    matches = matches.filter((span) => span.first <= day && day <= span.last);
  }
  // "Dentist" is the one called that, even though "Dentist cleaning" has the word too.
  const exact = matches.filter((span) => span.event.title.toLowerCase() === tokens.join(" "));
  if (exact.length === 1) matches = exact;
  const called = tokens.length ? ` called “${tokens.join(" ")}”` : "";
  const onDay = parsed.dated ? ` ${dayPhrase(startOfDay(parsed.start), at)}` : "";
  if (!matches.length) return { text: `I couldn't find an event${called}${onDay} on your calendar.`, suggestions: ["What's on my calendar?"] };
  if (matches.length > 1) {
    const list = matches.slice(0, 4).map((span) => `• ${span.event.title} · ${describeWhen(span)}`).join("\n");
    return { text: `I found ${matches.length} events like that:\n${list}\nWhich one? Add the day, like “cancel my ${tokens.join(" ") || "meeting"} on Friday”.` };
  }
  const [span] = matches;
  return {
    text: `Removed “${span.event.title}” (${describeWhen(span)}) from your ${calendarInfo(span.event.calendar).name} calendar.`,
    actions: [{ type: "calendar", op: "remove", id: span.event.id }],
    suggestions: ["What's on my calendar today?"],
  };
}

// ─── The intents ─────────────────────────────────────────────────────────────
export const CALENDAR_INTENTS: Intent[] = [
  {
    id: "calendar-agenda",
    examples: ["What's on my calendar tomorrow?", "Do I have any meetings today?", "When's my next event?"],
    score: (q, m) => {
      const at = now();
      if (asksNext(q)) return 0.92;
      if (asksAgenda(q, at)) return 0.9;
      // "And tomorrow?" after an answer about today.
      return m.intent === "calendar-agenda" && !aboutHim(q) && isShort(q, 4) && saysWhen(q.text, at) ? 0.85 : 0;
    },
    run: (q) => {
      const at = now();
      return asksNext(q) ? nextEvent(at) : listAgenda(askedRange(q.text, at), at, /\bam i (?:free|available)\b/.test(q.text));
    },
  },
  {
    id: "calendar-add",
    command: true,
    examples: ["Add lunch with Sam tomorrow at noon to my calendar", "Schedule a meeting on Friday at 3pm"],
    score: (q) => addScore(q, now()),
    run: (q, m) => addEvent(q, m),
  },
  {
    // The answer to "When is it?".
    id: "calendar-when",
    command: true,
    examples: [],
    score: (q, m) => (waiting(m) && parseQuickEvent(eventText(q.raw), now()).dated ? 0.92 : 0),
    run: (q, m) => {
      const at = now();
      const parsed = parseQuickEvent(eventText(q.raw), at);
      // "Tomorrow at 3pm" has no title of its own: it's the one that was asked about.
      return putOnCalendar(parsed.title === "New Event" && m.event ? m.event.title : parsed.title, parsed, calendarFor(q.text), m, at);
    },
  },
  {
    id: "calendar-undo",
    command: true,
    examples: ["Undo that"],
    score: (q, m) => {
      if (aboutHim(q) || hasExact(q, "alarm", "alarms", "timer", "stopwatch") || !isShort(q, 5)) return 0;
      const t = q.text;
      if (justAdded(m)) return UNDOING.test(t) || (REMOVING.test(t) && /\b(?:it|that|this)\b/.test(t)) ? 0.94 : 0;
      return waiting(m) && (UNDOING.test(t) || /\b(?:cancel|forget it|skip it|no thanks?)\b/.test(t)) ? 0.94 : 0;
    },
    run: (q, m) => {
      const pending = m.event;
      m.event = undefined;
      if (!pending?.id) return { text: "Okay, I won't add it." };
      const event = getCalendarState().events.find((item) => item.id === pending.id);
      if (!event) return { text: `“${pending.title}” is already off your calendar.` };
      return { text: `Removed “${event.title}” from your ${calendarInfo(event.calendar).name} calendar.`, actions: [{ type: "calendar", op: "remove", id: event.id }] };
    },
  },
  {
    id: "calendar-remove",
    command: true,
    examples: ["Cancel my dentist appointment", "Remove lunch from my calendar"],
    score: (q) => {
      if (aboutHim(q) || hasExact(q, "alarm", "alarms", "timer", "stopwatch")) return 0;
      // Above 0.93, so "delete my gym event" isn't taken for a timer command right after a timer was mentioned.
      return REMOVING.test(q.text) && (EVENT_NOUN.test(q.text) || has(q, "calendar")) ? 0.95 : 0;
    },
    run: (q) => removeByName(q),
  },
  {
    id: "calendar-his",
    examples: ["What's on his calendar?"],
    score: (q) => (aboutHim(q) && has(q, "calendar", "schedule", "agenda") && !has(q, "available", "availability") ? 0.8 : 0),
    run: () => ({
      text: "I can't see Adwaith's own calendar. The Calendar app shows his career as it is on his résumé, along with anything you add yourself. To find a time with him, the best way is to ask him directly.",
      suggestions: ["Open Calendar", "How can I contact him?"],
    }),
  },
];
