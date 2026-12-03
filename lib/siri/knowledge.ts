// What Siri knows about Adwaith. Everything is read from the portfolio's own data (the files the Terminal
// app shows, and constants/profile.ts), so editing those updates Siri too. Siri never makes facts up:
// when the data doesn't say, it says so.

import { terminalFilesystem, type TerminalFile } from "@/constants/terminal";
import { PROFILE, displayPhone, shortUrl } from "@/constants/profile";

function findFile(files: TerminalFile[], id: string): TerminalFile | undefined {
  for (const file of files) {
    if (file.id === id) return file;
    const found = file.children && findFile(file.children, id);
    if (found) return found;
  }
}

const fileText = (id: string) => findFile(terminalFilesystem, id)?.content?.trim() ?? "";
const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

// ─── Introduction ────────────────────────────────────────────────────────────
/** intro.txt is written in the first person; Siri retells it ("Adwaith is a…"). */
export function introduction(): string {
  const [, headline = "", ...rest] = lines(fileText("about-me"));
  const description = headline.replace(/^an?\s+/i, (article) => article.toLowerCase());
  return [`Adwaith is ${description}`, ...rest.filter((line) => !/^currently exploring/i.test(line))]
    .map((line) => line.replace(/^Passionate about/i, "He's passionate about"))
    .join("\n\n");
}

/** "Rust, WebAssembly, and DevOps" from "Currently exploring: …", or null. */
export function currentlyLearning(): string[] {
  const line = lines(fileText("about-me")).find((item) => /^currently exploring/i.test(item));
  return line ? line.replace(/^currently exploring:\s*/i, "").replace(/\.$/, "").split(/,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean) : [];
}

// ─── Skills ──────────────────────────────────────────────────────────────────
export type SkillGroup = { category: string; skills: string[] };

export function skillGroups(): SkillGroup[] {
  return lines(fileText("about-skills"))
    .filter((line) => line.includes(":") && !/^technical skills/i.test(line))
    .map((line) => {
      const [category, list] = line.split(/:\s*/);
      return { category, skills: list.split(/,\s*/).filter(Boolean) };
    });
}

export const allSkills = () => skillGroups().flatMap((group) => group.skills);

/** Ways people refer to a technology, mapped to how the skills list writes it. */
const SKILL_ALIASES: Record<string, string> = {
  react: "react", reactjs: "react", "react js": "react", nextjs: "next", "next js": "next",
  ts: "typescript", js: "javascript", node: "node", nodejs: "node", "node js": "node", nest: "nestjs",
  mongo: "mongodb", postgres: "postgresql", psql: "postgresql", tailwind: "tailwind", rn: "react native",
  "react-native": "react native", expo: "expo", docker: "docker", git: "git", github: "github", vercel: "vercel",
  gsap: "gsap", express: "express", hono: "hono",
};

/**
 * Technologies people might ask about that aren't in the skills list, so "does he know Python?" gets an
 * honest no instead of a fallback.
 */
const OTHER_TECH = [
  "python", "java", "golang", "rust", "c++", "c#", "php", "ruby", "swift", "kotlin", "dart", "flutter", "vue", "angular",
  "svelte", "django", "flask", "laravel", "spring", "rails", "graphql", "redis", "mysql", "sql", "firebase", "supabase",
  "aws", "azure", "gcp", "kubernetes", "k8s", "terraform", "jenkins", "figma", "webassembly", "wasm", "devops", "three.js",
  "threejs", "redux", "jest", "cypress", "prisma", "sass", "bootstrap", "jquery", "electron", "solidity", "blockchain",
  "machine learning", "ml", "ai", "openai", "linux", "html", "css", "javascript",
];

/** How to write the OTHER_TECH names in a reply. Anything not here just gets a capital letter. */
const TECH_NAMES: Record<string, string> = {
  golang: "Go", "c++": "C++", "c#": "C#", php: "PHP", sql: "SQL", mysql: "MySQL", graphql: "GraphQL", aws: "AWS",
  gcp: "Google Cloud", k8s: "Kubernetes", webassembly: "WebAssembly", wasm: "WebAssembly", devops: "DevOps",
  "three.js": "Three.js", threejs: "Three.js", jquery: "jQuery", ml: "machine learning", "machine learning": "machine learning",
  ai: "AI", openai: "OpenAI", html: "HTML", css: "CSS", javascript: "JavaScript",
};
const techName = (tech: string) => TECH_NAMES[tech] ?? tech.replace(/^\w/, (letter) => letter.toUpperCase());

/** Finds a technology mentioned in the text: in the skills list (`known`) or not. */
export type TechMatch = { name: string; known: boolean; /** Where it was found. */ source: "skills" | "projects" | "intro" | "none" };

