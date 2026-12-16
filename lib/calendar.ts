// The Calendar's data: the events, which calendars are showing, and the date maths the views share. It lives
// outside the Calendar window (and is saved to localStorage), so Siri can read and add events with the window closed.
// Two calendars are the visitor's own (Home and Work, empty to begin with, kept in their browser). Two come with the
// site: Career, from the résumé (constants/resume.ts), and a few holidays.

import { useSyncExternalStore } from "react";
import { EDUCATION, EXPERIENCE } from "@/constants/resume";
import { isPresent, parseMonth } from "@/lib/siri/dates";
import { parseDuration } from "@/lib/siri/text";

// ─── Calendars ───────────────────────────────────────────────────────────────
export type CalendarId = "home" | "work" | "career" | "holidays";
export type CalendarInfo = { id: CalendarId; name: string; color: string; /** The heading it sits under in the sidebar. */ group: string; editable: boolean };

export const CALENDARS: CalendarInfo[] = [
  { id: "home", name: "Home", color: "#0a84ff", group: "On My Mac", editable: true },
  { id: "work", name: "Work", color: "#ff9500", group: "On My Mac", editable: true },
  { id: "career", name: "Career", color: "#af52de", group: "Subscribed", editable: false },
  { id: "holidays", name: "India Holidays", color: "#34c759", group: "Subscribed", editable: false },
];

export const EDITABLE_CALENDARS = CALENDARS.filter((calendar) => calendar.editable);
export const calendarInfo = (id: CalendarId): CalendarInfo => CALENDARS.find((calendar) => calendar.id === id) ?? CALENDARS[0];

// ─── Dates ───────────────────────────────────────────────────────────────────
const pad = (value: number) => String(value).padStart(2, "0");

export const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
/** `n` days on, keeping the time of day (and right across clock changes). */
export const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n, date.getHours(), date.getMinutes());
/** `n` months on, on the same date, or the last day of a shorter month. */
export function addMonths(date: Date, n: number): Date {
  const first = new Date(date.getFullYear(), date.getMonth() + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), last), date.getHours(), date.getMinutes());
}
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const startOfWeek = (date: Date) => addDays(startOfDay(date), -date.getDay());
/** Whole days from `a` to `b`, by calendar date (a clock change doesn't make a day 23 hours). */
export const daysBetween = (a: Date, b: Date) =>
  Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);

