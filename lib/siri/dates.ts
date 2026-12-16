// Dates on the résumé are written "Oct 2023", or "Present" when something is still going. These helpers turn
// them into lengths of time and "6 months ago", measured from `now`, so Siri's answers stay right as the
// months go by instead of repeating whatever was true when the résumé was written.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export type YearMonth = { year: number; month: number };

/** "Oct 2023" → { year: 2023, month: 9 }. Null for "Present" or anything else that isn't a month and a year. */
export function parseMonth(text: string): YearMonth | null {
  const match = text.trim().toLowerCase().match(/^([a-z]{3})[a-z]*\.?\s+(\d{4})$/);
  const month = match ? MONTHS.indexOf(match[1]) : -1;
  return match && month >= 0 ? { year: Number(match[2]), month } : null;
}

export const isPresent = (text: string) => /^(present|now|current|ongoing|today)$/i.test(text.trim());

/** Months since year 0, so two dates can be subtracted. */
const count = ({ year, month }: YearMonth) => year * 12 + month;
const thisMonth = (now: Date): YearMonth => ({ year: now.getFullYear(), month: now.getMonth() });

/**
 * The months a stretch covers. A finished one counts both of its end months, the way a résumé does
 * (Oct 2023 – Jun 2026 is 33 months); one that's still going counts the months so far.
 */
export function monthsBetween(from: string, to: string, now = new Date()): number {
  const start = parseMonth(from);
  if (!start) return 0;
  const end = parseMonth(to);
  if (end) return Math.max(0, count(end) - count(start) + 1);
  return isPresent(to) ? Math.max(0, count(thisMonth(now)) - count(start)) : 0;
}

/** Months covered by several stretches together, counting a month once even if two of them overlap. */
export function totalMonths(stretches: { from: string; to: string }[], now = new Date()): number {
  const covered = new Set<number>();
  for (const { from, to } of stretches) {
    const start = parseMonth(from);
    if (!start) continue;
    const end = parseMonth(to) ?? (isPresent(to) ? thisMonth(now) : null);
    if (!end) continue;
    for (let month = count(start); month <= count(end); month++) covered.add(month);
  }
  return covered.size;
}

/** 33 → "2 years 9 months", 12 → "1 year", 0 → "less than a month". */
export function describeMonths(months: number): string {
  if (months < 1) return "less than a month";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const plural = (value: number, unit: string) => `${value} ${unit}${value === 1 ? "" : "s"}`;
  return [years && plural(years, "year"), rest && plural(rest, "month")].filter(Boolean).join(" ");
}

/** Whole months from the end of `date` until now: 0 for this month, 6 for a role that ended in June, seen in December. */
export function monthsSince(date: string, now = new Date()): number | null {
  const month = parseMonth(date);
  return month ? count(thisMonth(now)) - count(month) : null;
}

/** 0 → "this month", 1 → "last month", 6 → "6 months ago", 14 → "1 year 2 months ago". */
export function describeAgo(months: number): string {
  if (months <= 0) return "this month";
  if (months === 1) return "last month";
  return `${describeMonths(months)} ago`;
}

/** Has this stretch finished? "Present" hasn't; a month in the past has. */
export function hasEnded(to: string, now = new Date()): boolean {
  const end = parseMonth(to);
  return end ? count(end) < count(thisMonth(now)) : false;
}
