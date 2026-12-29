// The videos the Player app can play. Each is a file in public/videos with a poster next to it.
// The chapters were written from the video itself: each one starts where its caption appears on screen.

export interface VideoChapter {
  /** Seconds from the start, where this part begins. */
  at: number;
  title: string;
  /** What this part shows, in a sentence. Siri says it when asked about the part. */
  about: string;
  /** Other words for this part, so "jump to the spam bit" finds it. */
  keywords?: string[];
}

export interface VideoItem {
  id: string;
  /** The file's name in Finder, and the Player's title. */
  fileName: string;
  /** What the video is about. */
  title: string;
  tagline: string;
  summary: string;
  src: string;
  poster: string;
  /** Seconds. */
  duration: number;
  /** Finder shows this as the file size. */
  size: string;
  /** The project this video belongs to (an id from constants/resume.ts), and where that project lives. */
  project: string;
  url: string;
  /** Names people call this video by, so "play the clockwork intro" finds it. Everyday words like "intro" stay out. */
  keywords: string[];
  chapters: VideoChapter[];
}

export const VIDEOS: VideoItem[] = [
  {
    id: "clockwork-intro",
    fileName: "Clockwork Intro.mp4",
    title: "Clock-Work Studio",
    tagline: "Automate your job hunt.",
    summary:
      "A 75-second walkthrough of Clock-Work Studio, the workflow tool Adwaith built to automate a job hunt: build the workflow on a canvas, let it search job boards, find hiring emails and write each message from your resume, then approve every email before it sends.",
    src: "/videos/clockwork-intro.mp4",
    poster: "/videos/clockwork-intro.jpg",
    duration: 75.07,
    size: "19.7 MB",
    project: "clock-work",
    url: "https://clock-work-studio.vercel.app/",
    keywords: ["clockwork", "clock work", "clock-work", "clock work studio"],
    chapters: [
      {
        at: 0,
        title: "The job hunt, by hand",
        about: "Searching the boards, finding the recruiter's email, writing the message and attaching a resume, every single day.",
        keywords: ["by hand", "manual", "problem", "pain", "before", "start", "beginning", "every day"],
      },
      {
        at: 10,
        title: "Meet Clock-Work Studio",
        about: "The logo and the name of the tool.",
        keywords: ["logo", "name", "title card", "meet"],
      },
      {
        at: 15,
        title: "Your job hunt, as a workflow",
        about: "Drag in nodes and connect them, then run it with a click or on a schedule. No code.",
        keywords: ["workflow", "build", "nodes", "connect", "no code", "drag", "canvas editor"],
      },
      {
        at: 22,
        title: "Searches the job boards for you",
        about: "LinkedIn, Internshala, Shine, Remotive, Remote OK and Jobicy in one step, from free public listings with no API keys.",
        keywords: ["search", "job boards", "boards", "linkedin", "internshala", "shine", "remotive", "remote ok", "jobicy", "listings", "find jobs"],
      },
      {
        at: 26,
        title: "Finds each company's hiring email",
        about: "It reads the job post and the company's website, and keeps only the addresses the company publishes.",
        keywords: ["hiring email", "recruiter", "email finder", "hr email", "find email", "contact", "addresses"],
      },
      {
        at: 28,
        title: "Choose the model that writes",
        about: "Gemini, OpenAI, Anthropic, Groq, OpenRouter, Cloudflare or NVIDIA. Free tiers work.",
        keywords: ["model", "ai", "llm", "gemini", "openai", "anthropic", "groq", "openrouter", "cloudflare", "nvidia", "providers", "free tier"],
      },
      {
        at: 32,
        title: "Tell it how to write",
        about: "A prompt for each email, filled in with the job's title and company. Free Gemini models are marked Free.",
        keywords: ["prompt", "instructions", "tone", "write", "template", "variables"],
      },
      {
        at: 34,
        title: "Written from your resume",
        about: "Every draft is written from your resume. Review and edit it before anything goes out.",
        keywords: ["resume", "drafts", "draft", "cover letter", "emails written", "prepared"],
      },
      {
        at: 36,
        title: "One click, or every weekday at 9",
        about: "Run the workflow with a click, or put it on a schedule, such as every weekday morning.",
        keywords: ["run", "schedule", "scheduled", "weekday", "execute", "automatic", "cron", "daily", "gmail"],
      },
      {
        at: 46,
        title: "Nothing sends until you approve",
        about: "With an Approval step you read each draft, edit it if you like, then approve or reject it.",
        keywords: ["approve", "approval", "human in the loop", "review", "reject", "safe", "control", "send"],
      },
      {
        at: 53,
        title: "Built-in spam protection",
        about: "The campaign page, with spam protection built in.",
        keywords: ["spam", "protection", "campaign", "safety", "deliverability"],
      },
      {
        at: 55.6,
        title: "Plugs into the tools you already use",
        about: "Gmail, Sheets, Drive, Calendar, Meet, Forms, Stripe, RSS, webhooks, social posts and seven AI providers.",
        keywords: ["integrations", "plugs", "tools", "gmail", "sheets", "drive", "calendar", "meet", "forms", "stripe", "rss", "webhooks", "social"],
      },
      {
        at: 63,
        title: "One canvas for all of it",
        about: "Triggers, AI, Google, social, web and flow control. Mix them however you like.",
        keywords: ["canvas", "triggers", "flow control", "mix", "all of it"],
      },
      {
        at: 65.5,
        title: "Free to use",
        about: "It runs entirely on free tools.",
        keywords: ["free", "cost", "price", "pricing", "free tools", "tech stack"],
      },
      {
        at: 69,
        title: "Opening a few spots at a time",
        about: "Sign-ups open a few spots at a time, with a waiting list when it's full.",
        keywords: ["spots", "waiting list", "waitlist", "sign up", "signup", "access", "limited", "invite", "join"],
      },
      {
        at: 71.5,
        title: "Clock-Work Studio",
        about: "The end card: Clock-Work Studio, automate your job hunt, free to use with limited spots.",
        keywords: ["end", "ending", "outro", "end card", "last", "finish", "tagline", "website", "link"],
      },
    ],
  },
];

export const getVideo = (id: string): VideoItem | undefined => VIDEOS.find((video) => video.id === id);

/** The video that belongs to a project on the résumé, if there is one. */
export const videoForProject = (projectId: string): VideoItem | undefined => VIDEOS.find((video) => video.project === projectId);

/** The chapter playing at a moment in the video. */
export function chapterAt(video: VideoItem, seconds: number): VideoChapter {
  let found = video.chapters[0];
  for (const chapter of video.chapters) if (chapter.at <= seconds + 0.05) found = chapter;
  return found;
}

/** "1:15", or "1:02:03" for a long one. */
export function timestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}
