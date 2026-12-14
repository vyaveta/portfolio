// What Siri knows about Adwaith. Everything is read from constants/profile.ts and constants/resume.ts (the same
// data the Resume window and the Terminal show), so editing those updates Siri too. Siri never makes facts up:
// when the data doesn't say, it says so.

import { PROFILE, displayPhone, shortUrl } from "@/constants/profile";
import { EDUCATION, EXPERIENCE, FOCUS, LEARNING, PROJECTS, SKILLS, SUMMARY, type ResumeProject } from "@/constants/resume";

// ─── Introduction ────────────────────────────────────────────────────────────
/** The résumé's "About me", retold in the third person ("Adwaith is a…"). */
export const introduction = () => `${PROFILE.firstName} is a ${SUMMARY.charAt(0).toLowerCase()}${SUMMARY.slice(1)}`;

export const currentlyLearning = (): string[] => (LEARNING ? [LEARNING] : []);

/** What he mostly works in. */
export const focus = () => FOCUS;

// ─── Skills ──────────────────────────────────────────────────────────────────
export type SkillGroup = { category: string; skills: string[] };

export const skillGroups = (): SkillGroup[] => SKILLS.map(({ category, items }) => ({ category, skills: items }));

export const allSkills = () => skillGroups().flatMap((group) => group.skills);

/** Ways people refer to a technology, mapped to how the skills list writes it. */
const SKILL_ALIASES: Record<string, string> = {
  react: "react", reactjs: "react", "react js": "react", nextjs: "next", "next js": "next",
  ts: "typescript", js: "javascript", node: "node", nodejs: "node", "node js": "node", nest: "nestjs", "nest js": "nestjs",
  mongo: "mongodb", postgres: "postgresql", psql: "postgresql", tailwind: "tailwind", express: "express",
  shadcn: "shadcn", payload: "payload", neon: "neon", firebase: "firebase", claude: "claude code", pwa: "pwa",
  ux: "ui/ux", "ui ux": "ui/ux", uiux: "ui/ux",
};

/**
 * Technologies people might ask about that aren't in the skills list, so "does he know Python?" gets an
 * honest no instead of a fallback.
 */
const OTHER_TECH = [
  "python", "java", "golang", "rust", "c++", "c#", "php", "ruby", "swift", "kotlin", "dart", "flutter", "vue", "angular",
  "svelte", "django", "flask", "laravel", "spring", "rails", "graphql", "redis", "mysql", "supabase", "azure", "gcp",
  "kubernetes", "k8s", "terraform", "jenkins", "figma", "webassembly", "wasm", "devops", "three.js", "threejs", "jest",
  "cypress", "sass", "bootstrap", "jquery", "electron", "solidity", "blockchain", "machine learning", "ml", "ai",
  "openai", "linux", "docker", "react native", "expo", "hono",
];

/** How to write the OTHER_TECH names in a reply. Anything not here just gets a capital letter. */
const TECH_NAMES: Record<string, string> = {
  golang: "Go", "c++": "C++", "c#": "C#", php: "PHP", mysql: "MySQL", graphql: "GraphQL", gcp: "Google Cloud",
  k8s: "Kubernetes", webassembly: "WebAssembly", wasm: "WebAssembly", devops: "DevOps", "three.js": "Three.js",
  threejs: "Three.js", jquery: "jQuery", ml: "machine learning", "machine learning": "machine learning", ai: "AI",
  openai: "OpenAI", "react native": "React Native",
};
const techName = (tech: string) => TECH_NAMES[tech] ?? tech.replace(/^\w/, (letter) => letter.toUpperCase());

/** Finds a technology mentioned in the text: in the skills list (`known`) or not. */
export type TechMatch = { name: string; known: boolean; /** Where it was found. */ source: "skills" | "projects" | "intro" | "none" };

