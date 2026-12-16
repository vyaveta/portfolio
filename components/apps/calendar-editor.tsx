"use client";

// The pop-ups of the Calendar: the form for an event (or its details, for the calendars that come with the site) and
// the quick-add field that turns "Lunch tomorrow at noon" into an event. Each is placed beside what was pressed,
// or slides up from the bottom when the window is narrow (and on a phone).

import { useState, type CSSProperties } from "react";
import { AlignLeft, MapPin, Trash2, X } from "lucide-react";
import { useOpenApp } from "@/components/window-manager/window";
import {
  CALENDARS, EDITABLE_CALENDARS, calendarInfo, dayKey, daysBetween, describeWhen, newEventId, parseKey, parseQuickEvent, setCalendarShown, spanOf, timeKey,
  type CalendarEvent, type CalendarId,
} from "@/lib/calendar";

export type PopoverPosition = { left: number; top: number } | null;

/** The calendars with a tick to show or hide each: the sidebar, and a sheet on the phone. */
export function CalendarList({ hidden }: { hidden: CalendarId[] }) {
  const groups = Array.from(new Set(CALENDARS.map((calendar) => calendar.group)));
  return (
    <div className="cal-lists">
      {groups.map((group) => (
        <section key={group}>
          <h3>{group}</h3>
          {CALENDARS.filter((calendar) => calendar.group === group).map((calendar) => (
            <label key={calendar.id} className="cal-calendar" style={{ "--cal": calendar.color } as CSSProperties}>
              <input type="checkbox" checked={!hidden.includes(calendar.id)} onChange={(event) => setCalendarShown(calendar.id, event.target.checked)} />
              <span className="cal-check" aria-hidden="true" />
              {calendar.name}
            </label>
          ))}
        </section>
      ))}
    </div>
  );
}

const frame = (position: PopoverPosition, calendar: CalendarId): CSSProperties => ({ ...(position ?? {}), "--cal": calendarInfo(calendar).color }) as CSSProperties;
const minutesOf = (time: string) => { const [hour, minute] = time.split(":").map(Number); return hour * 60 + minute; };

function CalendarChips({ value, onChange }: { value: CalendarId; onChange: (id: CalendarId) => void }) {
  return (
    <div className="cal-chips" role="radiogroup" aria-label="Calendar">
      {EDITABLE_CALENDARS.map((calendar) => (
        <button key={calendar.id} type="button" role="radio" aria-checked={value === calendar.id} className={value === calendar.id ? "is-selected" : ""}
          style={{ "--cal": calendar.color } as CSSProperties} onClick={() => onChange(calendar.id)}>
          <i className="cal-dot" aria-hidden="true" />{calendar.name}
        </button>
      ))}
    </div>
  );
}

// ─── Details (Career, Holidays) ──────────────────────────────────────────────
function EventDetails({ draft, position, onClose }: { draft: CalendarEvent; position: PopoverPosition; onClose: () => void }) {
  const openApp = useOpenApp();
  const info = calendarInfo(draft.calendar);
  const career = draft.calendar === "career";
  return (
    <div className={`cal-popover${position ? "" : " is-sheet"}`} style={frame(position, draft.calendar)} role="dialog" aria-label={draft.title} data-no-drag>
      <header className="cal-pop-head">
        <i className="cal-bar" aria-hidden="true" />
        <strong>{draft.title}</strong>
        <button type="button" className="cal-pop-close" aria-label="Close" onClick={onClose}><X size={14} /></button>
      </header>
      <dl className="cal-pop-details">
        <div><dt>When</dt><dd>{describeWhen(spanOf(draft))}</dd></div>
        {draft.location && <div><dt>{career ? "Where" : "Location"}</dt><dd>{draft.location}</dd></div>}
        {draft.notes && <div><dt>{career ? "Role" : "Notes"}</dt><dd>{draft.notes}</dd></div>}
        <div><dt>Calendar</dt><dd><i className="cal-dot" aria-hidden="true" /> {info.name}</dd></div>
      </dl>
      {career && <div className="cal-pop-actions"><button type="button" className="cal-button is-primary" onClick={() => { openApp("resume"); onClose(); }}>Open Résumé</button></div>}
    </div>
  );
}

