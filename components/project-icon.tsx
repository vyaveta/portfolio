import { createElement } from "react";
import { projectArt } from "@/constants/project-art";

/** A project's app icon: its own logo if it has one, otherwise a white glyph on a gradient. */
export default function ProjectIcon({ id, size = 60, className }: { id: string; size?: number; className?: string }) {
  const { icon, from, to, image } = projectArt(id);
  return (
    <span className={`project-icon${className ? ` ${className}` : ""}`} style={{ width: size, height: size, background: `linear-gradient(${from}, ${to})` }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image ? <img src={image} alt="" draggable={false} /> : createElement(icon, { size: Math.round(size * 0.54), strokeWidth: 1.9 })}
    </span>
  );
}
