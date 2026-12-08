import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { PROFILE } from "@/constants/profile";

// The card a shared link shows (WhatsApp, iMessage, LinkedIn, X): the app icon and the welcome line.
export const alt = `${PROFILE.firstName}'s Portfolio: Hola, I’m ${PROFILE.firstName}! Welcome to my Portfolio.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const icon = `data:image/png;base64,${await readFile(join(process.cwd(), "public/app-icon/512.png"), "base64")}`;

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 64,
          padding: "0 96px",
          color: "#ffffff",
          backgroundColor: "#06070f",
          backgroundImage:
            "radial-gradient(circle at 15% 15%, rgba(58, 102, 242, 0.55), transparent 55%), radial-gradient(circle at 90% 95%, rgba(91, 63, 216, 0.5), transparent 50%)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a PNG, not shown on a page */}
        <img src={icon} width={240} height={240} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 40, opacity: 0.8 }}>{`Hola, I’m ${PROFILE.firstName}! Welcome to my`}</div>
          <div style={{ fontSize: 124, lineHeight: 1.05, letterSpacing: -3 }}>Portfolio.</div>
          <div style={{ fontSize: 30, marginTop: 28, opacity: 0.6 }}>{`${PROFILE.name} · ${PROFILE.title}`}</div>
        </div>
      </div>
    ),
    size,
  );
}
