"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, X } from "lucide-react";
import { STARTER_SUGGESTIONS, answer, type SiriAction, type SiriReply } from "@/lib/siri";

// The browser's built-in speech recognition (Chrome, Edge, Safari). Not in TypeScript's DOM types yet.
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionConstructor = new () => Recognition;

const getRecognition = (): RecognitionConstructor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

type Phase = "idle" | "listening" | "thinking";

type SiriProps = {
  show: boolean;
  /** Something to answer as she opens, passed on from Spotlight. */
  question?: string;
  onClose: () => void;
  onAction: (action: SiriAction) => void;
};

export default function Siri({ show, question = "", onClose, onAction }: SiriProps) {
  if (!show) return null;
  return <SiriPanel key={question} question={question} onClose={onClose} onAction={onAction} />;
}

/** A short pause, so the answer doesn't snap in before the question registers. */
const THINKING_MS = 450;

function SiriPanel({ question, onClose, onAction }: Omit<SiriProps, "show"> & { question: string }) {
  const [phase, setPhase] = useState<Phase>(question ? "thinking" : "idle");
  const [query, setQuery] = useState("");
  const [heard, setHeard] = useState(question);
  const [reply, setReply] = useState<SiriReply | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const [canListen] = useState(() => getRecognition() !== null);

  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  // Escape closes; closing stops listening and speaking.
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("keydown", keydown);
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const respond = (asked: string, spoken: boolean) => {
    const result = answer(asked);
    setReply(result);
    setPhase("idle");
    result.actions?.forEach(onAction);
    // Like Siri, answer out loud when asked out loud.
    if (spoken && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(result.text.replace(/•/g, "")));
    }
  };

  const ask = (text: string, spoken = false) => {
    const asked = text.trim();
    if (!asked) return;
    setHeard(asked);
    setQuery("");
    setReply(null);
    setPhase("thinking");
    window.setTimeout(() => respond(asked, spoken), THINKING_MS);
  };

  const respondRef = useRef(respond);
  useEffect(() => { respondRef.current = respond; });
  useEffect(() => {
    if (!question) return;
    const timer = window.setTimeout(() => respondRef.current(question, false), THINKING_MS);
    return () => window.clearTimeout(timer);
  }, [question]);

  const listen = () => {
    const Recognition = getRecognition();
    if (!Recognition) return;
    if (phase === "listening") { recognitionRef.current?.stop(); return; }
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    let finalText = "";
    recognition.onresult = (event) => {
      const results = Array.from(event.results);
      const transcript = results.map((result) => result[0].transcript).join("");
      setHeard(transcript);
      if (results.at(-1)?.isFinal) finalText = transcript;
    };
    recognition.onerror = () => setPhase("idle");
    recognition.onend = () => {
      recognitionRef.current = null;
      if (finalText) ask(finalText, true);
      else setPhase("idle");
    };
    recognitionRef.current = recognition;
    setReply(null);
    setHeard("");
    setPhase("listening");
    recognition.start();
  };

  const status = phase === "listening" ? "Listening…" : phase === "thinking" ? "" : reply ? "" : "What can I help you with?";

  return (
    <div className="siri-backdrop" onPointerDown={onClose}>
      <aside className="siri-panel" onPointerDown={(event) => event.stopPropagation()} aria-label="Siri" aria-live="polite">
        <button type="button" className="siri-close" onClick={onClose} aria-label="Close Siri"><X size={12} strokeWidth={2.5} /></button>

        <div className="siri-head">
          <span className={`siri-orb is-${phase}`} aria-hidden="true"><i /><i /><i /></span>
          {status && <p className="siri-status">{status}</p>}
        </div>

        {heard && <p className="siri-heard">“{heard}”</p>}
        {reply && <p className="siri-reply">{reply.text}</p>}

        {phase === "idle" && (
          <div className="siri-chips">
            {(reply?.suggestions ?? (!heard ? STARTER_SUGGESTIONS : []))?.map((suggestion) => (
              <button key={suggestion} type="button" className="siri-chip" onClick={() => ask(suggestion)}>{suggestion}</button>
            ))}
          </div>
        )}

        <form className="siri-input" onSubmit={(event) => { event.preventDefault(); ask(query); }}>
          <input ref={inputRef} autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ask Siri…" aria-label="Ask Siri" />
          {query ? (
            <button type="submit" className="siri-send" aria-label="Ask"><ArrowUp size={14} strokeWidth={2.5} /></button>
          ) : canListen ? (
            <button type="button" className={`siri-mic${phase === "listening" ? " is-on" : ""}`} onClick={listen} aria-label={phase === "listening" ? "Stop listening" : "Speak to Siri"}><Mic size={15} /></button>
          ) : null}
        </form>
      </aside>
    </div>
  );
}
