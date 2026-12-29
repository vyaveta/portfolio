// The Terminal app's files. Their contents come from constants/profile.ts and constants/resume.ts.

import { PROFILE, shortUrl } from "@/constants/profile";
import { companyName, EDUCATION, EXPERIENCE, LEARNING, PROJECTS, SKILLS, SUMMARY } from "@/constants/resume";

export interface TerminalFile {
  id: string;
  title: string;
  type: "folder" | "file";
  content?: string;
  children?: TerminalFile[];
}

const file = (id: string, title: string, content: string): TerminalFile => ({ id, title, type: "file", content });
const folder = (id: string, title: string, children: TerminalFile[]): TerminalFile => ({ id, title, type: "folder", children });

const skills = SKILLS.map((group) => `${group.category}: ${group.items.join(", ")}`).join("\n");
const education = EDUCATION.map((item) => `${item.course}, ${item.school} (${item.from} – ${item.to})`).join("\n");

export const terminalFilesystem: TerminalFile[] = [
  folder("about", "about", [
    file("about-me", "intro.txt", `Hi, I'm ${PROFILE.firstName}! 👋
A ${PROFILE.title} from ${PROFILE.location}.

${SUMMARY}

Currently learning ${LEARNING}.`),
    file("about-skills", "skills.txt", `Technical Skills:

${skills}`),
    file("about-contact", "contact.txt", `Contact Information:

📍 Location: ${PROFILE.location}
📧 Email: ${PROFILE.email}
📱 Phone: ${PROFILE.phone}
🌐 Website: ${shortUrl(PROFILE.website)}
🐙 GitHub: ${shortUrl(PROFILE.github)}
💼 LinkedIn: ${shortUrl(PROFILE.linkedin)}`),
  ]),
  folder("experience", "experience", EXPERIENCE.map((job) => file(`job-${job.company.toLowerCase()}`, `${job.company.toLowerCase()}.txt`, `${job.role} · ${companyName(job)}
${job.place} · ${job.from} – ${job.to}

${job.highlights.map((line) => `• ${line}`).join("\n")}`))),
  folder("projects", "projects", PROJECTS.map((project) => folder(`project-${project.id}`, project.id, [
    file(`${project.id}-description`, "description.txt", `${project.name}
${project.summary}

🔗 ${project.link}: ${project.url}`),
    file(`${project.id}-tech`, "tech-stack.txt", `Tech Stack:
${project.tech.map((tech) => `- ${tech}`).join("\n")}`),
  ]))),
  file("resume", "resume.pdf", `${PROFILE.name} - ${PROFILE.title}
${PROFILE.location}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

EXPERIENCE
${EXPERIENCE.map((job) => `• ${job.role} - ${companyName(job)} (${job.from} – ${job.to})`).join("\n")}

PROJECTS
${PROJECTS.map((project) => `• ${project.name}`).join("\n")}

SKILLS
${skills}

EDUCATION
${education}

The PDF itself: ${shortUrl(PROFILE.website)}${PROFILE.resume}`),
  file("readme", "README.md", `# ${PROFILE.firstName}'s Portfolio Terminal 🖥️

Welcome to my interactive macOS-style portfolio!

## Available Commands
- \`help\` - Show this help message
- \`ls\` - List directory contents
- \`cd <dir>\` - Change directory
- \`cat <file>\` - Display file contents
- \`pwd\` - Print working directory
- \`clear\` - Clear terminal
- \`whoami\` - Display current user
- \`neofetch\` - System information
- \`rm -rf /\` - 🤐 (try at your own risk)

## Navigation
- \`cd about\`, \`cd experience\`, \`cd projects\`
- Use \`cd ..\` to go up one level
- Use \`cd ~\` or \`cd\` to return home

## Easter Eggs
Try \`rm -rf /\` for a surprise... 🌧️`),
];
