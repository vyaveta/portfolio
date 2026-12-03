// Text tools for Siri's brain: cleaning up what was typed or said, forgiving typos, and pulling out
// numbers, durations and times ("an hour and a half", "half past 7", "7:30pm", "in 20 minutes").

// ─── Cleaning up ─────────────────────────────────────────────────────────────
const CONTRACTIONS: [RegExp, string][] = [
  [/\bwhat'?s\b/g, "what is"], [/\bwho'?s\b/g, "who is"], [/\bwhere'?s\b/g, "where is"], [/\bhow'?s\b/g, "how is"],
  [/\bthat'?s\b/g, "that is"], [/\bit'?s\b/g, "it is"], [/\bhe'?s\b/g, "he is"], [/\bi'?m\b/g, "i am"],
  [/\bcan'?t\b/g, "can not"], [/\bwon'?t\b/g, "will not"], [/\bdon'?t\b/g, "do not"], [/\bdoesn'?t\b/g, "does not"],
  [/\bisn'?t\b/g, "is not"], [/(\w)'re\b/g, "$1 are"], [/(\w)'ll\b/g, "$1 will"], [/(\w)'ve\b/g, "$1 have"], [/(\w)'d\b/g, "$1 would"],
];

/** Chat shorthand and common slips, so "wat r ur skils" still reads as a question about skills. */
const SHORTHAND: Record<string, string> = {
  u: "you", ur: "your", r: "are", pls: "please", plz: "please", thx: "thanks", ty: "thanks", wat: "what", wht: "what",
  whats: "what is", hes: "he is", im: "i am", abt: "about", tmrw: "tomorrow", tmr: "tomorrow", mins: "minutes",
  min: "minute", secs: "seconds", sec: "second", hrs: "hours", hr: "hour", info: "information", gonna: "going to",
  wanna: "want to", lemme: "let me", gimme: "give me", cv: "resume", "résumé": "resume", ok: "okay",
};

/** Lower-case, apostrophes and shorthand expanded, punctuation dropped (but not in numbers, times or sums). */
export function normalize(input: string): string {
  let text = input.toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"');
  for (const [pattern, replacement] of CONTRACTIONS) text = text.replace(pattern, replacement);
  text = text
    .replace(/[?!,;"]/g, " ")
    .replace(/(?<!\d)\.|\.(?!\d)/g, " ") // keep 2.5 and 7.30, drop sentence full stops
    .replace(/'/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.split(" ").map((word) => SHORTHAND[word] ?? word).join(" ");
}

// ─── Fuzzy matching ──────────────────────────────────────────────────────────
/** Edit distance between two words (insertions, deletions, substitutions, swaps). */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/**
 * Close enough to count as the same word: one slip in 5–7 letters, two in longer words. Shorter words must
 * match exactly, or "lock" would match "clock" and "more" would match "mode".
 */
export function sameWord(typed: string, word: string): boolean {
  if (typed === word) return true;
  if (word.length < 5 || typed.length < 4) return false;
  return distance(typed, word) <= (word.length >= 8 ? 2 : 1);
}

// ─── Numbers ─────────────────────────────────────────────────────────────────
const UNITS: Record<string, number> = {
  zero: 0, one: 1, a: 1, an: 1, two: 2, couple: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** "twenty five" → "25", "a hundred" → "100", so the rest of the brain only deals with digits. */
export function wordsToDigits(text: string): string {
  const words = text.split(" ");
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    let value: number | null = null;
    let used = 1;
    if (word in TENS) {
      value = TENS[word];
      const next = words[i + 1];
      if (next && next in UNITS && UNITS[next] > 0 && UNITS[next] < 10 && next !== "a" && next !== "an") { value += UNITS[next]; used = 2; }
    } else if (word in UNITS && !["a", "an", "couple", "few"].includes(word)) {
      value = UNITS[word];
    } else if ((word === "a" || word === "an" || word === "one") && words[i + 1] === "hundred") {
      value = 100; used = 2;
    }
    if (value !== null && words[i + used] === "hundred") { value *= 100; used++; }
    if (value !== null) { out.push(String(value)); i += used - 1; } else out.push(word);
  }
  return out.join(" ");
}

/** First whole or decimal number in the text, or null. */
export function firstNumber(text: string): number | null {
  const match = text.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

// ─── Durations ───────────────────────────────────────────────────────────────
const UNIT_MS: [RegExp, number][] = [
  [/^(h|hours?)$/, 3_600_000],
  [/^(m|minutes?)$/, 60_000],
  [/^(s|seconds?)$/, 1000],
];

/**
 * A length of time in milliseconds: "10 minutes", "1h 30m", "an hour and a half", "half an hour",
 * "90 seconds", "a couple of minutes". Null when the text has none.
 */
export function parseDuration(text: string): number | null {
  let t = ` ${text} `
    .replace(/ half an? hour /g, " 30 minutes ")
    .replace(/ (an?|1) hour and a half /g, " 90 minutes ")
    .replace(/ (\d+) and a half (hours?|minutes?) /g, (_, n, unit) => ` ${n}.5 ${unit} `)
    .replace(/ quarter of an? hour /g, " 15 minutes ")
    .replace(/ an? (couple|few) of /g, (_, word) => ` ${word === "couple" ? 2 : 3} `)
    .replace(/ an? (hour|minute|second) /g, " 1 $1 ")
    .replace(/(\d)(h|m|s|hrs?|mins?|secs?)\b/g, "$1 $2");
  t = t.replace(/\b(\d+(?:\.\d+)?) ?(hrs?|mins?|secs?)\b/g, (_, n, unit) => `${n} ${unit.startsWith("h") ? "hours" : unit.startsWith("m") ? "minutes" : "seconds"}`);
  let total = 0;
  let found = false;
  for (const match of t.matchAll(/(\d+(?:\.\d+)?) (\w+)/g)) {
    const unit = UNIT_MS.find(([pattern]) => pattern.test(match[2]));
    if (unit) { total += Number(match[1]) * unit[1]; found = true; }
  }
  return found && total > 0 ? Math.round(total) : null;
}

/** 5_400_000 → "1 hour 30 minutes" */
export function describeDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const parts: [number, string][] = [[Math.floor(total / 3600), "hour"], [Math.floor(total / 60) % 60, "minute"], [total % 60, "second"]];
  return parts.filter(([value]) => value > 0).map(([value, unit]) => `${value} ${unit}${value === 1 ? "" : "s"}`).join(" ") || "0 seconds";
}

// ─── Clock times ─────────────────────────────────────────────────────────────
export type ClockTime = { hour: number; minute: number };

/**
 * A time of day: "7am", "7:30 pm", "19:45", "noon", "midnight", "half past 7", "quarter to 8",
 * "at 6" (the next 6 o'clock), "in 20 minutes" (from now). Null when the text has none.
 */
export function parseClockTime(text: string, now = new Date()): ClockTime | null {
  const t = ` ${text} `;
  if (/ (at )?noon /.test(t)) return { hour: 12, minute: 0 };
  if (/ (at )?midnight /.test(t)) return { hour: 0, minute: 0 };

  const relative = t.match(/ in (.+)$/);
  if (relative) {
    const ms = parseDuration(relative[1]);
    if (ms) { const at = new Date(now.getTime() + ms); return { hour: at.getHours(), minute: at.getMinutes() }; }
  }

  const meridiem = (hour: number, suffix?: string) => {
    if (!suffix) return hour;
    const pm = /^p/.test(suffix);
    if (hour === 12) return pm ? 12 : 0;
    return pm ? hour + 12 : hour;
  };
  // Without am/pm, "at 6" means whichever 6 o'clock comes next.
  const nextOccurrence = (hour: number, minute: number): number => {
    if (hour > 12 || hour === 0) return hour;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const morning = (hour % 12) * 60 + minute;
    if (morning > nowMinutes) return hour % 12;
    if (morning + 720 > nowMinutes) return (hour % 12) + 12;
    return hour % 12;
  };

  const phrase = t.match(/ (half|quarter) (past|to) (\d{1,2}) ?(am|pm|a m|p m)? /);
  if (phrase) {
    const base = Number(phrase[3]);
    const offset = phrase[1] === "half" ? 30 : 15;
    let hour = phrase[2] === "past" ? base : base - 1;
    const minute = phrase[2] === "past" ? offset : 60 - offset;
    if (hour === 0 && phrase[2] === "to") hour = 12;
    const suffix = phrase[4]?.replace(" ", "");
    return { hour: suffix ? meridiem(hour, suffix) : nextOccurrence(hour, minute), minute };
  }

  const exact = t.match(/ (\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a m|p m|o ?clock)? /g);
  for (const candidate of exact ?? []) {
    const match = candidate.match(/(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a m|p m|o ?clock)?/)!;
    const hour = Number(match[1]);
    const minute = match[2] ? Number(match[2]) : 0;
    const suffix = match[3]?.replace(" ", "");
    // A bare number only counts as a time after "at"/"for" or with am/pm, ":mm" or "o'clock".
    const anchored = suffix || match[2] || new RegExp(` (at|for|by|to) ${match[0]}`).test(t);
    if (!anchored || hour > 23 || minute > 59) continue;
    if (suffix && /^[ap]/.test(suffix)) { if (hour > 12) continue; return { hour: meridiem(hour, suffix), minute }; }
    return { hour: nextOccurrence(hour, minute), minute };
  }
  return null;
}

// ─── Repeat days ─────────────────────────────────────────────────────────────
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Days an alarm repeats on: "every day", "weekdays", "on mondays and fridays". Empty for a one-off. */
export function parseRepeatDays(text: string): number[] {
  if (/\b(every ?day|daily)\b/.test(text)) return [0, 1, 2, 3, 4, 5, 6];
  if (/\b(weekdays|work ?days|every weekday)\b/.test(text)) return [1, 2, 3, 4, 5];
  if (/\b(weekends?|every weekend)\b/.test(text)) return [0, 6];
  if (!/\b(every|each|on)\b/.test(text) && !/\b\w+days\b/.test(text)) return [];
  return DAYS.flatMap((day, index) => (new RegExp(`\\b${day.slice(0, 3)}(${day.slice(3)})?s?\\b`).test(text) ? [index] : []));
}
