"use client";

import { useState } from "react";
import { WindowTitlebar } from "@/components/window-manager/window";

const SPOTIFY_URL = "https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M?utm_source=generator&theme=0";

export default function SpotifyWindow() {
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeError, setIframeError] = useState(false);

  return (
    <>
      <WindowTitlebar title="Spotify" className="spotify-titlebar" />
      <div className="spotify-content" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
        {!iframeLoaded && !iframeError && (
          <div className="spotify-loading" style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", background: "#1a1a2e" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", color: "#1db954" }}>
              <div style={{ width: "40px", height: "40px", border: "3px solid #1db954", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
              <span style={{ fontSize: "14px", fontWeight: 500 }}>Loading Spotify…</span>
            </div>
          </div>
        )}
        {iframeError && (
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: "16px", padding: "24px", background: "#1a1a2e", color: "#fff" }}>
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#1db954" strokeWidth="1.5" style={{ opacity: 0.7 }}>
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z" />
              <path d="M12 6v6l4 2" />
            </svg>
            <div style={{ textAlign: "center" }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>Unable to load Spotify</h3>
              <p style={{ margin: "8px 0 0", fontSize: "14px", color: "#aaa" }}>The Spotify embed could not be loaded.</p>
            </div>
            <button
              onClick={() => { setIframeError(false); setIframeLoaded(false); }}
              style={{
                padding: "10px 20px",
                background: "#1db954",
                color: "#fff",
                border: "none",
                borderRadius: "20px",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Retry
            </button>
          </div>
        )}
        <iframe
          src={SPOTIFY_URL}
          className="spotify-iframe"
          title="Spotify"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          onLoad={() => { setIframeLoaded(true); setIframeError(false); }}
          onError={() => { setIframeError(true); setIframeLoaded(false); }}
          style={{
            flex: 1,
            width: "100%",
            height: "100%",
            minHeight: 0,
            border: "none",
            background: "#000",
            display: "block",
          }}
        />
      </div>
    </>
  );
}
