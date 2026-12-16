"use client";

// The Calendar's views: Month, Week and Day (one grid of hours), Year, and the small month in the sidebar. They only
// draw, and report what was pressed; Calendar.tsx decides what that means. The data and layout maths are in lib/calendar.ts.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays, calendarInfo, dayKey, hourLabel, isAllDayRow, layoutBars, layoutDay, sameDay, timeLabel, weeksOfMonth,
  type Bar, type CalendarEvent, type Span,
} from "@/lib/calendar";

// Sunday first, in the visitor's language (the first of January 2023 was a Sunday).
const WEEKDAYS = Array.from({ length: 7 }, (_, index) => new Date(2023, 0, 1 + index).toLocaleDateString(undefined, { weekday: "short" }));
const INITIALS = Array.from({ length: 7 }, (_, index) => new Date(2023, 0, 1 + index).toLocaleDateString(undefined, { weekday: "narrow" }));

/** "9 AM", "9:30 AM". */
export const shortTime = (date: Date) => date.toLocaleTimeString(undefined, date.getMinutes() ? { hour: "numeric", minute: "2-digit" } : { hour: "numeric" });
const fullDay = (date: Date) => date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const color = (event: CalendarEvent) => ({ "--cal": calendarInfo(event.calendar).color }) as CSSProperties;

/** The time, refreshed every half minute: for "today" and the line marking now. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** What the views tell Calendar.tsx. A rectangle says where on screen it happened, for the popover to sit beside. */
export type EventHandlers = {
  selectedId: string | null;
  onOpenEvent: (event: CalendarEvent, anchor: DOMRect) => void;
};

// ─── Mini month ──────────────────────────────────────────────────────────────
type MiniMonthProps = {
  month: Date;
  today: Date;
  selected?: Date;
  /** Days (as dayKey) to put a dot under. */
  marks?: Set<string>;
  onPick: (day: Date) => void;
  /** Make the month's name a button (Year view), or put arrows beside it (the sidebar). */
  onTitle?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  /** Show the days of the months either side. */
  outside?: boolean;
  className?: string;
};

