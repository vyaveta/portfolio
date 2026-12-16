"use client";

// A video player dressed like QuickTime: the picture fills the window, the title bar and controls float over it
// and fade away while a video plays, and everything comes back when the pointer moves. On a phone the same
// player sits at the top of the screen, with the video's chapters listed underneath.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Check, ExternalLink, ListVideo, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Volume1, Volume2, VolumeX } from "lucide-react";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { announcePlayback, claimRequest, usePauseWhenOthersPlay, usePlayRequest } from "@/lib/player";
import { useSettings } from "@/lib/settings";
import { VIDEOS, chapterAt, getVideo, timestamp } from "@/constants/videos";

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const VOLUME_KEY = "macos-portfolio:player-volume";
/** How long the controls stay after the pointer stops moving. */
const IDLE_MS = 2600;
const SKIP = 10;
const NUDGE = 5;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function readVolume() {
  try {
    const saved = localStorage.getItem(VOLUME_KEY);
    return saved === null || !Number.isFinite(Number(saved)) ? 0.8 : clamp(Number(saved), 0, 1);
  } catch {
    return 0.8;
  }
}

/** A skip arrow with the number inside, like the one on QuickTime's controls. */
function SkipIcon({ forward }: { forward?: boolean }) {
  const Arrow = forward ? RotateCw : RotateCcw;
  return (
    <span className="player-skip" aria-hidden="true">
      <Arrow size={30} strokeWidth={1.5} />
      <i>{SKIP}</i>
    </span>
  );
}

type Menu = "speed" | "chapters" | null;

