import type { Metadata } from "next";
import { Georama, Inter } from "next/font/google";
import "./globals.css";
import "./macosstyle.css";
import "./windows.css";
import "./phone.css";

// SF Pro only exists on Apple devices; Inter is the closest open fallback everywhere else.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

// The welcome text on the desktop. A variable font, so each letter's weight can follow the pointer.
const georama = Georama({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-georama", display: "swap" });

export const metadata: Metadata = {
  title: "Adwaith's Portfolio",
  description: "Portfolio of Adwaith.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${georama.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
