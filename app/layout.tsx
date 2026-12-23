import type { Metadata, Viewport } from "next";
import { Georama, Inter } from "next/font/google";
import { PROFILE } from "@/constants/profile";
import "./globals.css";
import "./macosstyle.css";
import "./windows.css";
import "./phone.css";
import "./phone-layers.css";
import "./now-playing.css";
import "./island.css";
import "./banners.css";
import "./player.css";
import "./mission-control.css";
import "./calendar.css";
import "./mac-layers.css";
import "./app-store.css";
import "./gallery.css";

// SF Pro only exists on Apple devices; Inter is the closest open fallback everywhere else.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

// The welcome text on the desktop. A variable font, so each letter's weight can follow the pointer.
const georama = Georama({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-georama", display: "swap" });

const title = `${PROFILE.firstName}'s Portfolio`;
const description = `${PROFILE.name}, ${PROFILE.title} in ${PROFILE.location}. A macOS desktop on laptops and an iPhone on phones: open the apps to see projects, skills and how to get in touch.`;

// The tab icon, the Home Screen icons and the shared-link card are the files next to this one:
// icon.svg, favicon.ico, apple-icon.png, manifest.ts and opengraph-image.tsx.
export const metadata: Metadata = {
  metadataBase: new URL(PROFILE.website),
  title,
  description,
  applicationName: title,
  authors: [{ name: PROFILE.name, url: PROFILE.github }],
  // Added to an iPhone's Home Screen, it opens on its own like an app, named after Adwaith.
  appleWebApp: { capable: true, title: PROFILE.firstName, statusBarStyle: "black" },
  openGraph: { title, description, siteName: title, type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

// On phones (the width the site turns into an iPhone at) the browser's bars go black, like an iPhone's edges.
// Laptops keep the browser's own colours.
export const viewport: Viewport = {
  themeColor: [{ media: "(max-width: 700px)", color: "#000000" }],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${georama.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
