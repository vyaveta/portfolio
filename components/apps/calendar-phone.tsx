"use client";

// Calendar on the iPhone: the month with a dot under each day that has something on, and under it the day's agenda.
// Events open as a sheet from the bottom. The same data and pop-ups as the laptop's (see Calendar.tsx).

import { useMemo, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { WindowTitlebar } from "@/components/window-manager/window";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { CalendarList, EventPopover } from "@/components/apps/calendar-editor";
import { MiniMonth, shortTime, useNow } from "@/components/apps/calendar-views";
import {
  EDITABLE_CALENDARS, addDays, addMonths, agendaOn, calendarInfo, dayKey, deleteEvent, markedDays, newEventId, parseKey, saveEvent, setCalendarShown, spansBetween, startOfDay, timeKey,
  useCalendarState, weeksOfMonth, type CalendarEvent,
} from "@/lib/calendar";

type Sheet = { kind: "event"; draft: CalendarEvent; isNew: boolean } | { kind: "calendars" };

export default function CalendarPhone() {
  const state = useCalendarState();
  const now = useNow();
  const todayKey = dayKey(now);
  const today = useMemo(() => parseKey(todayKey), [todayKey]);
  const [cursor, setCursor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  usePhoneBack(sheet !== null, () => setSheet(null), BACK_LEVEL.page);

  const weeks = useMemo(() => weeksOfMonth(cursor), [cursor]);
  const marks = useMemo(() => markedDays(spansBetween(state, weeks[0], addDays(weeks[weeks.length - 1], 7), today)), [state, weeks, today]);
  const agenda = useMemo(() => agendaOn(selected, state, today), [selected, state, today]);

  const move = (direction: 1 | -1) => {
    const next = addMonths(cursor, direction);
    setCursor(next);
    setSelected(next);
  };
  const goToday = () => { setCursor(today); setSelected(today); };
  const create = () => {
    // Like iOS: the next whole hour for today, nine in the morning for another day.
    const base = startOfDay(selected);
    const from = base.getTime() === today.getTime() ? new Date(base.getFullYear(), base.getMonth(), base.getDate(), Math.min(23, now.getHours() + 1)) : new Date(base.getFullYear(), base.getMonth(), base.getDate(), 9);
    const to = new Date(from.getTime() + 3_600_000);
    const calendar = (EDITABLE_CALENDARS.find((item) => !state.hidden.includes(item.id)) ?? EDITABLE_CALENDARS[0]).id;
    setSheet({ kind: "event", isNew: true, draft: { id: newEventId(), calendar, title: "", start: timeKey(from), end: timeKey(to), allDay: false } });
  };
  const save = (event: CalendarEvent) => {
    saveEvent(event);
    if (state.hidden.includes(event.calendar)) setCalendarShown(event.calendar, true);
    const first = startOfDay(parseKey(event.start));
    setSelected(first);
    if (first.getMonth() !== cursor.getMonth() || first.getFullYear() !== cursor.getFullYear()) setCursor(first);
    setSheet(null);
  };

  return (
    <>
      <WindowTitlebar className="cal-phone-bar">
        <div className="cal-phone-top">
          <h2 className="cal-heading"><strong>{cursor.toLocaleDateString(undefined, { month: "long" })}</strong><span>{cursor.getFullYear()}</span></h2>
          <div className="cal-phone-actions">
            <button type="button" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={22} /></button>
            <button type="button" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={22} /></button>
            <button type="button" aria-label="New event" onClick={create}><Plus size={24} /></button>
          </div>
        </div>
      </WindowTitlebar>

      <div className="cal-phone">
        <MiniMonth className="is-phone" month={cursor} today={today} selected={selected} marks={marks} outside onPick={(day) => {
          setSelected(day);
          if (day.getMonth() !== cursor.getMonth()) setCursor(day);
        }} />

        <section className="cal-agenda" aria-label="Agenda">
          <h3>{selected.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>
          {agenda.length === 0 && <p className="cal-agenda-empty">No Events</p>}
          {agenda.map((span) => (
            <button key={`${span.event.id}-${dayKey(span.first)}`} type="button" className="cal-agenda-row" style={{ "--cal": calendarInfo(span.event.calendar).color } as CSSProperties}
              onClick={() => setSheet({ kind: "event", draft: span.event, isNew: false })}>
              <span className="cal-agenda-time">
                {span.event.allDay ? "all-day" : <>{shortTime(span.from)}<small>{shortTime(span.to)}</small></>}
              </span>
              <i className="cal-bar" aria-hidden="true" />
              <span className="cal-agenda-what"><strong>{span.event.title}</strong>{span.event.location && <small>{span.event.location}</small>}</span>
            </button>
          ))}
        </section>
      </div>

      <div className="cal-phone-tabbar">
        <button type="button" onClick={goToday}>Today</button>
        <button type="button" onClick={() => setSheet({ kind: "calendars" })}>Calendars</button>
      </div>

      {sheet && <div className="cal-scrim" aria-hidden="true" onClick={() => setSheet(null)} />}
      {sheet?.kind === "event" && (
        <div className="cal-popover-slot" key={sheet.draft.id}>
          <EventPopover draft={sheet.draft} isNew={sheet.isNew} position={null} onSave={save} onClose={() => setSheet(null)}
            onDelete={(id) => { deleteEvent(id); setSheet(null); }} />
        </div>
      )}
      {sheet?.kind === "calendars" && (
        <div className="cal-popover-slot">
          <div className="cal-popover is-sheet is-calendars" role="dialog" aria-label="Calendars" data-no-drag>
            <header className="cal-pop-head">
              <strong>Calendars</strong>
              <button type="button" className="cal-pop-close" aria-label="Close" onClick={() => setSheet(null)}><X size={16} /></button>
            </header>
            <CalendarList hidden={state.hidden} />
          </div>
        </div>
      )}
    </>
  );
}
