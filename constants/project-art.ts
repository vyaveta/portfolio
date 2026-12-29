// How each project on the résumé looks in the App Store, Spotlight and the Gallery: an icon of its own, the kind of app
// it is, and screenshots where there are some. Keyed by the project's id in constants/resume.ts. A project without an
// entry gets a plain icon.

import type { ComponentType } from "react";
import { AppWindowMac, Binary, GraduationCap, Hammer, MessagesSquare, ShoppingBag, Store, Workflow, type LucideProps } from "lucide-react";

export type ProjectShot = {
  src: string;
  /** What it shows. */
  caption: string;
  /** Where it comes in the project's video (constants/videos.ts), in seconds. */
  at: number;
};

export type ProjectArt = {
  icon: ComponentType<LucideProps>;
  /** The icon's gradient, top to bottom. */
  from: string;
  to: string;
  category: string;
  /** The project's real logo, in place of the glyph and gradient. */
  image?: string;
  /** More than the résumé's one line has room for. */
  about?: string;
  /** Its title card, for the front page of the App Store. */
  poster?: string;
  shots?: ProjectShot[];
};

const CLOCKWORK = "/projects/clock-work-studio";

const ART: Record<string, ProjectArt> = {
  portfolio: { icon: AppWindowMac, from: "#5ac8fa", to: "#3a5bff", category: "Design" },
  "clock-work": {
    icon: Workflow, from: "#1c2a10", to: "#0c1206", category: "Productivity",
    image: `${CLOCKWORK}/icon.png`,
    about:
      "Live as Clock-Work Studio, an n8n-style platform that runs workflows as background jobs. Its video shows one that automates a job hunt: " +
      "build it on a canvas, let it search the job boards, find hiring emails and write each message from your résumé, then approve every email before it sends.",
    poster: `${CLOCKWORK}/title.jpg`,
    // Frames from the intro video.
    shots: [
      { src: `${CLOCKWORK}/workflow.jpg`, caption: "Your job hunt, as a workflow", at: 15 },
      { src: `${CLOCKWORK}/jobs.jpg`, caption: "Searches the job boards for you", at: 22 },
      { src: `${CLOCKWORK}/drafts.jpg`, caption: "Written from your résumé", at: 34 },
      { src: `${CLOCKWORK}/approval.jpg`, caption: "Nothing sends until you approve", at: 46 },
      { src: `${CLOCKWORK}/tools.jpg`, caption: "Plugs into the tools you already use", at: 55.6 },
    ],
  },
  "iteration-zero": { icon: GraduationCap, from: "#b388ff", to: "#5e35b1", category: "Education" },
  "crystal-stores": { icon: Store, from: "#64a8ff", to: "#1456d8", category: "Business" },
  "reo-ai": { icon: MessagesSquare, from: "#5ee7b0", to: "#0b9e6b", category: "Productivity" },
  "data-structures": { icon: Binary, from: "#4b5563", to: "#111827", category: "Developer Tools" },
  ecommerce: { icon: ShoppingBag, from: "#ffb74d", to: "#f57c00", category: "Shopping" },
};

const PLAIN: ProjectArt = { icon: Hammer, from: "#a1a1aa", to: "#52525b", category: "Developer Tools" };

export const projectArt = (id: string): ProjectArt => ART[id] ?? PLAIN;
