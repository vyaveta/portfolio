// What's on Adwaith's résumé (public/files/resume.pdf), in one place. The Resume window, Finder's Projects
// folder, the Terminal, Notes, System Settings and Siri all read from here: update it when the PDF changes.

export const SUMMARY =
  "Dynamic Full-Stack Developer with 3+ years of hands-on experience in building scalable web applications. " +
  "Proven expertise in building scalable API solutions, optimizing server performance, and developing UI for multiple products. " +
  "Boosted server speed by 60% through strategic data optimization and collaboration with business teams. " +
  "Skilled in implementing new technologies to drive innovation and enhance user experiences.";

/** The short list of what he mostly works in. */
export const FOCUS = ["React", "Next.js", "TypeScript", "Node.js"];

export const SKILLS = [
  { category: "Languages", items: ["HTML", "CSS", "JavaScript", "TypeScript", "SQL"] },
  { category: "Frontend", items: ["React.js", "Next.js", "Vite", "Redux", "Zustand", "Shadcn UI", "Magic UI", "Tailwind CSS", "tRPC"] },
  { category: "Backend", items: ["Node.js", "Express.js", "Payload CMS", "NestJS", "Sanity"] },
  { category: "Database", items: ["MongoDB", "Firebase Database", "Mongoose", "Prisma", "PostgreSQL", "Neon DB"] },
  { category: "Hosting", items: ["AWS", "Netlify", "Vercel"] },
  { category: "Tools", items: ["Design Patterns", "UI/UX", "PWA Development", "UAT", "Postman", "Claude Code"] },
];

export const EXPERIENCE = [
  {
    role: "Software Development Engineer",
    company: "ParkMate",
    place: "Noida, Uttar Pradesh",
    from: "Oct 2023",
    to: "Jun 2026",
    highlights: [
      "Developed and managed dashboards for all company products, streamlining operations and business workflows across the organization.",
      "Planned and developed APIs and a dashboard from scratch for POS-enabled parking management systems, integrating Payload CMS through custom route handling and improving operational efficiency by 60%.",
      "Automated parking rate adjustments with cron jobs and database updates, eliminating manual updates and reducing human error to 0%.",
      "Worked on 17 projects using TypeScript, Next.js, React.js, Node.js, Payload CMS, Shadcn UI and Redux.",
      "Boosted server performance by 60% by archiving 5.7M documents, after identifying essential data with the Business Development team.",
      "Updated obsolete applications with legacy codebases, increasing downloads by 300% and turning them into the business's MVP.",
      "Revamped the ParkMate web app's UI, including ads for two partner companies, and converted it into an installable PWA.",
      "Mentored a team of interns, raising their ability to develop critical features by 40%.",
    ],
  },
  {
    role: "MERN Stack Intern",
    company: "Brototype",
    place: "Kochi, Kerala",
    from: "Jun 2022",
    to: "Sep 2023",
    highlights: [
      "Built and deployed an e-commerce platform from scratch in 3 months.",
      "Built and optimized 4+ full-stack applications with the MERN stack.",
      "Took part in workshops at least four times a week and presented project work.",
      "Architected 20+ UI components and 4 RESTful APIs with TypeScript, Next.js, React.js and Node.",
    ],
  },
];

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

export const PROJECTS: ResumeProject[] = [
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
    id: "n8n-clone",
    name: "N8N Clone",
    summary: "AI workflow automation, built as a clone of n8n.",
    tech: ["React", "Next.js", "Next Auth", "TypeScript", "Tailwind CSS", "tRPC", "Pusher", "Web Scraping", "Claude Code"],
    url: "https://clock-work-studio.vercel.app/",
    link: "Live Site",
    // It's branded Clock-Work Studio (see constants/videos.ts). "clock" alone isn't a keyword: "open Clock" must still open the app.
    keywords: ["n8n", "automation", "clockwork", "clock work", "clock-work", "clock work studio", "job hunt"],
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
    id: "netflix-clone",
    name: "Netflix Clone",
    summary: "A Netflix-style app with titles from TMDB and a YouTube player.",
    tech: ["React", "JavaScript", "TMDB API", "YouTube Player"],
    url: "https://qwwerty.netlify.app/",
    link: "Live Site",
    keywords: ["netflix"],
  },
  {
    id: "facebook-clone",
    name: "Facebook Clone",
    summary: "A Facebook-style social app with a TypeScript backend and JWT sign-in.",
    tech: ["React.js", "Node.js", "TypeScript", "react-formik", "Redux", "redux-persist", "JWT", "CSS Modules"],
    url: "https://github.com/vyaveta/crystal-fb-backend-typescript",
    link: "GitHub",
    keywords: ["facebook", "fb"],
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
  {
    id: "ecommerce",
    name: "E-commerce Platform",
    summary: "An online store built from scratch, with Razorpay payments.",
    tech: ["Node.js", "Express.js", "Handlebars", "JavaScript", "AJAX", "bcrypt", "Razorpay"],
    url: "https://www.linkedin.com/posts/adwaith-vinod-a601a6244_mongodb-nodejs-hbs-activity-6993502067659018240-eG8C",
    link: "LinkedIn Post",
    keywords: ["ecommerce", "e-commerce", "commerce"],
  },
  {
    id: "payment-calculator",
    name: "Payment Calculator",
    summary: "A payment calculator with charts.",
    tech: ["Next.js", "TypeScript", "Redux", "Chart.js"],
    url: "https://payment-calculator-ten.vercel.app/",
    link: "Live Site",
    // Not "calculator": "open Calculator" must still open the app.
    keywords: ["payment", "calci"],
  },
];

export const EDUCATION = [{ school: "HarvardX", course: "CS50: Introduction to Computer Science", from: "Jan 2026", to: "Present" }];

/** What he's studying right now. */
export const LEARNING = "computer science fundamentals through HarvardX CS50";