/** "2026-12-16" */
export const dayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
/** "2026-12-16T15:30" */
export const timeKey = (date: Date) => `${dayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
/** Either of the two above, as a local date (Invalid Date for anything else). */
export function parseKey(key: string): Date {
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4] ?? 0), Number(match[5] ?? 0)) : new Date(NaN);
}

/** The Sundays that start each week showing in a month's grid (5 or 6 of them). */
export function weeksOfMonth(date: Date): Date[] {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const start = startOfWeek(first);
  return Array.from({ length: Math.ceil((first.getDay() + days) / 7) }, (_, index) => addDays(start, index * 7));
}

export const timeLabel = (date: Date) => date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export const hourLabel = (hour: number) => new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: "numeric" });

// ─── Events ──────────────────────────────────────────────────────────────────
export type CalendarEvent = {
  id: string;
  calendar: CalendarId;
  title: string;
  /** "2026-12-16" for an all-day event (its first day), "2026-12-16T15:30" otherwise. */
  start: string;
  /** In the same form. For an all-day event it's the last day, which is included. */
  end: string;
  allDay: boolean;
  location?: string;
  notes?: string;
  /** Shown in place of the dates, for events that are only known to the month: "Oct 2023 – Jun 2026". */
  when?: string;
};

/** An event as the views need it: when it begins and ends, and which days it touches. */
export type Span = {
  event: CalendarEvent;
  /** The moment it begins and the moment it's over (an all-day event: midnight at the start of its first day, and of the day after its last). */
  from: Date;
  to: Date;
  /** First and last day it touches, at midnight. */
  first: Date;
  last: Date;
  /** Drawn as a bar across the days (all-day, or lasting past midnight) rather than as a line of text in a day. */
  bar: boolean;
};

export function spanOf(event: CalendarEvent): Span {
  const begin = parseKey(event.start);
  const first = startOfDay(begin);
  let from = begin;
  let to: Date;
  if (event.allDay) {
    from = first;
    to = addDays(startOfDay(parseKey(event.end.slice(0, 10))), 1);
    if (!(to > from)) to = addDays(first, 1);
  } else {
    to = parseKey(event.end);
    if (!(to > from)) to = new Date(from.getTime() + 30 * 60_000);
  }
  const last = startOfDay(new Date(to.getTime() - 1));
  return { event, from, to, first, last, bar: event.allDay || daysBetween(first, last) > 0 };
}

const byTime = (a: Span, b: Span) =>
  a.from.getTime() - b.from.getTime() || b.to.getTime() - a.to.getTime() || a.event.title.localeCompare(b.event.title);

/** The dates of an event, in words. */
export function describeWhen(span: Span): string {
  const { event, from, first, last } = span;
  if (event.when) return event.when;
  const day = (date: Date) => date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  if (event.allDay) return last > first ? `${day(first)} – ${day(last)}` : `${day(first)}, all day`;
  if (last > first) return `${day(from)}, ${timeLabel(from)} – ${day(new Date(span.to.getTime() - 1))}, ${timeLabel(span.to)}`;
  return `${day(from)}, ${timeLabel(from)} – ${timeLabel(span.to)}`;
}

// ─── What comes with the site ────────────────────────────────────────────────
const endOfMonth = (year: number, month: number) => new Date(year, month + 1, 0);

/** The résumé's jobs and courses as all-day events. It only gives months, so they run from the first of the first
 *  month to the end of the last (or to today, for what's still going), and `when` keeps the résumé's own wording. */
function careerEvents(now: Date): CalendarEvent[] {
  const stretches = [
    ...EXPERIENCE.map((job) => ({ title: job.company, notes: job.role, location: job.place, from: job.from, to: job.to })),
    ...EDUCATION.map((item) => ({ title: item.course, notes: undefined, location: item.school, from: item.from, to: item.to })),
  ];
  return stretches.flatMap((item, index): CalendarEvent[] => {
    const from = parseMonth(item.from);
    if (!from) return [];
    const to = parseMonth(item.to);
    const end = to ? endOfMonth(to.year, to.month) : isPresent(item.to) ? startOfDay(now) : null;
    if (!end) return [];
    return [{
      id: `career-${index}`, calendar: "career", title: item.title, location: item.location, notes: item.notes,
      start: dayKey(new Date(from.year, from.month, 1)), end: dayKey(end), allDay: true, when: `${item.from} – ${item.to}`,
    }];
  });
}

// Holidays that fall on the same date every year. (The rest, like Diwali, move with the moon.)
const HOLIDAYS = [
  { month: 0, day: 1, title: "New Year's Day" },
  { month: 0, day: 26, title: "Republic Day" },
  { month: 4, day: 1, title: "Labour Day" },
  { month: 7, day: 15, title: "Independence Day" },
  { month: 9, day: 2, title: "Gandhi Jayanti" },
  { month: 11, day: 25, title: "Christmas Day" },
];

const holidayEvents = (year: number): CalendarEvent[] =>
  HOLIDAYS.map(({ month, day, title }) => {
    const key = dayKey(new Date(year, month, day));
    return { id: `holiday-${key}`, calendar: "holidays", title, start: key, end: key, allDay: true };
  });

// ─── Store ───────────────────────────────────────────────────────────────────
export type CalendarView = "day" | "week" | "month" | "year";

export type CalendarState = {
  /** Adwaith's own events (Home and Work). */
  events: CalendarEvent[];
  /** Calendars switched off in the sidebar. */
  hidden: CalendarId[];
  view: CalendarView;
};

const DEFAULT_STATE: CalendarState = { events: [], hidden: [], view: "month" };
const STORAGE_KEY = "macos-portfolio:calendar";
const listeners = new Set<() => void>();
let current: CalendarState = DEFAULT_STATE;
let loaded = false;

const isEvent = (value: unknown): value is CalendarEvent => {
  const item = value as Partial<CalendarEvent> | null;
  return Boolean(item) && typeof item!.id === "string" && typeof item!.title === "string" && typeof item!.start === "string"
    && typeof item!.end === "string" && typeof item!.allDay === "boolean" && CALENDARS.some((calendar) => calendar.id === item!.calendar && calendar.editable);
};

function read(): CalendarState {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<CalendarState> | null;
      if (stored) {
        current = {
          events: Array.isArray(stored.events) ? stored.events.filter(isEvent) : [],
          hidden: Array.isArray(stored.hidden) ? stored.hidden.filter((id) => CALENDARS.some((calendar) => calendar.id === id)) : [],
          view: stored.view && ["day", "week", "month", "year"].includes(stored.view) ? stored.view : "month",
        };
      }
    } catch {
      current = DEFAULT_STATE;
    }
  }
  return current;
}

function update(change: (state: CalendarState) => Partial<CalendarState>) {
  current = { ...read(), ...change(read()) };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage blocked: the change lasts for this visit.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const useCalendarState = (): CalendarState => useSyncExternalStore(subscribe, read, () => DEFAULT_STATE);
export const getCalendarState = read;

export const newEventId = () => `event-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const saveEvent = (event: CalendarEvent) =>
  update(({ events }) => ({ events: events.some((item) => item.id === event.id) ? events.map((item) => (item.id === event.id ? event : item)) : [...events, event] }));
