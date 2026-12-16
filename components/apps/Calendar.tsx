"use client";

// Calendar, the macOS way: Day, Week, Month and Year views, a sidebar of calendars and a small month, a "+" that
// understands "Lunch tomorrow at noon", and events you can drag out in the Week and Day views. Home and Work are
// yours (kept in this browser); Career is Adwaith's résumé laid out in time, and Holidays comes with the site.
// The data is in lib/calendar.ts, the views in calendar-views.tsx, the pop-ups in calendar-editor.tsx, and the
// iPhone version in calendar-phone.tsx.

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, PanelLeft, Plus, Search } from "lucide-react";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";
import CalendarPhone from "@/components/apps/calendar-phone";
import { CalendarList, EventPopover, QuickAdd, type PopoverPosition } from "@/components/apps/calendar-editor";
import { MiniMonth, MonthView, TimeGrid, YearView, useNow } from "@/components/apps/calendar-views";
import {
  EDITABLE_CALENDARS, addDays, addMonths, calendarInfo, dayKey, deleteEvent, describeWhen, markedDays, newEventId, parseKey, saveEvent, searchEvents,
  setCalendarShown, setCalendarView, spansBetween, startOfDay, startOfWeek, timeKey, useCalendarState, weeksOfMonth,
  type CalendarEvent, type CalendarView, type Span,
} from "@/lib/calendar";