export default function Player() {
  const { mobile, toggleMaximize } = useWindow();
  const { volume: systemVolume } = useSettings();
  const request = usePlayRequest();

  const [videoId, setVideoId] = useState(VIDEOS[0].id);
  const video = getVideo(videoId) ?? VIDEOS[0];

  // A request from Finder, Résumé or Siri names the video to show. Adjusting this during the render, rather than
  // in an effect, means the right video is already on screen when it starts to play.
  const [seenRequest, setSeenRequest] = useState(0);
  if (request && request.id !== seenRequest) {
    setSeenRequest(request.id);
    if (request.videoId !== videoId && getVideo(request.videoId)) setVideoId(request.videoId);
  }

  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  /** What a request asked for, held until the video has loaded enough to be started or moved. */
  const job = useRef<{ videoId: string; at: number; autoplay: boolean } | null>(null);
  const idleTimer = useRef(0);
  const overHud = useRef(false);
  const pointerKind = useRef("mouse");
  /** Dragging the scrubber pauses the video; this remembers whether to carry on afterwards. */
  const scrubbingRef = useRef(false);
  const resumeAfterScrub = useRef(false);
  /** A click that only closed a menu shouldn't also play or pause. */
  const swallowClick = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(video.duration);
  const [waiting, setWaiting] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [volume, setVolume] = useState(readVolume);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [awake, setAwake] = useState(true);
  const [menu, setMenu] = useState<Menu>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [hover, setHover] = useState<{ x: number; time: number } | null>(null);

  // ── The bar's fill, drawn straight onto the stage so a playing video doesn't re-render the player 60 times a second.
  const syncPlayed = useCallback(() => {
    const element = videoRef.current;
    const stage = stageRef.current;
    if (!element || !stage) return;
    const length = element.duration || video.duration;
    stage.style.setProperty("--played", String(clamp(element.currentTime / length, 0, 1)));
  }, [video.duration]);

  const syncBuffered = useCallback(() => {
    const element = videoRef.current;
    const stage = stageRef.current;
    if (!element || !stage) return;
    const length = element.duration || video.duration;
    let reach = 0;
    for (let index = 0; index < element.buffered.length; index += 1) {
      if (element.buffered.start(index) <= element.currentTime + 0.25) reach = Math.max(reach, element.buffered.end(index));
    }
    stage.style.setProperty("--buffered", String(clamp(reach / length, 0, 1)));
  }, [video.duration]);

  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      syncPlayed();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, syncPlayed]);

  // ── Controls that fade away while a video plays
  const wake = useCallback(() => {
    setAwake(true);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(function fade() {
      // The pointer resting on the controls keeps them up.
      if (overHud.current) idleTimer.current = window.setTimeout(fade, IDLE_MS);
      else setAwake(false);
    }, IDLE_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(idleTimer.current), []);
  const showControls = awake || !playing || menu !== null || scrubbing;

  // ── Playing
  const play = useCallback(() => {
    const element = videoRef.current;
    if (!element) return;
    if (element.ended) element.currentTime = 0;
    // A browser can refuse to start a video by itself. The play button stays on screen, so it can be started by hand.
    void element.play().catch(() => {});
  }, []);

  const pause = useCallback(() => videoRef.current?.pause(), []);
  usePauseWhenOthersPlay("player", pause);

  const toggle = () => {
    const element = videoRef.current;
    if (!element) return;
    if (element.paused || element.ended) play();
    else element.pause();
  };

  const seekTo = (seconds: number) => {
    const element = videoRef.current;
    if (!element) return;
    const target = clamp(seconds, 0, element.duration || video.duration);
    element.currentTime = target;
    setTime(target);
    syncPlayed();
  };

  const skip = (delta: number) => seekTo((videoRef.current?.currentTime ?? 0) + delta);

  const jumpTo = (seconds: number) => {
    seekTo(seconds);
    play();
    setMenu(null);
  };

  const changeVolume = (value: number) => {
    const next = clamp(value, 0, 1);
    setVolume(next);
    setMuted(false);
    try { localStorage.setItem(VOLUME_KEY, String(next)); } catch { /* private mode: the volume lasts for this visit */ }
  };

  const toggleFullscreen = () => {
    const stage = stageRef.current;
    const element = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!stage || !element) return;
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    // Where a browser won't go full screen (an embedded view, say), zoom the window instead.
    const zoomInstead = () => { if (!mobile) toggleMaximize(); };
    if (stage.requestFullscreen) {
      void stage.requestFullscreen().then(() => {
        // A phone held upright would show a small picture; turn it sideways where the browser allows.
        const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
        void orientation.lock?.("landscape").catch(() => {});
      }).catch(zoomInstead);
    } else if (element.webkitEnterFullscreen) {
      // iPhone Safari can only take a video itself full screen, with its own controls.
      element.webkitEnterFullscreen();
    } else {
      zoomInstead();
    }
  };

  const togglePip = async () => {
    const element = videoRef.current;
    if (!element) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await element.requestPictureInPicture();
    } catch { /* the browser said no */ }
  };
  const canPip = !mobile && typeof document !== "undefined" && document.pictureInPictureEnabled;

  // ── A request from Finder, Résumé or Siri: as the Player opens, or while it is open
  const startJob = useCallback(() => {
    const element = videoRef.current;
    const wanted = job.current;
    if (!element || !wanted || wanted.videoId !== videoId || element.readyState < 1) return;
    job.current = null;
    if (wanted.at > 0) element.currentTime = Math.min(wanted.at, Math.max(0, (element.duration || video.duration) - 0.25));
    if (wanted.autoplay) void element.play().catch(() => {});
  }, [video.duration, videoId]);

  useEffect(() => {
    if (!request || !claimRequest(request)) return;
    job.current = { videoId: request.videoId, at: request.at, autoplay: request.autoplay };
    startJob();
  }, [request, startJob]);

  // ── Keep the element in step with the settings
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    // The player's own volume, scaled by the system volume from Control Center / System Settings.
    element.volume = clamp(volume * (systemVolume / 100), 0, 1);
    element.muted = muted;
  }, [volume, muted, systemVolume, video.id]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    element.defaultPlaybackRate = rate;
    element.playbackRate = rate;
  }, [rate, video.id]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const enter = () => setPip(true);
    const leave = () => setPip(false);
    element.addEventListener("enterpictureinpicture", enter);
    element.addEventListener("leavepictureinpicture", leave);
    return () => {
      element.removeEventListener("enterpictureinpicture", enter);
      element.removeEventListener("leavepictureinpicture", leave);
    };
  }, [video.id]);

  // Keys work as soon as the window opens.
  useEffect(() => { stageRef.current?.focus({ preventScroll: true }); }, []);

  // A menu closes when you click anywhere else, like a menu on a Mac.
  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => {
      if ((event.target as HTMLElement).closest("[data-player-menu]")) return;
      setMenu(null);
      swallowClick.current = true;
      window.setTimeout(() => { swallowClick.current = false; }, 300);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [menu]);
  usePhoneBack(mobile && menu !== null, () => setMenu(null), BACK_LEVEL.page);

  // ── Keyboard
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    // Buttons answer Space and Enter themselves; the volume slider has its own use for the arrow keys.
    const onButton = Boolean(target.closest("button"));
    const onInput = target.tagName === "INPUT";
    wake();
    switch (event.key) {
      case " ":
        if (onButton) return;
        event.preventDefault(); toggle(); break;
      case "k": case "K": event.preventDefault(); toggle(); break;
      case "ArrowLeft": if (onInput) return; event.preventDefault(); skip(-NUDGE); break;
      case "ArrowRight": if (onInput) return; event.preventDefault(); skip(NUDGE); break;
      case "j": case "J": event.preventDefault(); skip(-SKIP); break;
      case "l": case "L": event.preventDefault(); skip(SKIP); break;
      case "ArrowUp": if (onInput) return; event.preventDefault(); changeVolume(volume + 0.1); break;
      case "ArrowDown": if (onInput) return; event.preventDefault(); changeVolume(volume - 0.1); break;
      case "m": case "M": event.preventDefault(); setMuted((value) => !value); break;
      case "f": case "F": event.preventDefault(); toggleFullscreen(); break;
      case ">": event.preventDefault(); setRate((current) => RATES[Math.min(RATES.length - 1, RATES.indexOf(current) + 1)]); break;
      case "<": event.preventDefault(); setRate((current) => RATES[Math.max(0, RATES.indexOf(current) - 1)]); break;
      case "Escape":
        if (menu) { event.preventDefault(); event.stopPropagation(); setMenu(null); }
        break;
    }
  };

  // ── The scrubber
  const trackPosition = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 0, at: 0 };
    const x = clamp(clientX - rect.left, 0, rect.width);
    return { x, at: (x / rect.width) * duration };
  };

  const onTrackDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const element = videoRef.current;
    if (!element) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    resumeAfterScrub.current = !element.paused && !element.ended;
    scrubbingRef.current = true;
    setScrubbing(true);
    element.pause();
    const point = trackPosition(event.clientX);
    setHover({ x: point.x, time: point.at });
    seekTo(point.at);
  };

  const onTrackMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = trackPosition(event.clientX);
    setHover({ x: point.x, time: point.at });
    if (scrubbingRef.current) seekTo(point.at);
  };

  const endScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    // Land where the pointer was let go, which can be a little past the last move.
    if (event.type === "pointerup") seekTo(trackPosition(event.clientX).at);
    scrubbingRef.current = false;
    setScrubbing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (event.pointerType !== "mouse") setHover(null);
    if (resumeAfterScrub.current) play();
    else setPlaying(false);
  };

  const onTrackKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const current = videoRef.current?.currentTime ?? 0;
    const target =
      event.key === "ArrowLeft" || event.key === "ArrowDown" ? current - NUDGE
        : event.key === "ArrowRight" || event.key === "ArrowUp" ? current + NUDGE
          : event.key === "PageDown" ? current - SKIP * 3
            : event.key === "PageUp" ? current + SKIP * 3
              : event.key === "Home" ? 0
                : event.key === "End" ? duration
                  : null;
    if (target === null) return;
    event.preventDefault();
    event.stopPropagation();
    wake();
    seekTo(target);
  };

  // ── What's on screen
  const chapter = chapterAt(video, time);
  const remaining = Math.max(0, duration - time);
  const shownVolume = muted ? 0 : volume;
  const VolumeIcon = shownVolume === 0 ? VolumeX : shownVolume < 0.5 ? Volume1 : Volume2;
  const showBig = !playing && !scrubbing && !failed;
  const hoverChapter = hover ? chapterAt(video, hover.time) : null;

  const onSurfaceClick = () => {
    if (swallowClick.current) { swallowClick.current = false; return; }
    if (pointerKind.current === "touch") {
      // A tap on a touch screen shows or hides the controls; the play button starts the video.
      if (!showControls) wake();
      else if (playing) setAwake(false);
      return;
    }
    toggle();
  };

  return (
    <div className={`player-root${showControls ? " is-awake" : ""}${mobile ? " is-mobile" : ""}${fullscreen ? " is-fullscreen" : ""}`}>
      <WindowTitlebar className="player-titlebar" title={video.fileName} />

      <div
        ref={stageRef}
        className="player-stage"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => { pointerKind.current = event.pointerType; }}
        onPointerMove={wake}
        aria-label={`${video.fileName} video player`}
      >
        <video
          key={video.id}
          ref={videoRef}
          className="player-video"
          src={video.src}
          poster={video.poster}
          preload="metadata"
          playsInline
          onClick={onSurfaceClick}
          onDoubleClick={() => { if (pointerKind.current !== "touch") toggleFullscreen(); }}
          onLoadedMetadata={(event) => {
            const element = event.currentTarget;
            if (Number.isFinite(element.duration)) setDuration(element.duration);
            setFailed(false);
            syncPlayed();
            syncBuffered();
            startJob();
          }}
          onDurationChange={(event) => { if (Number.isFinite(event.currentTarget.duration)) setDuration(event.currentTarget.duration); }}
          onTimeUpdate={(event) => { if (!scrubbingRef.current) setTime(event.currentTarget.currentTime); syncPlayed(); }}
          onProgress={syncBuffered}
          onSeeking={() => setEnded(false)}
          onSeeked={() => { syncPlayed(); syncBuffered(); }}
          onPlay={() => { setPlaying(true); setEnded(false); announcePlayback("player"); wake(); }}
          onPause={() => { if (!scrubbingRef.current) setPlaying(false); }}
          onEnded={() => { setPlaying(false); setEnded(true); setAwake(true); setTime(videoRef.current?.duration ?? duration); }}
          onWaiting={() => setWaiting(true)}
          onPlaying={() => setWaiting(false)}
          onCanPlay={() => setWaiting(false)}
          onError={() => setFailed(true)}
        />

        {failed && (
          <div className="player-error" role="alert">
            <strong>This video can’t be played.</strong>
            <a href={video.src} download={video.fileName}>Download it instead</a>
          </div>
        )}
        {waiting && playing && !scrubbing && <span className="player-spinner" aria-hidden="true" />}

        <button
          type="button"
          className={`player-big${showBig ? "" : " is-hidden"}`}
          onClick={ended ? play : toggle}
          aria-label={ended ? "Replay" : "Play"}
          tabIndex={showBig ? 0 : -1}
        >
          {ended ? <RotateCcw size={32} strokeWidth={2.2} /> : <Play size={36} fill="currentColor" strokeWidth={0} />}
        </button>

        <div
          className="player-hud"
          data-no-drag
          onPointerEnter={() => { overHud.current = true; }}
          onPointerLeave={() => { overHud.current = false; }}
        >
          <div className="player-controls">
            {!mobile && (
              <div className="player-volume">
                <button type="button" className="player-btn" onClick={() => setMuted((value) => !value)} aria-label={shownVolume === 0 ? "Unmute" : "Mute"} title={shownVolume === 0 ? "Unmute" : "Mute"}>
                  <VolumeIcon size={18} strokeWidth={2} />
                </button>
                <input
                  type="range" min={0} max={1} step={0.01} value={shownVolume} aria-label="Volume"
                  onChange={(event) => changeVolume(Number(event.target.value))}
                  style={{ "--fill": `${shownVolume * 100}%` } as CSSProperties}
                />
              </div>
            )}

            <div className="player-transport">
              <button type="button" className="player-btn is-skip" onClick={() => skip(-SKIP)} aria-label={`Back ${SKIP} seconds`} title={`Back ${SKIP} seconds`}><SkipIcon /></button>
              <button type="button" className="player-btn is-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"}>
                {playing ? <Pause size={28} fill="currentColor" strokeWidth={0} /> : <Play size={28} fill="currentColor" strokeWidth={0} />}
              </button>
              <button type="button" className="player-btn is-skip" onClick={() => skip(SKIP)} aria-label={`Forward ${SKIP} seconds`} title={`Forward ${SKIP} seconds`}><SkipIcon forward /></button>
            </div>

            <div className="player-extras">
              <div className="player-menu-anchor" data-player-menu>
                <button type="button" className={`player-btn${menu === "chapters" ? " is-on" : ""}`} onClick={() => setMenu(menu === "chapters" ? null : "chapters")}
                  aria-label="Chapters" aria-haspopup="menu" aria-expanded={menu === "chapters"} title="Chapters">
                  <ListVideo size={18} strokeWidth={2} />
                </button>
                {menu === "chapters" && (
                  <div className="player-menu is-chapters" role="menu" aria-label="Chapters">
                    {video.chapters.map((item) => (
                      <button key={item.at} type="button" role="menuitem" className={item === chapter ? "is-current" : ""} onClick={() => jumpTo(item.at)}>
                        <span className="player-menu-check">{item === chapter && <Check size={12} strokeWidth={3} />}</span>
                        <span className="player-menu-title">{item.title}</span>
                        <time>{timestamp(item.at)}</time>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="player-menu-anchor" data-player-menu>
                <button type="button" className={`player-btn is-rate${menu === "speed" ? " is-on" : ""}`} onClick={() => setMenu(menu === "speed" ? null : "speed")}
                  aria-label="Playback speed" aria-haspopup="menu" aria-expanded={menu === "speed"} title="Playback speed">
                  {rate}×
                </button>
                {menu === "speed" && (
                  <div className="player-menu is-speed" role="menu" aria-label="Playback speed">
                    {RATES.map((value) => (
                      <button key={value} type="button" role="menuitemradio" aria-checked={value === rate} className={value === rate ? "is-current" : ""}
                        onClick={() => { setRate(value); setMenu(null); }}>
                        <span className="player-menu-check">{value === rate && <Check size={12} strokeWidth={3} />}</span>
                        <span className="player-menu-title">{value === 1 ? "Normal" : `${value}×`}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {canPip && (
                <button type="button" className={`player-btn${pip ? " is-on" : ""}`} onClick={togglePip} aria-label="Picture in Picture" aria-pressed={pip} title="Picture in Picture">
                  <PictureInPicture2 size={18} strokeWidth={2} />
                </button>
              )}
              <button type="button" className="player-btn" onClick={toggleFullscreen} aria-label={fullscreen ? "Exit Full Screen" : "Enter Full Screen"} title={fullscreen ? "Exit Full Screen" : "Enter Full Screen"}>
                {fullscreen ? <Minimize size={18} strokeWidth={2} /> : <Maximize size={18} strokeWidth={2} />}
              </button>
            </div>
          </div>

          <div className="player-scrub">
            <time>{timestamp(time)}</time>
            <div
              ref={trackRef}
              className={`player-track${scrubbing ? " is-active" : ""}`}
              role="slider"
              tabIndex={0}
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(time)}
              aria-valuetext={`${timestamp(time)} of ${timestamp(duration)}, ${chapter.title}`}
              onPointerDown={onTrackDown}
              onPointerMove={onTrackMove}
              onPointerUp={endScrub}
              onPointerCancel={endScrub}
              onPointerLeave={() => { if (!scrubbingRef.current) setHover(null); }}
              onKeyDown={onTrackKey}
            >
              <div className="player-rail">
                <span className="player-buffered" />
                <span className="player-played" />
                {video.chapters.filter((item) => item.at > 0).map((item) => (
                  <span key={item.at} className="player-tick" style={{ left: `${(item.at / video.duration) * 100}%` }} />
                ))}
              </div>
              <span className="player-thumb" />
              {hover && hoverChapter && (
                <div className="player-tip" style={{ left: hover.x }}>
                  <strong>{timestamp(hover.time)}</strong>
                  <span>{hoverChapter.title}</span>
                </div>
              )}
            </div>
            <time>−{timestamp(remaining)}</time>
          </div>
        </div>
      </div>

      {mobile && (
        <section className="player-info" aria-label="About this video">
          <h2>{video.title}</h2>
          <p className="player-tagline">{video.tagline}</p>
          <p>{video.summary}</p>
          <a className="player-link" href={video.url} target="_blank" rel="noreferrer">Visit {video.title} <ExternalLink size={14} aria-hidden="true" /></a>
          <h3>Chapters</h3>
          <ol className="player-chapter-list">
            {video.chapters.map((item) => (
              <li key={item.at}>
                <button type="button" className={item === chapter ? "is-current" : ""} onClick={() => jumpTo(item.at)}>
                  <time>{timestamp(item.at)}</time>
                  <span>{item.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
