"use client";

import { useClock } from "@/components/widgets/use-clock";
import { addDays, dayKey, markedDays, spansBetween, useCalendarState } from "@/lib/calendar";

/** This month, small. With `onOpen` it opens the Calendar app when pressed, and a dot under a day means something's on. */
export default function CalendarWidget({ compact = false, onOpen }: { compact?: boolean; onOpen?: () => void }) {
  const today = useClock();
  const state = useCalendarState();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const start = new Date(today.getFullYear(), today.getMonth(), 1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
  const marks = markedDays(spansBetween(state, start, addDays(days[41], 1), today));
  const month = today.toLocaleDateString(undefined, { month: "long" });
  return (
    <section className={`widget-card calendar-widget${compact ? " compact" : ""}`} aria-label={`${month} calendar`}>
      <strong className="calendar-month">{month}</strong>
      <div className="calendar-grid calendar-weekdays">{"SMTWTFS".split("").map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div>
      <div className="calendar-grid calendar-days">
        {days.map((day, index) => {
          const isToday = day.toDateString() === today.toDateString();
          const classes = [day.getMonth() === today.getMonth() ? "in-month" : "out-month", isToday && "today", marks.has(dayKey(day)) && "has-event"];
          return <span key={`${day.toISOString()}-${index}`} className={classes.filter(Boolean).join(" ")}>{day.getDate()}</span>;
        })}
      </div>
      {onOpen && <button type="button" className="widget-open" onClick={onOpen} aria-label={`Open Calendar, ${month}`} />}
    </section>
  );
}
