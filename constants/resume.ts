// What's on Adwaith's résumé (public/files/resume.pdf), in one place. The Resume window, Finder's Projects
// folder, the Terminal, Notes, System Settings and Siri all read from here: update it when the PDF changes.

export const SUMMARY =
  "Full-stack developer with 3+ years of hands-on experience, including an internship, building web apps end to end with React.js, Next.js, Node.js and TypeScript, using PostgreSQL and MongoDB. " +
  "At blyp (formerly ParkMate), built a parking management system from scratch, improved server performance by 60% and helped raise app downloads by 300%. " +
  "Mentored interns. Also built Clock Work, a workflow automation platform where people approve AI steps.";

/** The short list of what he mostly works in. */
export const FOCUS = ["React", "Next.js", "TypeScript", "Node.js"];

export const SKILLS = [
  { category: "Languages", items: ["JavaScript", "TypeScript", "SQL", "HTML", "CSS"] },
  { category: "Frontend", items: ["React.js", "Next.js", "Redux", "Redux Toolkit", "Zustand", "TanStack Query", "Tailwind CSS", "Shadcn UI"] },
  { category: "Backend", items: ["Node.js", "Express.js", "NestJS", "Payload CMS", "tRPC", "REST APIs", "WebSockets", "Socket.IO", "Webhooks", "Inngest", "JWT", "OAuth", "Stripe", "Razorpay", "OpenAI API", "Claude API", "Gemini API"] },
  { category: "Database", items: ["PostgreSQL", "MongoDB", "MySQL", "Redis", "Prisma", "Mongoose", "Firebase"] },
  { category: "Hosting", items: ["AWS", "Vercel", "Netlify"] },
  { category: "Tools", items: ["Claude Code", "Docker", "Git", "Sentry", "Postman", "Figma", "PWA Development", "UAT"] },
];

export const EXPERIENCE = [
  {
    role: "Software Development Engineer",
    company: "blyp",
    /** What the company was called before: it's still the name many people know. */
    formerly: "ParkMate",
    place: "Noida, Uttar Pradesh",
    from: "Oct 2023",
    to: "Jun 2026",
    highlights: [
      "Designed and built the APIs and dashboard for a POS-enabled parking management system from scratch using Payload CMS and custom route handlers, improving operational efficiency by 60%.",
      "Improved server performance by 60% by archiving 5.7M documents and optimizing queries, working with the Business Development team to identify which data to keep.",
      "Modernized legacy applications into core business products, contributing to a 300% increase in downloads.",
      "Mentored a team of interns on technical skills and business context, preparing them to build critical features.",
      "Automated parking rate changes with cron jobs, removing manual database updates and the errors they caused.",
      "Developed and maintained the dashboards for all company products, streamlining daily operations.",
      "Redesigned the ParkMate web app as an installable PWA, adding ad promotions for 2 partner companies.",
      "Contributed to 17 projects using TypeScript, Next.js, React.js, Node.js, Payload CMS, Redux and shadcn/ui.",
    ],
  },
  {
    role: "MERN Stack Intern",
    company: "Brototype",
    place: "Kochi, Kerala",
    from: "Jun 2022",
    to: "Sep 2023",
    highlights: [
      "Created 20+ UI components and 4 REST APIs with TypeScript, Next.js, React.js and Node.js.",
      "Built and deployed an e-commerce platform from scratch in 3 months.",
      "Developed and optimized 4+ full-stack applications using MongoDB, Express.js, React.js and Node.js.",
      "Presented projects and took part in technical workshops at least 4 times a week.",
    ],
  },
];

/** "blyp (formerly ParkMate)", for where a company is introduced. */
export const companyName = (job: (typeof EXPERIENCE)[number]) => (job.formerly ? `${job.company} (formerly ${job.formerly})` : job.company);

export type ResumeProject = {
  id: string;
  name: string;
  summary: string;
  tech: string[];
  url: string;
  /** What the link is, used to label it. */
  link: "Live Site" | "GitHub" | "LinkedIn Post";
  /** Words that name this project when someone asks Siri about it. */
  keywords: string[];
};