const VIEWS: { id: CalendarView; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

const POPOVER_WIDTH = 304;
const POPOVER_HEIGHT = 420;
/** Narrower than this, the sidebar goes and pop-ups slide up from the bottom instead of sitting beside what was pressed. */
const SIDEBAR_MIN_WIDTH = 700;
const POPOVER_MIN_WIDTH = 540;
const SEARCH_MIN_WIDTH = 800;

/** Where a pop-up goes: to the right of what was pressed if there's room, else to the left, kept inside the window. Null means a sheet. */
function placePopover(anchor: DOMRect | null, box: DOMRect, height = POPOVER_HEIGHT): PopoverPosition {
  if (box.width < POPOVER_MIN_WIDTH) return null;
  const at = anchor ?? new DOMRect(box.left + box.width / 2, box.top + 80, 1, 1);
  const x = at.left - box.left;
  let left = at.right - box.left + 8;
  if (left + POPOVER_WIDTH > box.width - 8) left = x - POPOVER_WIDTH - 8;
  if (left < 8) left = Math.min(Math.max(8, x + at.width / 2 - POPOVER_WIDTH / 2), box.width - POPOVER_WIDTH - 8);
  const top = Math.min(Math.max(8, at.top - box.top - 16), Math.max(8, box.height - height - 8));
  return { left, top };
}

/** The toolbar's title: the month in bold and the year beside it. */
function titleOf(view: CalendarView, cursor: Date, compact: boolean): { strong: string; rest: string } {
  const month = (date: Date, style: "long" | "short") => date.toLocaleDateString(undefined, { month: style });
  if (view === "year") return { strong: String(cursor.getFullYear()), rest: "" };
  if (view === "day") {
    const style = compact ? "short" : "long";
    return { strong: cursor.toLocaleDateString(undefined, { weekday: style, month: style, day: "numeric" }), rest: String(cursor.getFullYear()) };
  }
  if (view === "week") {
    const first = startOfWeek(cursor);
    const last = addDays(first, 6);
    return first.getMonth() === last.getMonth()
      ? { strong: month(first, "long"), rest: String(first.getFullYear()) }
      : { strong: `${month(first, "short")} – ${month(last, "short")}`, rest: String(last.getFullYear()) };
  }
  return { strong: month(cursor, "long"), rest: String(cursor.getFullYear()) };
}

type Popover =
  | { kind: "event"; draft: CalendarEvent; isNew: boolean; position: PopoverPosition }
  | { kind: "quick"; position: PopoverPosition };

function CalendarWindow() {
  const { focused } = useWindow();
  const state = useCalendarState();
  const view = state.view;
  const now = useNow();
  const todayKey = dayKey(now);
  const today = useMemo(() => parseKey(todayKey), [todayKey]);

  const [cursor, setCursor] = useState(today);
  const [selectedDay, setSelectedDay] = useState(today);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [popover, setPopover] = useState<Popover | null>(null);
  const [query, setQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [width, setWidth] = useState(1000);
  const bodyRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // The window's width decides what fits: the sidebar, the search field, and where pop-ups can sit.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(body);
    return () => observer.disconnect();
  }, []);
  const showSidebar = sidebarOpen && width >= SIDEBAR_MIN_WIDTH;
  const compact = width < SEARCH_MIN_WIDTH;

  // What's in view.
  const range = useMemo(() => {
    if (view === "day") { const from = startOfDay(cursor); return { from, to: addDays(from, 1) }; }
    if (view === "week") { const from = startOfWeek(cursor); return { from, to: addDays(from, 7) }; }
    if (view === "year") return { from: new Date(cursor.getFullYear(), 0, 1), to: new Date(cursor.getFullYear() + 1, 0, 1) };
    const weeks = weeksOfMonth(cursor);
    return { from: weeks[0], to: addDays(weeks[weeks.length - 1], 7) };
  }, [view, cursor]);
  const spans = useMemo(() => spansBetween(state, range.from, range.to, today), [state, range, today]);
  const days = useMemo(() => (view === "day" ? [range.from] : Array.from({ length: 7 }, (_, index) => addDays(range.from, index))), [view, range]);

  // The dots in the small months: the sidebar's, which follows the month being viewed, and the Year view's.
  const miniWeeks = useMemo(() => weeksOfMonth(cursor), [cursor]);
  const sidebarMarks = useMemo(() => markedDays(spansBetween(state, miniWeeks[0], addDays(miniWeeks[miniWeeks.length - 1], 7), today)), [state, miniWeeks, today]);
  const yearMarks = useMemo(() => (view === "year" ? markedDays(spans) : new Set<string>()), [view, spans]);

  const results = useMemo(() => (query.trim() ? searchEvents(state, query, today).slice(0, 8) : []), [state, query, today]);

  // ─── Going places ──────────────────────────────────────────────────────────
  const place = (anchor: DOMRect | null, height?: number) => (bodyRef.current ? placePopover(anchor, bodyRef.current.getBoundingClientRect(), height) : null);
  const goTo = (day: Date) => { setCursor(day); setSelectedDay(day); };
  const step = (direction: 1 | -1) => {
    setPopover(null);
    goTo(view === "day" ? addDays(cursor, direction) : view === "week" ? addDays(cursor, 7 * direction) : addMonths(cursor, (view === "year" ? 12 : 1) * direction));
  };
  const openDay = (day: Date) => { setPopover(null); goTo(day); setCalendarView("day"); };
  const openMonth = (month: Date) => { goTo(month); setCalendarView("month"); };

  // ─── Making and changing events ────────────────────────────────────────────
  const openEvent = (event: CalendarEvent, anchor: DOMRect) => {
    setSelectedId(event.id);
    setPopover({ kind: "event", draft: event, isNew: false, position: place(anchor) });
  };
  const createEvent = (range: { start: Date; end: Date; allDay: boolean }, anchor: DOMRect | null) => {
    const calendar = (EDITABLE_CALENDARS.find((item) => !state.hidden.includes(item.id)) ?? EDITABLE_CALENDARS[0]).id;
    const draft: CalendarEvent = {
      id: newEventId(), calendar, title: "", allDay: range.allDay,
      start: range.allDay ? dayKey(range.start) : timeKey(range.start), end: range.allDay ? dayKey(range.end) : timeKey(range.end),
    };
    setSelectedId(null);
    setPopover({ kind: "event", draft, isNew: true, position: place(anchor) });
  };
  const addEvent = (event: CalendarEvent) => {
    saveEvent(event);
    if (state.hidden.includes(event.calendar)) setCalendarShown(event.calendar, true);
    setPopover(null);
    setSelectedId(event.id);
    // Show where it went, if that's not what's on screen.
    const first = startOfDay(parseKey(event.start));
    if (first < range.from || first >= range.to) goTo(first);
    else setSelectedDay(first);
  };
  const removeEvent = (id: string) => { deleteEvent(id); setPopover(null); setSelectedId(null); };
  const openResult = (span: Span, anchor: DOMRect) => {
    setQuery("");
    goTo(span.first);
    setSelectedId(span.event.id);
    setPopover({ kind: "event", draft: span.event, isNew: false, position: place(anchor) });
  };

  // ─── Keys, and pressing elsewhere ──────────────────────────────────────────
  const keysRef = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keysRef.current = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const typing = (event.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true']");
      if (event.key === "Escape") { if (popover) setPopover(null); else if (query) setQuery(""); return; }
      if (typing) return;
      const views: Record<string, CalendarView> = { d: "day", w: "week", m: "month", y: "year" };
      if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "ArrowRight") step(1);
      else if (event.key === "t") { goTo(today); setPopover(null); }
      else if (views[event.key]) setCalendarView(views[event.key]);
      else if (event.key === "n") setPopover({ kind: "quick", position: place(null) });
      else if (event.key === "/" && !compact) { event.preventDefault(); searchRef.current?.focus(); }
      else return;
      if (event.key !== "/") event.preventDefault();
    };
  });
  useEffect(() => {
    if (!focused) return;
    const onKey = (event: KeyboardEvent) => keysRef.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focused]);

  const hasPopover = popover !== null;
  useEffect(() => {
    if (!hasPopover) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as Element).closest(".cal-popover, .cal-plus, .cal-search")) setPopover(null);
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [hasPopover]);

  const title = titleOf(view, cursor, compact);

  return (
    <>
      <WindowTitlebar className={`cal-titlebar${compact ? " is-compact" : ""}`}>
        <div className="cal-toolbar">
          <div className="cal-tools is-left">
            <button type="button" className="cal-icon-button" aria-label="Show calendars" title="Show or hide the sidebar" aria-pressed={showSidebar} disabled={width < SIDEBAR_MIN_WIDTH} onClick={() => setSidebarOpen(!sidebarOpen)}>
              <PanelLeft size={16} />
            </button>
            <button type="button" className="cal-icon-button cal-plus" aria-label="New event" title="New event" aria-expanded={popover?.kind === "quick"}
              onClick={(event) => setPopover(popover?.kind === "quick" ? null : { kind: "quick", position: place(event.currentTarget.getBoundingClientRect(), 230) })}>
              <Plus size={17} />
            </button>
            <h2 className="cal-heading"><strong>{title.strong}</strong>{title.rest && <span>{title.rest}</span>}</h2>
          </div>

          <div className="cal-segmented" role="tablist" aria-label="Calendar view">
            {VIEWS.map(({ id, label }) => (
              <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? "is-selected" : ""} onClick={() => { setPopover(null); setCalendarView(id); }}>{label}</button>
            ))}
          </div>

          <div className="cal-tools is-right">
            <div className="cal-nav">
              <button type="button" className="cal-icon-button" aria-label={`Previous ${view}`} onClick={() => step(-1)}><ChevronLeft size={16} /></button>
              <button type="button" className="cal-today" onClick={() => { goTo(today); setPopover(null); }}>Today</button>
              <button type="button" className="cal-icon-button" aria-label={`Next ${view}`} onClick={() => step(1)}><ChevronRight size={16} /></button>
            </div>
            {!compact && (
              <label className="cal-search">
                <Search size={13} aria-hidden="true" />
                <input ref={searchRef} type="search" value={query} placeholder="Search" aria-label="Search events" onChange={(event) => setQuery(event.target.value)} />
              </label>
            )}
          </div>
        </div>
      </WindowTitlebar>

      <div className="cal-body" ref={bodyRef}>
        {showSidebar && (
          <aside className="cal-sidebar" aria-label="Calendars">
            <CalendarList hidden={state.hidden} />
            <MiniMonth month={cursor} today={today} selected={selectedDay} marks={sidebarMarks} outside className="is-sidebar"
              onPick={(day) => { setPopover(null); goTo(day); }} onPrev={() => step(-1)} onNext={() => step(1)} />
          </aside>
        )}

        <div className="cal-main">
          {view === "month" && (
            <MonthView cursor={cursor} selectedDay={selectedDay} today={today} spans={spans} selectedId={selectedId} onSelectDay={setSelectedDay}
              onOpenDay={openDay} onOpenEvent={openEvent} onCreate={(day, anchor) => createEvent({ start: day, end: day, allDay: true }, anchor)} />
          )}
          {(view === "week" || view === "day") && (
            <TimeGrid key={view} days={days} spans={spans} today={today} now={now} selectedId={selectedId} onOpenDay={view === "week" ? openDay : undefined}
              onOpenEvent={openEvent} onCreate={createEvent} />
          )}
          {view === "year" && (
            <YearView year={cursor.getFullYear()} today={today} selectedDay={selectedDay} marks={yearMarks} onPickDay={openDay} onPickMonth={openMonth} />
          )}
        </div>

        {results.length > 0 && (
          <div className="cal-search-results" role="listbox" aria-label="Search results">
            {results.map((span) => (
              <button key={`${span.event.id}-${dayKey(span.first)}`} type="button" role="option" aria-selected={false} style={{ "--cal": calendarInfo(span.event.calendar).color } as CSSProperties}
                onClick={(event) => openResult(span, event.currentTarget.getBoundingClientRect())}>
                <i className="cal-dot" aria-hidden="true" />
                <span><strong>{span.event.title}</strong><small>{describeWhen(span)}</small></span>
              </button>
            ))}
          </div>
        )}
        {query.trim() && results.length === 0 && <div className="cal-search-results is-empty">No results for “{query.trim()}”.</div>}

        {popover && !popover.position && <div className="cal-scrim" aria-hidden="true" />}
        {popover?.kind === "event" && (
          <div className="cal-popover-slot" key={popover.draft.id}>
            <EventPopover draft={popover.draft} isNew={popover.isNew} position={popover.position} onSave={addEvent} onDelete={removeEvent} onClose={() => setPopover(null)} />
          </div>
        )}
        {popover?.kind === "quick" && (
          <div className="cal-popover-slot">
            <QuickAdd position={popover.position} onAdd={addEvent} onClose={() => setPopover(null)} />
          </div>
        )}
      </div>
    </>
  );
}

export default function Calendar() {
  const { mobile } = useWindow();
  return mobile ? <CalendarPhone /> : <CalendarWindow />;
}