// ─── Form (Home, Work) ───────────────────────────────────────────────────────
type EventFormProps = {
  draft: CalendarEvent;
  isNew: boolean;
  position: PopoverPosition;
  onSave: (event: CalendarEvent) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
};

function EventForm({ draft, isNew, position, onSave, onDelete, onClose }: EventFormProps) {
  const [title, setTitle] = useState(draft.title);
  const [calendar, setCalendar] = useState<CalendarId>(draft.calendar);
  const [allDay, setAllDay] = useState(draft.allDay);
  const [startDay, setStartDay] = useState(draft.start.slice(0, 10));
  const [startAt, setStartAt] = useState(draft.allDay ? "09:00" : draft.start.slice(11));
  const [endDay, setEndDay] = useState(draft.end.slice(0, 10));
  const [endAt, setEndAt] = useState(draft.allDay ? "10:00" : draft.end.slice(11));
  const [location, setLocation] = useState(draft.location ?? "");
  const [notes, setNotes] = useState(draft.notes ?? "");

  // Moving the start moves the end with it, so the event keeps its length.
  const moveStart = (day: string, at: string) => {
    const before = parseKey(startDay);
    const after = parseKey(day);
    const end = parseKey(`${endDay}T${endAt || "00:00"}`);
    if (!Number.isNaN(before.getTime() + after.getTime() + end.getTime()) && at) {
      const moved = new Date(end.getFullYear(), end.getMonth(), end.getDate() + daysBetween(before, after), end.getHours(), end.getMinutes() + minutesOf(at) - minutesOf(startAt || at));
      setEndDay(dayKey(moved));
      setEndAt(timeKey(moved).slice(11));
    }
    setStartDay(day);
    setStartAt(at);
  };

  const save = () => {
    let start: string;
    let end: string;
    if (allDay) {
      start = startDay || dayKey(new Date());
      end = endDay >= start ? endDay : start;
    } else {
      let from = parseKey(`${startDay}T${startAt || "09:00"}`);
      if (Number.isNaN(from.getTime())) from = new Date();
      let to = parseKey(`${endDay || startDay}T${endAt || "10:00"}`);
      if (!(to > from)) to = new Date(from.getTime() + 3_600_000);
      start = timeKey(from);
      end = timeKey(to);
    }
    onSave({ id: draft.id, calendar, title: title.trim() || "New Event", start, end, allDay, location: location.trim() || undefined, notes: notes.trim() || undefined });
  };

  return (
    <form className={`cal-popover${position ? "" : " is-sheet"}`} style={frame(position, calendar)} role="dialog" aria-label={isNew ? "New event" : "Edit event"} data-no-drag
      onSubmit={(event) => { event.preventDefault(); save(); }}>
      <header className="cal-pop-head">
        <i className="cal-bar" aria-hidden="true" />
        <input className="cal-pop-title" value={title} placeholder="New Event" aria-label="Title" autoFocus={isNew} onChange={(event) => setTitle(event.target.value)} />
        <button type="button" className="cal-pop-close" aria-label="Close" onClick={onClose}><X size={14} /></button>
      </header>

      <div className="cal-pop-rows">
        <div className="cal-row"><span>Calendar</span><CalendarChips value={calendar} onChange={setCalendar} /></div>
        <div className="cal-row">
          <span>All-day</span>
          <button type="button" role="switch" aria-checked={allDay} aria-label="All-day" className={`cal-switch${allDay ? " is-on" : ""}`} onClick={() => setAllDay(!allDay)} />
        </div>
        <div className="cal-row">
          <span>Starts</span>
          <div className="cal-when">
            <input type="date" aria-label="Start date" value={startDay} onChange={(event) => event.target.value && moveStart(event.target.value, startAt)} />
            {!allDay && <input type="time" aria-label="Start time" value={startAt} onChange={(event) => event.target.value && moveStart(startDay, event.target.value)} />}
          </div>
        </div>
        <div className="cal-row">
          <span>Ends</span>
          <div className="cal-when">
            <input type="date" aria-label="End date" value={endDay} min={startDay} onChange={(event) => event.target.value && setEndDay(event.target.value)} />
            {!allDay && <input type="time" aria-label="End time" value={endAt} onChange={(event) => event.target.value && setEndAt(event.target.value)} />}
          </div>
        </div>
        <label className="cal-row is-field"><MapPin size={14} aria-hidden="true" /><input value={location} placeholder="Add location" aria-label="Location" onChange={(event) => setLocation(event.target.value)} /></label>
        <label className="cal-row is-field is-notes"><AlignLeft size={14} aria-hidden="true" /><textarea value={notes} placeholder="Add notes" rows={3} aria-label="Notes" onChange={(event) => setNotes(event.target.value)} /></label>
      </div>

      <div className="cal-pop-actions">
        {!isNew && <button type="button" className="cal-button is-danger" onClick={() => onDelete(draft.id)}><Trash2 size={13} aria-hidden="true" />Delete</button>}
        <span className="cal-spacer" />
        <button type="button" className="cal-button" onClick={onClose}>Cancel</button>
        <button type="submit" className="cal-button is-primary">{isNew ? "Add" : "Save"}</button>
      </div>
    </form>
  );
}