/** The strongest first: every list on the site keeps this order. */
export const PROJECTS: ResumeProject[] = [
  {
    id: "clock-work",
    name: "Clock Work",
    summary: "A workflow automation platform where people approve AI steps, with 40+ node types.",
    tech: ["Next.js", "React.js", "TypeScript", "Node.js", "tRPC", "PostgreSQL", "Prisma", "Inngest", "Tailwind CSS", "Claude Code"],
    url: "https://clock-work-studio.vercel.app/",
    link: "Live Site",
    // It's branded Clock-Work Studio (see constants/videos.ts). "clock" alone isn't a keyword: "open Clock" must still open the app.
    keywords: ["n8n", "automation", "clockwork", "clock work", "clock-work", "clock work studio", "job hunt"],
  },
  {
    id: "crystal-stores",
    name: "Crystal Stores",
    summary: "An admin dashboard for running several online stores, each with its own products, orders and REST API.",
    tech: ["Next.js", "TypeScript", "Prisma", "MySQL", "Stripe"],
    url: "https://github.com/vyaveta/crystal-stores-admin",
    link: "GitHub",
    // Not "stores": it's one typo from "store", and "open the App Store" must still open the app.
    keywords: ["crystal", "crystal stores", "multi store"],
  },
  {
    id: "reo-ai",
    name: "Reo AI",
    summary: "A RAG chatbot that answers questions about any web page, with streaming replies.",
    tech: ["Next.js", "React.js", "TypeScript", "RAG", "Llama 3", "Redis"],
    url: "https://github.com/vyaveta/reo-ai",
    link: "GitHub",
    keywords: ["reo", "reo ai"],
  },
  {
    id: "ecommerce",
    name: "E-commerce Platform",
    summary: "An online store with cart, coupons, OTP login, Razorpay payments and an admin panel with sales reports.",
    tech: ["Node.js", "Express.js", "MongoDB", "Handlebars", "Razorpay"],
    url: "https://www.linkedin.com/posts/adwaith-vinod-a601a6244_mongodb-nodejs-hbs-activity-6993502067659018240-eG8C",
    link: "LinkedIn Post",
    keywords: ["ecommerce", "e-commerce", "commerce"],
  },
  {
    id: "iteration-zero",
    name: "Iteration-Zero",
    summary: "“Learn Anything”: a learning platform covering 50+ technologies.",
    tech: ["Next.js 15", "TypeScript", "Firebase", "Magic UI", "Shadcn UI", "Tailwind CSS"],
    url: "https://iteration-zero-info.vercel.app/",
    link: "Live Site",
    keywords: ["iteration"],
  },
  {
    id: "portfolio",
    name: "Portfolio Website",
    summary: "This site: a macOS desktop on laptops and an iPhone on phones.",
    tech: ["Next.js", "TypeScript", "Tailwind CSS", "GSAP", "Claude Code"],
    url: "https://adwaith-kalabham.vercel.app/",
    link: "Live Site",
    keywords: ["portfolio website"],
  },
  {
    id: "data-structures",
    name: "Data Structures and Algorithms",
    summary: "Data structures and algorithms written in TypeScript.",
    tech: ["TypeScript", "ts-node"],
    url: "https://github.com/vyaveta/Data-Structure-And-Algorithms",
    link: "GitHub",
    keywords: ["dsa", "data structures", "algorithms"],
  },
];

export const EDUCATION = [
  { school: "Manipal University Jaipur (online)", course: "Bachelor of Computer Applications (BCA)", from: "Mar 2026", to: "Present" },
  { school: "HarvardX (online)", course: "CS50: Introduction to Computer Science", from: "Jan 2026", to: "Present" },
];

/** What he's studying right now. */
export const LEARNING = "computer science, through an online BCA at Manipal University Jaipur and HarvardX's CS50";
