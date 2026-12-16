// Time zones for Siri: world clocks ("what time is it in Tokyo?") and the time where Adwaith is.

import { CITIES } from "@/lib/clock";
import { sameWord } from "./text";
import type { Query } from "./types";

export const now = () => new Date();
export const timeText = (date: Date) => date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

// ─── Cities for world time ───────────────────────────────────────────────────
const ZONE_ALIASES: Record<string, string> = {
  india: "Asia/Kolkata", kerala: "Asia/Kolkata", kochi: "Asia/Kolkata", cochin: "Asia/Kolkata", bangalore: "Asia/Kolkata",
  bengaluru: "Asia/Kolkata", mumbai: "Asia/Kolkata", delhi: "Asia/Kolkata", chennai: "Asia/Kolkata", hyderabad: "Asia/Kolkata",
  usa: "America/New_York", "new york": "America/New_York", nyc: "America/New_York", "united states": "America/New_York",
  california: "America/Los_Angeles", "san francisco": "America/Los_Angeles", "los angeles": "America/Los_Angeles",
  "silicon valley": "America/Los_Angeles", seattle: "America/Los_Angeles", cupertino: "America/Los_Angeles",
  uk: "Europe/London", england: "Europe/London", london: "Europe/London", "united kingdom": "Europe/London",
  japan: "Asia/Tokyo", tokyo: "Asia/Tokyo", germany: "Europe/Berlin", berlin: "Europe/Berlin", france: "Europe/Paris",
  paris: "Europe/Paris", uae: "Asia/Dubai", dubai: "Asia/Dubai", australia: "Australia/Sydney", sydney: "Australia/Sydney",
  singapore: "Asia/Singapore", canada: "America/Toronto", toronto: "America/Toronto", brazil: "America/Sao_Paulo",
  "sao paulo": "America/Sao_Paulo", "new zealand": "Pacific/Auckland", auckland: "Pacific/Auckland", china: "Asia/Shanghai",
  beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", korea: "Asia/Seoul", seoul: "Asia/Seoul", "hong kong": "Asia/Hong_Kong",
  chicago: "America/Chicago", texas: "America/Chicago", russia: "Europe/Moscow", moscow: "Europe/Moscow", italy: "Europe/Rome",
  rome: "Europe/Rome", spain: "Europe/Madrid", madrid: "Europe/Madrid", netherlands: "Europe/Amsterdam", amsterdam: "Europe/Amsterdam",
  qatar: "Asia/Qatar", doha: "Asia/Qatar", "saudi arabia": "Asia/Riyadh", riyadh: "Asia/Riyadh", indonesia: "Asia/Jakarta",
  jakarta: "Asia/Jakarta", philippines: "Asia/Manila", manila: "Asia/Manila", pakistan: "Asia/Karachi", "sri lanka": "Asia/Colombo",
  nepal: "Asia/Kathmandu", bangladesh: "Asia/Dhaka", egypt: "Africa/Cairo", nigeria: "Africa/Lagos", kenya: "Africa/Nairobi",
  "south africa": "Africa/Johannesburg", mexico: "America/Mexico_City", argentina: "America/Argentina/Buenos_Aires",
};

export function findZone(q: Query): { zone: string; name: string } | null {
  const text = ` ${q.text} `;
  const entries = Object.entries(ZONE_ALIASES).sort(([a], [b]) => b.length - a.length);
  for (const [alias, zone] of entries) {
    if (text.includes(` ${alias} `)) return { zone, name: alias.replace(/\b\w/g, (letter) => letter.toUpperCase()).replace(/^(Usa|Uk|Uae|Nyc)$/, (word) => word.toUpperCase()) };
  }
  for (const city of CITIES) if (q.words.some((word) => sameWord(word, city.name.toLowerCase()))) return { zone: city.zone, name: city.name };
  return null;
}

/** The time zone of a place such as "Kochi, India", if Siri knows it. */
export function zoneOf(place: string): string | null {
  const text = ` ${place.toLowerCase().replace(/[^a-z ]+/g, " ")} `;
  const entries = Object.entries(ZONE_ALIASES).sort(([a], [b]) => b.length - a.length);
  return entries.find(([alias]) => text.includes(` ${alias} `))?.[1] ?? null;
}

export function timeIn(zone: string) {
  const at = now();
  const there = new Date(at.toLocaleString("en-US", { timeZone: zone }));
  const here = new Date(at.toLocaleString("en-US"));
  const diff = Math.round((there.getTime() - here.getTime()) / 60_000);
  const dayDiff = Math.round((new Date(there).setHours(0, 0, 0, 0) - new Date(here).setHours(0, 0, 0, 0)) / 86_400_000);
  const hours = Math.floor(Math.abs(diff) / 60);
  const minutes = Math.abs(diff) % 60;
  const gap = [hours && `${hours} hour${hours === 1 ? "" : "s"}`, minutes && `${minutes} minutes`].filter(Boolean).join(" ");
  const relation = diff === 0 ? "the same as your time" : `${gap} ${diff > 0 ? "ahead of" : "behind"} you`;
  const day = dayDiff > 0 ? " tomorrow" : dayDiff < 0 ? " yesterday" : "";
  const zoneName = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "long" }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value ?? zone;
  return { time: timeText(there), day, relation, hour: there.getHours(), zoneName };
}