export const deleteEvent = (id: string) => update(({ events }) => ({ events: events.filter((item) => item.id !== id) }));
export const setCalendarShown = (id: CalendarId, shown: boolean) =>
  update(({ hidden }) => ({ hidden: shown ? hidden.filter((item) => item !== id) : hidden.includes(id) ? hidden : [...hidden, id] }));
export const setCalendarView = (view: CalendarView) => update(() => ({ view }));

// ─── Looking events up ───────────────────────────────────────────────────────
const everyEvent = (state: CalendarState, now: Date, fromYear: number, toYear: number): CalendarEvent[] => {
  const holidays = Array.from({ length: toYear - fromYear + 1 }, (_, index) => holidayEvents(fromYear + index)).flat();
  return [...state.events, ...careerEvents(now), ...holidays].filter((event) => !state.hidden.includes(event.calendar));
};

/** What's happening in [from, to), earliest first. Only calendars that are switched on. */
export function spansBetween(state: CalendarState, from: Date, to: Date, now = new Date()): Span[] {
  return everyEvent(state, now, from.getFullYear(), new Date(to.getTime() - 1).getFullYear())
    .map(spanOf)
    .filter((span) => span.from < to && span.to > from)
    .sort(byTime);
}

/** Events whose title, place or notes have `query` in them, from last year to the end of next, earliest first. */
export function searchEvents(state: CalendarState, query: string, now = new Date()): Span[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const year = now.getFullYear();
  return everyEvent(state, now, year - 1, year + 1)
    .filter((event) => [event.title, event.location, event.notes, event.when].some((text) => text?.toLowerCase().includes(needle)))
    .map(spanOf)
    .sort(byTime);
}

/** The days (as dayKey) with something on, for the dots in the small months. Long stretches, like a job, don't count: they'd mark every day. */
export function markedDays(spans: Span[]): Set<string> {
  const marks = new Set<string>();
  for (const span of spans) {
    if (span.event.calendar === "career" || daysBetween(span.first, span.last) > 7) continue;
    for (let day = span.first; day <= span.last; day = addDays(day, 1)) marks.add(dayKey(day));
  }
  return marks;
}

/** What's on a day: all-day things first, then by the time they start. */
export function agendaOn(day: Date, state = getCalendarState(), now = new Date()): Span[] {
  const from = startOfDay(day);
  return spansBetween(state, from, addDays(from, 1), now).sort((a, b) => Number(b.event.allDay) - Number(a.event.allDay) || byTime(a, b));
}

// ─── Laying events out ───────────────────────────────────────────────────────
export type Bar = { span: Span; /** First column (0 is the week's first day), how many it covers, and the row (lane) it sits in. */ col: number; cols: number; lane: number; opensHere: boolean; closesHere: boolean };

