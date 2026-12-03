// Lists the audio files in public/tunes/, so a new file dropped there shows up in the Clock app's sound
// list with no code change. Reading the folder makes this handler run per request, not at build time.

import { readdir } from "node:fs/promises";
import path from "node:path";

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|oga|webm|flac)$/i;

/** "rise_and-shine.mp3" → "Rise And Shine" */
const titleFromFile = (file: string) =>
  file
    .replace(AUDIO, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

export async function GET() {
  let files: string[] = [];
  try {
    files = await readdir(path.join(process.cwd(), "public", "tunes"));
  } catch {
    // No tunes folder: only the built-in sounds are offered.
  }
  const tunes = files
    .filter((file) => AUDIO.test(file))
    .sort((a, b) => a.localeCompare(b))
    .map((file) => ({ id: `file:${file}`, name: titleFromFile(file), src: `/tunes/${encodeURIComponent(file)}` }));
  return Response.json({ tunes });
}
