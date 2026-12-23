// What's in the Gallery: the wallpapers this desktop can wear, and pictures and videos of Adwaith's projects.

import { projectArt } from "@/constants/project-art";
import { PROJECTS } from "@/constants/resume";
import { VIDEOS, timestamp } from "@/constants/videos";
import { WALLPAPERS } from "@/lib/settings";

export type AlbumId = "library" | "projects" | "videos" | "wallpapers";

export type Photo = {
  id: string;
  album: Exclude<AlbumId, "library">;
  name: string;
  detail: string;
  src: string;
  /** Shown instead of `src` in Dark appearance. */
  dark?: string;
  /** The wallpaper it is, for Set as Wallpaper. */
  wallpaper?: string;
  /** The project it's from. */
  project?: string;
  /** The video it opens, and where it starts. */
  video?: { id: string; at?: number; length?: string };
};

export const PHOTOS: Photo[] = [
  ...VIDEOS.map((video): Photo => ({
    id: video.id, album: "videos", name: video.title, detail: video.tagline, src: video.poster, project: video.project,
    video: { id: video.id, length: timestamp(video.duration) },
  })),
  ...PROJECTS.flatMap((project) => (projectArt(project.id).shots ?? []).map((shot): Photo => ({
    id: shot.src, album: "projects", name: shot.caption, detail: project.name, src: shot.src, project: project.id,
  }))),
  ...WALLPAPERS.map((paper): Photo => ({
    id: paper.id, album: "wallpapers", name: paper.name, detail: paper.dark ? "Wallpaper · Light & Dark" : "Wallpaper", src: paper.light, dark: paper.dark, wallpaper: paper.id,
  })),
];