/** Shown in the strip of all-day events above the hours of the Week and Day views: all-day events, and anything lasting a day or more. */
export const isAllDayRow = (span: Span) => span.event.allDay || span.to.getTime() - span.from.getTime() >= 86_400_000;

/** The events drawn across whole days in a stretch of `count` days from `start`, stacked in as few lanes as will do.
 *  Longer ones go first, then by the time they start, so a lane fills from the top as the days go by. */
export function layoutBars(spans: Span[], start: Date, count: number, wanted: (span: Span) => boolean): { bars: Bar[]; lanes: number } {
  const end = addDays(start, count);
  const laneEnds: number[] = [];
  const bars: Bar[] = [];
  const candidates = spans
    .filter((span) => wanted(span) && span.from < end && span.to > start)
    .sort((a, b) => a.first.getTime() - b.first.getTime() || daysBetween(b.first, b.last) - daysBetween(a.first, a.last)
      || a.from.getTime() - b.from.getTime() || a.event.title.localeCompare(b.event.title));
  for (const span of candidates) {
    const col = Math.max(0, daysBetween(start, span.first));
    const lastCol = Math.min(count - 1, daysBetween(start, span.last));
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= col);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(0); }
    laneEnds[lane] = lastCol + 1;
    bars.push({ span, col, cols: lastCol - col + 1, lane, opensHere: daysBetween(start, span.first) >= 0, closesHere: daysBetween(start, span.last) <= count - 1 });
  }
  return { bars, lanes: laneEnds.length };
}

export type Placed = { span: Span; /** Minutes after midnight that it's drawn from and to (at least 20 long). */ from: number; to: number; /** Side-by-side column among events that overlap, and how many columns there are. */ column: number; columns: number };

/** The timed events on a day, as blocks: overlapping ones share the width. */
export function layoutDay(spans: Span[], day: Date): Placed[] {
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);
  const items: Placed[] = spans
    .filter((span) => !isAllDayRow(span) && span.from < dayEnd && span.to > dayStart)
    .map((span) => {
      const from = Math.round((Math.max(span.from.getTime(), dayStart.getTime()) - dayStart.getTime()) / 60_000);
      const to = Math.round((Math.min(span.to.getTime(), dayEnd.getTime()) - dayStart.getTime()) / 60_000);
      return { span, from, to: Math.max(to, from + 20), column: 0, columns: 1 };
    })
    .sort((a, b) => a.from - b.from || b.to - a.to);
  let group: Placed[] = [];
  let groupEnd = -1;
  const close = () => {
    const columns = Math.max(1, ...group.map((item) => item.column + 1));
    for (const item of group) item.columns = columns;
    group = [];
  };
  for (const item of items) {
    if (group.length && item.from >= groupEnd) { close(); groupEnd = -1; }
    const busy = group.filter((other) => other.to > item.from).map((other) => other.column);
    let column = 0;
    while (busy.includes(column)) column += 1;
    item.column = column;
    group.push(item);
    groupEnd = Math.max(groupEnd, item.to);
  }
  close();
  return items;
}

// ─── Writing an event in words ───────────────────────────────────────────────
export type QuickEvent = {
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  /** Whether the text said when: a day or a time. */
  dated: boolean;
};

type Clock = { hour: number; minute: number };

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_WORDS = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY_WORDS = "sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tues?|wed|thu(?:rs?)?|fri";
// "sat" and "sun" are ordinary words too, so they only count after "this", "next" or "on".
const WEEKEND_WORDS = "sat|sun";
const weekdayOf = (word: string) => WEEKDAYS.indexOf(word.slice(0, 3).toLowerCase());

const MERIDIEM = String.raw`[ap]\.?m\b\.?`;
const CLOCK = String.raw`noon|midnight|\d{1,2}(?::\d{2})?(?:\s*${MERIDIEM})?`;
/** "2-3pm", "2pm to 3pm", "from 9 to 10:30". */
const TIME_RANGE = new RegExp(String.raw`(?<!\w)((?:from|at|@)\s*)?(${CLOCK})\s*(?:-|–|—|to|until|till)\s*(${CLOCK})(?![\w:])`, "i");
/** "3pm", "at 5", "10:30", "noon". */
const ONE_TIME = new RegExp(String.raw`(?<!\w)(?:(?:at|@|from|around|by)\s*)?(noon|midnight|\d{1,2}:\d{2}(?:\s*${MERIDIEM})?|\d{1,2}\s*${MERIDIEM})(?![\w:])|(?<!\w)(?:at|@)\s*(\d{1,2})(?![\w:])`, "i");
const SAYS_TIME = /[ap]\.?m\b|:|noon|midnight/i;