/** What opens when an event is pressed or a new one is made. */
export function EventPopover(props: EventFormProps) {
  return calendarInfo(props.draft.calendar).editable ? <EventForm {...props} /> : <EventDetails draft={props.draft} position={props.position} onClose={props.onClose} />;
}

// ─── Quick add ───────────────────────────────────────────────────────────────
/** The "+" in the toolbar: type what and when, and see how it was understood before pressing Return. */
export function QuickAdd({ position, onAdd, onClose }: { position: PopoverPosition; onAdd: (event: CalendarEvent) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [calendar, setCalendar] = useState<CalendarId>("home");
  const [opened] = useState(() => new Date());
  const parsed = parseQuickEvent(text, opened);
  const build = (id: string): CalendarEvent => ({
    id, calendar, title: parsed.title, allDay: parsed.allDay,
    start: parsed.allDay ? dayKey(parsed.start) : timeKey(parsed.start), end: parsed.allDay ? dayKey(parsed.end) : timeKey(parsed.end),
  });
  const event = build("preview");

  return (
    <form className={`cal-popover is-quick${position ? "" : " is-sheet"}`} style={frame(position, calendar)} role="dialog" aria-label="New event" data-no-drag
      onSubmit={(submit) => { submit.preventDefault(); if (text.trim()) onAdd(build(newEventId())); }}>
      <input className="cal-quick-input" value={text} autoFocus placeholder="New event: “Lunch with Sam tomorrow at noon”" aria-label="New event" onChange={(change) => setText(change.target.value)} />
      {text.trim() ? (
        <div className="cal-quick-preview">
          <i className="cal-bar" aria-hidden="true" />
          <div><strong>{parsed.title}</strong><span>{describeWhen(spanOf(event))}{parsed.dated ? "" : " (no day or time given)"}</span></div>
        </div>
      ) : (
        <p className="cal-quick-hint">Say when it is: “Dentist friday 4pm”, “Standup 9-9:30”, “Dec 25 family dinner”.</p>
      )}
      <div className="cal-pop-actions">
        <CalendarChips value={calendar} onChange={setCalendar} />
        <span className="cal-spacer" />
        <button type="button" className="cal-button" onClick={onClose}>Cancel</button>
        <button type="submit" className="cal-button is-primary" disabled={!text.trim()}>Add</button>
      </div>
    </form>
  );
}