export function MiniMonth({ month, today, selected, marks, onPick, onTitle, onPrev, onNext, outside = false, className = "" }: MiniMonthProps) {
  const weeks = useMemo(() => weeksOfMonth(month), [month]);
  const name = month.toLocaleDateString(undefined, { month: "long" });
  return (
    <div className={`cal-mini ${className}`}>
      <div className="cal-mini-head">
        {onTitle
          ? <button type="button" className="cal-mini-title is-button" onClick={onTitle}>{name}</button>
          : <strong className="cal-mini-title">{name} <span>{month.getFullYear()}</span></strong>}
        {onPrev && <button type="button" className="cal-mini-nav" aria-label="Previous month" onClick={onPrev}><ChevronLeft size={14} /></button>}
        {onNext && <button type="button" className="cal-mini-nav" aria-label="Next month" onClick={onNext}><ChevronRight size={14} /></button>}
      </div>
      <div className="cal-mini-grid">
        {INITIALS.map((initial, index) => <span key={index} className="cal-mini-weekday" aria-hidden="true">{initial}</span>)}
        {weeks.flatMap((start) => Array.from({ length: 7 }, (_, index) => addDays(start, index))).map((day) => {
          const inMonth = day.getMonth() === month.getMonth();
          if (!inMonth && !outside) return <span key={dayKey(day)} />;
          const classes = ["cal-mini-day", !inMonth && "is-outside", sameDay(day, today) && "is-today", selected && sameDay(day, selected) && "is-selected", marks?.has(dayKey(day)) && "has-events"];
          return (
            <button key={dayKey(day)} type="button" className={classes.filter(Boolean).join(" ")} aria-label={fullDay(day)} aria-current={sameDay(day, today) ? "date" : undefined} onClick={() => onPick(day)}>
              {day.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Month ───────────────────────────────────────────────────────────────────
const HEAD_HEIGHT = 26;
const LINE_HEIGHT = 19;

type MonthViewProps = EventHandlers & {
  /** Any day in the month. */
  cursor: Date;
  selectedDay: Date;
  today: Date;
  /** What's happening in the weeks shown. */
  spans: Span[];
  onSelectDay: (day: Date) => void;
  /** To the Day view, from a "3 more" link. */
  onOpenDay: (day: Date) => void;
  /** An empty day was double-pressed: make an event there. */
  onCreate: (day: Date, anchor: DOMRect) => void;
};

function MonthEvent({ bar, selected, onOpenEvent }: { bar: Bar; selected: boolean; onOpenEvent: EventHandlers["onOpenEvent"] }) {
  const { span } = bar;
  const asBar = span.bar;
  const classes = ["cal-event", asBar ? "is-bar" : "is-line", selected && "is-selected", asBar && !bar.opensHere && "is-cont-left", asBar && !bar.closesHere && "is-cont-right"];
  return (
    <button
      type="button"
      className={classes.filter(Boolean).join(" ")}
      style={{ ...color(span.event), gridColumn: `${bar.col + 1} / span ${bar.cols}`, gridRow: bar.lane + 2 }}
      onClick={(event) => { event.stopPropagation(); onOpenEvent(span.event, event.currentTarget.getBoundingClientRect()); }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {!asBar && <i className="cal-dot" aria-hidden="true" />}
      {!asBar && <span className="cal-at">{shortTime(span.from)}</span>}
      <span className="cal-title">{span.event.title}</span>
    </button>
  );
}

type MonthWeekProps = EventHandlers & Pick<MonthViewProps, "cursor" | "selectedDay" | "today" | "spans" | "onSelectDay" | "onOpenDay" | "onCreate"> & { start: Date; capacity: number };

function MonthWeek({ start, capacity, cursor, selectedDay, today, spans, selectedId, onSelectDay, onOpenDay, onOpenEvent, onCreate }: MonthWeekProps) {
  const { bars, lanes } = useMemo(() => layoutBars(spans, start, 7, () => true), [spans, start]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(start, index)), [start]);
  // Too many for the room: the last line of each day becomes "N more", and whatever was on it or below goes behind it.
  const crowded = lanes > capacity;
  const shown = crowded ? Math.max(0, capacity - 1) : lanes;
  const hidden = days.map((_, column) => bars.filter((bar) => bar.lane >= shown && column >= bar.col && column < bar.col + bar.cols).length);
  return (
    <div className="cal-week" style={{ gridTemplateRows: `${HEAD_HEIGHT}px repeat(${Math.max(1, shown + (crowded ? 1 : 0))}, ${LINE_HEIGHT}px)` }}>
      {days.map((day, column) => (
        <div
          key={dayKey(day)}
          className={`cal-day${day.getMonth() === cursor.getMonth() ? "" : " is-outside"}${sameDay(day, selectedDay) ? " is-selected" : ""}`}
          style={{ left: `${(column * 100) / 7}%` }}
          onClick={() => onSelectDay(day)}
          onDoubleClick={(event) => onCreate(day, new DOMRect(event.clientX, event.clientY, 1, 1))}
        />
      ))}
      {days.map((day, column) => (
        <span key={dayKey(day)} className={`cal-daynum-cell${day.getMonth() === cursor.getMonth() ? "" : " is-outside"}`} style={{ gridColumn: column + 1, gridRow: 1 }}>
          <span className={`cal-daynum${sameDay(day, today) ? " is-today" : ""}`}>
            {day.getDate() === 1 ? day.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : day.getDate()}
          </span>
        </span>
      ))}
      {bars.filter((bar) => bar.lane < shown).map((bar) => (
        <MonthEvent key={`${bar.span.event.id}-${bar.col}`} bar={bar} selected={bar.span.event.id === selectedId} onOpenEvent={onOpenEvent} />
      ))}
      {crowded && days.map((day, column) => hidden[column] > 0 && (
        <button key={dayKey(day)} type="button" className="cal-more" style={{ gridColumn: column + 1, gridRow: shown + 2 }} onClick={(event) => { event.stopPropagation(); onOpenDay(day); }}>
          {hidden[column]} more
        </button>
      ))}
    </div>
  );
}

export function MonthView({ cursor, selectedDay, today, spans, selectedId, onSelectDay, onOpenDay, onOpenEvent, onCreate }: MonthViewProps) {
  const weeks = useMemo(() => weeksOfMonth(cursor), [cursor]);
  const gridRef = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(4);

  // How many lines of events fit in a day, which depends on how tall the window is.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => setCapacity(Math.max(1, Math.floor((grid.clientHeight / weeks.length - HEAD_HEIGHT - 3) / LINE_HEIGHT)));
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [weeks.length]);

  return (
    <div className="cal-month">
      <div className="cal-weekdays" aria-hidden="true">{WEEKDAYS.map((name) => <span key={name}>{name}</span>)}</div>
      <div className="cal-month-grid" ref={gridRef}>
        {weeks.map((start) => (
          <MonthWeek key={dayKey(start)} start={start} capacity={capacity} cursor={cursor} selectedDay={selectedDay} today={today} spans={spans}
            selectedId={selectedId} onSelectDay={onSelectDay} onOpenDay={onOpenDay} onOpenEvent={onOpenEvent} onCreate={onCreate} />
        ))}
      </div>
    </div>
  );
}

// ─── Week and Day ────────────────────────────────────────────────────────────
export const HOUR_HEIGHT = 48;
const SNAP = 15;
const HOURS = Array.from({ length: 23 }, (_, index) => index + 1);
const atMinute = (day: Date, minutes: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);

type Drag = { day: Date; anchor: number; from: number; to: number };

type TimeGridProps = EventHandlers & {
  /** One day (the Day view) or seven (the Week). */
  days: Date[];
  spans: Span[];
  today: Date;
  now: Date;
  /** A day's name was pressed (the Week view): go to its Day. */
  onOpenDay?: (day: Date) => void;
  /** A stretch of time was dragged out, or a spot double-pressed. */
  onCreate: (range: { start: Date; end: Date; allDay: boolean }, anchor: DOMRect) => void;
};

export function TimeGrid({ days, spans, today, now, selectedId, onOpenDay, onOpenEvent, onCreate }: TimeGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const count = days.length;
  const allDay = useMemo(() => layoutBars(spans, days[0], count, isAllDayRow), [spans, days, count]);

  // Open on the working day: around now if today is showing, else from 6 in the morning. (This view remounts when it changes between Day and Week.)
  const [initialScroll] = useState(() => {
    const showsToday = days.some((day) => sameDay(day, today));
    return Math.max(0, ((showsToday ? now.getHours() + now.getMinutes() / 60 : 8) - 2) * HOUR_HEIGHT);
  });
  useLayoutEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = initialScroll; }, [initialScroll]);

  const minuteAt = (event: ReactMouseEvent<HTMLElement>, snap: number) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.min(24 * 60 - snap, Math.max(0, Math.floor((((event.clientY - rect.top) / HOUR_HEIGHT) * 60) / snap) * snap));
  };
  const overEvent = (event: { target: EventTarget }) => (event.target as HTMLElement).closest(".cal-event") !== null;

  const begin = (event: ReactPointerEvent<HTMLElement>, day: Date) => {
    if (event.button !== 0 || overEvent(event)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = minuteAt(event, SNAP);
    setDrag({ day, anchor: at, from: at, to: at + SNAP });
  };
  const move = (event: ReactPointerEvent<HTMLElement>) => {
    if (!drag) return;
    const at = minuteAt(event, SNAP);
    const from = Math.min(drag.anchor, at);
    const to = Math.max(drag.anchor, at) + SNAP;
    if (from !== drag.from || to !== drag.to) setDrag({ ...drag, from, to });
  };
  const finish = (event: ReactPointerEvent<HTMLElement>) => {
    if (!drag) return;
    const dragged = drag;
    setDrag(null);
    // A press without a drag does nothing: it's the start of a double press.
    if (event.type === "pointerup" && dragged.to - dragged.from > SNAP) {
      onCreate({ start: atMinute(dragged.day, dragged.from), end: atMinute(dragged.day, dragged.to), allDay: false }, new DOMRect(event.clientX, event.clientY, 1, 1));
    }
  };
  const quickCreate = (event: ReactMouseEvent<HTMLElement>, day: Date) => {
    if (overEvent(event)) return;
    const from = Math.min(23 * 60, minuteAt(event, 30));
    onCreate({ start: atMinute(day, from), end: atMinute(day, from + 60), allDay: false }, new DOMRect(event.clientX, event.clientY, 1, 1));
  };

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return (
    <div className="cal-time" ref={scrollRef}>
      <div className="cal-time-head">
        <div className="cal-time-gutter" />
        <div className="cal-time-days" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
          {days.map((day) => {
            const label = (
              <>
                <span className="cal-head-name">{day.toLocaleDateString(undefined, { weekday: "short" })}</span>
                <span className={`cal-head-num${sameDay(day, today) ? " is-today" : ""}`}>{day.getDate()}</span>
              </>
            );
            return onOpenDay
              ? <button key={dayKey(day)} type="button" className="cal-head-day" aria-label={fullDay(day)} onClick={() => onOpenDay(day)}>{label}</button>
              : <div key={dayKey(day)} className="cal-head-day">{label}</div>;
          })}
        </div>
        <div className="cal-time-gutter cal-allday-label"><span>all-day</span></div>
        <div className="cal-allday" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.max(1, allDay.lanes)}, ${LINE_HEIGHT + 1}px)` }}>
          {allDay.bars.map((bar) => (
            <button
              key={`${bar.span.event.id}-${bar.col}`}
              type="button"
              className={`cal-event is-bar${bar.span.event.id === selectedId ? " is-selected" : ""}${bar.opensHere ? "" : " is-cont-left"}${bar.closesHere ? "" : " is-cont-right"}`}
              style={{ ...color(bar.span.event), gridColumn: `${bar.col + 1} / span ${bar.cols}`, gridRow: bar.lane + 1 }}
              onClick={(event) => onOpenEvent(bar.span.event, event.currentTarget.getBoundingClientRect())}
            >
              <span className="cal-title">{bar.span.event.title}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="cal-time-body" style={{ height: 24 * HOUR_HEIGHT }}>
        <div className="cal-time-gutter">
          {HOURS.map((hour) => <span key={hour} className="cal-hour" style={{ top: hour * HOUR_HEIGHT }}>{hourLabel(hour)}</span>)}
        </div>
        <div className="cal-time-cols" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
          {days.map((day) => {
            const placed = layoutDay(spans, day);
            const preview = drag && sameDay(drag.day, day) ? drag : null;
            return (
              <div
                key={dayKey(day)}
                className={`cal-time-col${sameDay(day, today) ? " is-today" : ""}`}
                onPointerDown={(event) => begin(event, day)}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={finish}
                onDoubleClick={(event) => quickCreate(event, day)}
              >
                {placed.map((item) => {
                  const height = ((item.to - item.from) / 60) * HOUR_HEIGHT;
                  const { event } = item.span;
                  return (
                    <button
                      key={event.id}
                      type="button"
                      className={`cal-event is-block${event.id === selectedId ? " is-selected" : ""}`}
                      style={{
                        ...color(event), top: (item.from / 60) * HOUR_HEIGHT, height: height - 1,
                        left: `${(item.column / item.columns) * 100}%`, width: `calc(${100 / item.columns}% - 2px)`,
                      }}
                      onClick={(click) => onOpenEvent(event, click.currentTarget.getBoundingClientRect())}
                    >
                      <span className="cal-title">{event.title}</span>
                      {height >= 34 && <span className="cal-at">{timeLabel(item.span.from)} – {timeLabel(item.span.to)}</span>}
                      {height >= 52 && event.location && <span className="cal-loc">{event.location}</span>}
                    </button>
                  );
                })}
                {preview && (
                  <div className="cal-drag" style={{ top: (preview.from / 60) * HOUR_HEIGHT, height: ((preview.to - preview.from) / 60) * HOUR_HEIGHT }}>
                    {timeLabel(atMinute(day, preview.from))} – {timeLabel(atMinute(day, preview.to))}
                  </div>
                )}
                {sameDay(day, today) && <div className="cal-now" style={{ top: (nowMinutes / 60) * HOUR_HEIGHT }} aria-hidden="true" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Year ────────────────────────────────────────────────────────────────────
export function YearView({ year, today, selectedDay, marks, onPickDay, onPickMonth }: {
  year: number;
  today: Date;
  selectedDay: Date;
  marks: Set<string>;
  onPickDay: (day: Date) => void;
  onPickMonth: (month: Date) => void;
}) {
  return (
    <div className="cal-year">
      {Array.from({ length: 12 }, (_, month) => {
        const first = new Date(year, month, 1);
        return <MiniMonth key={month} month={first} today={today} selected={selectedDay} marks={marks} onPick={onPickDay} onTitle={() => onPickMonth(first)} />;
      })}
    </div>
  );
}