/** A written time as hours and minutes. Without am or pm, a bare "5" is the afternoon and "9" the morning (unless it's an evening thing). */
function readClock(token: string, evening: boolean, inherit?: string): Clock | null {
  const text = token.trim().toLowerCase();
  if (text === "noon") return { hour: 12, minute: 0 };
  if (text === "midnight") return { hour: 0, minute: 0 };
  const match = text.match(/^(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?m)?/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const suffix = match[3] ?? inherit;
  if (minute > 59) return null;
  if (suffix) return hour >= 1 && hour <= 12 ? { hour: (hour % 12) + (suffix === "p" ? 12 : 0), minute } : null;
  if (hour > 23) return null;
  if (!/^0/.test(text)) {
    if (hour >= 1 && hour <= 6) hour += 12;
    else if (hour >= 7 && hour <= 11 && evening) hour += 12;
  }
  return { hour, minute };
}

const NOT_NAMES = new Set(["the", "a", "an", "my", "our", "your", "his", "her", "their", "some", "all", "no", "me", "us", "you", "them", "everyone"]);

/** "Lunch with sam and priya" → "Lunch with Sam and Priya": names typed in lower case. "With the team" is left as it is. */
function capitaliseNames(title: string): string {
  return title.replace(/\bwith ([a-z]+(?: (?:and|&) [a-z]+)*)(?![\w'])/g, (match, list: string) => {
    const words = list.split(" ");
    if (NOT_NAMES.has(words[0])) return match;
    return `with ${words.map((word) => (word === "and" || word === "&" ? word : word.charAt(0).toUpperCase() + word.slice(1))).join(" ")}`;
  });
}

/**
 * "Lunch with Sam tomorrow at noon", "Dentist friday 4pm for 45 minutes", "Dec 25 family dinner", "Standup 9-9:30":
 * a title, and when it is if the text says. With no time it's an all-day event; with a time but no day, the next
 * time that time comes.
 */
export function parseQuickEvent(input: string, now = new Date()): QuickEvent {
  let text = ` ${input.replace(/\s+/g, " ").trim()} `;
  const today = startOfDay(now);
  const remove = (pattern: string | RegExp) => { text = text.replace(pattern, " "); };
  const tonight = /(?<!\w)(?:tonight|this evening)(?!\w)/i.test(text);
  const evening = tonight || /(?<!\w)(?:dinner|supper|party|drinks|movie|concert|evening|night)(?!\w)/i.test(text);

  // How long: "for 2 hours", "for half an hour".
  const length = text.match(/(?<!\w)for ((?:an? |\d+(?:\.\d+)? ?)(?:hours?|hrs?|h|minutes?|mins?|m)(?!\w)|half an? hour|an? hour and a half)/i);
  const duration = length ? parseDuration(length[1].toLowerCase()) : null;
  if (length) remove(length[0]);

  // Which day.
  const upcoming = (weekday: number) => addDays(today, (weekday - today.getDay() + 7) % 7 || 7);
  const calendarDay = (month: number, day: number, year?: string): Date | null => {
    const date = new Date(year ? Number(year) : today.getFullYear(), month, day);
    if (date.getMonth() !== month) return null; // "February 30"
    return !year && date < today ? new Date(date.getFullYear() + 1, month, day) : date;
  };
  const rules: [RegExp, (match: RegExpMatchArray) => Date | null][] = [
    [/(?<!\w)day after tomorrow(?!\w)/i, () => addDays(today, 2)],
    [/(?<!\w)(?:tomorrow|tmrw|tmr)(?!\w)/i, () => addDays(today, 1)],
    [/(?<!\w)(?:today|tonight|this evening)(?!\w)/i, () => today],
    [/(?<!\w)in (\d+) (days?|weeks?)(?!\w)/i, (m) => addDays(today, Number(m[1]) * (/^w/i.test(m[2]) ? 7 : 1))],
    [/(?<!\w)next week(?!\w)/i, () => addDays(today, 7)],
    [new RegExp(`(?<!\\w)next (${DAY_WORDS}|${WEEKEND_WORDS})(?!\\w)`, "i"), (m) => addDays(startOfWeek(today), 7 + weekdayOf(m[1]))],
    [new RegExp(`(?<!\\w)(?:this|on) (${DAY_WORDS}|${WEEKEND_WORDS})(?!\\w)`, "i"), (m) => upcoming(weekdayOf(m[1]))],
    [new RegExp(`(?<!\\w)(${DAY_WORDS})(?!\\w)`, "i"), (m) => upcoming(weekdayOf(m[1]))],
    [new RegExp(`(?<!\\w)(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH_WORDS}(?!\\w)(?:,? (\\d{4})(?!\\w))?`, "i"),
      (m) => calendarDay(MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()), Number(m[1]), m[3])],
    [new RegExp(`(?<!\\w)(?:on )?${MONTH_WORDS} (\\d{1,2})(?:st|nd|rd|th)?(?!\\w)(?:,? (\\d{4})(?!\\w))?`, "i"),
      (m) => calendarDay(MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), Number(m[2]), m[3])],
    [/(?<!\w)(\d{4})-(\d{2})-(\d{2})(?!\w)/, (m) => calendarDay(Number(m[2]) - 1, Number(m[3]), m[1])],
  ];
  let day: Date | null = null;
  for (const [pattern, resolve] of rules) {
    const match = text.match(pattern);
    const date = match ? resolve(match) : null;
    if (match && date) { day = date; remove(match[0]); break; }
  }

  // What time.
  let from: Clock | null = null;
  let until: Clock | null = null;
  const range = text.match(TIME_RANGE);
  if (range && (range[1] || SAYS_TIME.test(range[2]) || SAYS_TIME.test(range[3]))) {
    const last = range[3].match(/([ap])\.?m/i)?.[1]?.toLowerCase();
    const first = range[2].match(/([ap])\.?m/i)?.[1]?.toLowerCase();
    from = readClock(range[2], evening, first ?? last);
    until = readClock(range[3], evening, last ?? first);
    // "11-1pm" is 11 in the morning, not at night.
    if (from && until && !first && last === "p" && from.hour * 60 + from.minute >= until.hour * 60 + until.minute) from = { ...from, hour: (from.hour + 12) % 24 };
    if (from && until) remove(range[0]); else { from = null; until = null; }
  }
  if (!from) {
    const one = text.match(ONE_TIME);
    const clock = one ? readClock(one[1] ?? one[2], evening) : null;
    if (one && clock) { from = clock; remove(one[0]); }
  }
  if (!from && tonight) from = { hour: 20, minute: 0 };

  let start = day ?? today;
  let end = start;
  if (from) {
    start = new Date(start.getFullYear(), start.getMonth(), start.getDate(), from.hour, from.minute);
    // "Dentist at 9am", said after 9, means tomorrow's.
    if (!day && start <= now) start = addDays(start, 1);
    end = until ? new Date(start.getFullYear(), start.getMonth(), start.getDate(), until.hour, until.minute) : new Date(start.getTime() + (duration ?? 3_600_000));
    if (until && end <= start) end = addDays(end, 1);
  }

  // What's left is the title, less the words that only joined it to the day and time.
  const title = text.replace(/\s+/g, " ").trim()
    .replace(/^[\s,;:–—-]+/, "")
    .replace(/^(?:(?:on|at|for|from|by|@)\s+)+/i, "")
    .replace(/(?:\s+(?:on|at|from|by|for|@))+$/i, "")
    .replace(/[\s,;:–—-]+$/, "")
    .trim();
  return { title: title ? capitaliseNames(title.charAt(0).toUpperCase() + title.slice(1)) : "New Event", start, end, allDay: !from, dated: Boolean(day) || Boolean(from) };
}
