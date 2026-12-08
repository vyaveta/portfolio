import type { MetadataRoute } from "next";
import { PROFILE } from "@/constants/profile";

// Added to an Android Home Screen, the site opens like an iPhone app: its own icon, edge to edge, on black.
// The icons come from scripts/app-icons.mjs.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${PROFILE.firstName}'s Portfolio`,
    short_name: PROFILE.firstName,
    description: `${PROFILE.name}, ${PROFILE.title}.`,
    start_url: "/",
    display: "fullscreen",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/app-icon/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icon/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app-icon/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