export function findTech(text: string): TechMatch | null {
  const padded = ` ${text} `;
  // Longest names first, so "react native" isn't read as "react".
  const skills = [...allSkills()].sort((a, b) => b.length - a.length);
  for (const skill of skills) {
    const plain = skill.toLowerCase().replace(/\.js$/, "").replace(/\s*css$/, "");
    // "next" on its own is too common a word ("next project") to mean Next.js.
    const forms = [skill.toLowerCase(), ...(plain === "next" ? [] : [plain])];
    if (forms.some((form) => padded.includes(` ${form} `))) return { name: skill, known: true, source: "skills" };
  }
  for (const [alias, target] of Object.entries(SKILL_ALIASES)) {
    if (!padded.includes(` ${alias} `)) continue;
    const skill = allSkills().find((item) => item.toLowerCase().startsWith(target));
    if (skill) return { name: skill, known: true, source: "skills" };
  }
  // Projects and the intro mention a few more (TypeScript, OpenAI…): those count as known too.
  const projectTech = projects().flatMap((project) => project.tech);
  for (const tech of projectTech) if (padded.includes(` ${tech.toLowerCase()} `)) return { name: tech, known: true, source: "projects" };
  // Anything else counts as known when his intro mentions it (it says he specialises in JavaScript).
  const intro = ` ${introduction().toLowerCase().replace(/[^a-z0-9+#.]+/g, " ")} `;
  for (const tech of OTHER_TECH) if (padded.includes(` ${tech} `)) return { name: techName(tech), ...(intro.includes(` ${tech} `) ? { known: true, source: "intro" as const } : { known: false, source: "none" as const }) };
  return null;
}

// ─── Projects ────────────────────────────────────────────────────────────────
export type Project = { name: string; summary: string; details: string; tech: string[]; demo?: string; keywords: string[] };

export function projects(): Project[] {
  const folder = terminalFilesystem.find((file) => file.id === "projects");
  return (folder?.children ?? []).map((project) => {
    const description = project.children?.find((file) => file.title === "description.txt")?.content ?? "";
    const techText = project.children?.find((file) => file.title === "tech-stack.txt")?.content ?? "";
    const [name = project.title, summary = "", ...rest] = lines(description);
    const demo = description.match(/https?:\/\/\S+/)?.[0];
    const tech = lines(techText).filter((line) => line.startsWith("-")).map((line) => line.replace(/^-\s*/, "").replace(/\s+\d+$/, ""));
    const details = rest.filter((line) => !line.includes("http")).join(" ");
    // Words that identify the project: its name and folder name ("nike", "resume", "food").
    const keywords = [...new Set(`${name} ${project.title}`.toLowerCase().split(/[\s-]+/).filter((word) => word.length > 2 && !["app", "the", "website"].includes(word)))];
    return { name, summary, details, tech, demo, keywords };
  });
}

/** The project the text is about ("the nike one", "ai resume analyzer"), by its best keyword match. */
export function findProject(text: string): number | null {
  const words = text.split(" ");
  let best: { index: number; score: number } | null = null;
  projects().forEach((project, index) => {
    const score = project.keywords.filter((keyword) => words.includes(keyword)).length;
    if (score > 0 && (!best || score > best.score)) best = { index, score };
  });
  return (best as { index: number } | null)?.index ?? null;
}

export function describeProject(project: Project): string {
  const parts = [`${project.name}: ${project.summary}`];
  if (project.details) parts.push(project.details);
  if (project.tech.length) parts.push(`Built with ${listJoin(project.tech)}.`);
  return parts.join("\n\n");
}

// ─── Résumé ──────────────────────────────────────────────────────────────────
function resumeSection(title: string): string[] {
  const all = lines(fileText("resume"));
  const start = all.findIndex((line) => line.toUpperCase() === title);
  if (start < 0) return [];
  const end = all.findIndex((line, index) => index > start && /^[A-Z][A-Z ]+$/.test(line));
  return all.slice(start + 1, end < 0 ? undefined : end);
}

/** "Full Stack Developer - JavaScript Mastery (2023-Present)" lines, with their detail lines joined on. */
export function experience(): string[] {
  const items: string[] = [];
  for (const line of resumeSection("EXPERIENCE")) {
    if (line.startsWith("•")) items.push(line.replace(/^•\s*/, ""));
    else if (items.length) items[items.length - 1] += `. ${line}`;
  }
  return items;
}

export const education = () => resumeSection("EDUCATION");

// ─── Contact ─────────────────────────────────────────────────────────────────
export const contact = {
  email: PROFILE.email,
  phone: displayPhone(PROFILE.phone),
  github: shortUrl(PROFILE.github),
  linkedin: shortUrl(PROFILE.linkedin),
};

export const contactSummary = () =>
  `Email: ${contact.email}\nPhone: ${contact.phone}\nGitHub: ${contact.github}\nLinkedIn: ${contact.linkedin}`;

// ─── Helpers ─────────────────────────────────────────────────────────────────
/** ["a", "b", "c"] → "a, b and c" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