export function findTech(text: string): TechMatch | null {
  const padded = ` ${text} `;
  // Longest names first, so "react native" isn't read as "react".
  const skills = [...allSkills()].sort((a, b) => b.length - a.length);
  // "React Native" isn't React: let the longer name win before the skills are searched.
  if (padded.includes(" react native ")) return { name: "React Native", known: false, source: "none" };
  for (const skill of skills) {
    const plain = skill.toLowerCase().replace(/\.js$/, "").replace(/\s*css$/, "");
    // "next" on its own is too common a word ("next project") to mean Next.js.
    const forms = [skill.toLowerCase(), ...(plain === "next" ? [] : [plain])].filter(Boolean);
    if (forms.some((form) => padded.includes(` ${form} `))) return { name: skill, known: true, source: "skills" };
  }
  for (const [alias, target] of Object.entries(SKILL_ALIASES)) {
    if (!padded.includes(` ${alias} `)) continue;
    const skill = allSkills().find((item) => item.toLowerCase().startsWith(target));
    if (skill) return { name: skill, known: true, source: "skills" };
  }
  // Projects mention a few more (GSAP, Razorpay…): those count as known too.
  const projectTech = PROJECTS.flatMap((project) => project.tech);
  for (const tech of projectTech) if (padded.includes(` ${tech.toLowerCase()} `)) return { name: tech, known: true, source: "projects" };
  // Anything else counts as known when his intro mentions it.
  const intro = ` ${introduction().toLowerCase().replace(/[^a-z0-9+#.]+/g, " ")} `;
  for (const tech of OTHER_TECH) if (padded.includes(` ${tech} `)) return { name: techName(tech), ...(intro.includes(` ${tech} `) ? { known: true, source: "intro" as const } : { known: false, source: "none" as const }) };
  return null;
}

// ─── Projects ────────────────────────────────────────────────────────────────
export type Project = Omit<ResumeProject, "url" | "id"> & { demo: string };

export const projects = (): Project[] => PROJECTS.map(({ url, name, summary, tech, link, keywords }) => ({ name, summary, tech, link, keywords, demo: url }));

/** The project the text is about ("the netflix one", "the payment app"), by its best keyword match. */
export function findProject(text: string): number | null {
  const padded = ` ${text} `;
  let best: { index: number; score: number } | null = null;
  projects().forEach((project, index) => {
    const score = project.keywords.filter((keyword) => padded.includes(` ${keyword} `)).length;
    if (score > 0 && (!best || score > best.score)) best = { index, score };
  });
  return (best as { index: number } | null)?.index ?? null;
}

export const describeProject = (project: Project) => `${project.name}: ${project.summary}\n\nBuilt with ${listJoin(project.tech)}.`;

// ─── Résumé ──────────────────────────────────────────────────────────────────
/** One line per job: "Software Development Engineer at ParkMate, Noida… (Oct 2023 – Jun 2026)". */
export const experience = () => EXPERIENCE.map((job) => `${job.role} at ${job.company}, ${job.place} (${job.from} – ${job.to})`);

/** What he did in the latest role, for "tell me more". */
export const experienceHighlights = () => `At ${EXPERIENCE[0].company} he:\n${EXPERIENCE[0].highlights.map((line) => `• ${line}`).join("\n")}`;

export const education = () => EDUCATION.map((item) => `${item.course} at ${item.school} (${item.from} – ${item.to})`);

// ─── Contact ─────────────────────────────────────────────────────────────────
export const contact = {
  email: PROFILE.email,
  phone: displayPhone(PROFILE.phone),
  website: shortUrl(PROFILE.website),
  github: shortUrl(PROFILE.github),
  linkedin: shortUrl(PROFILE.linkedin),
  location: PROFILE.location,
};

export const contactSummary = () =>
  `Email: ${contact.email}\nPhone: ${contact.phone}\nWebsite: ${contact.website}\nGitHub: ${contact.github}\nLinkedIn: ${contact.linkedin}`;

// ─── Helpers ─────────────────────────────────────────────────────────────────
/** ["a", "b", "c"] → "a, b and c" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
