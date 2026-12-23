"use client";

// Spotlight on the Mac (⌘Space, or Ctrl+Space): one field that searches apps and everything on the résumé, does sums, and
// hands anything else to Siri (lib/search.ts, shared with the phone). Rendered only while it's open, so it always starts
// empty. Arrow keys move, Return chooses.

import { createElement, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Search } from "lucide-react";
import ProjectIcon from "@/components/project-icon";
import { LAUNCHABLE_APPS } from "@/constants/apps";
import { copyText } from "@/lib/contact";
import { search, suggestions, type SearchIcon, type SearchResult } from "@/lib/search";
import { useIsDark } from "@/lib/settings";

function ResultIcon({ icon }: { icon: SearchIcon }) {
  // eslint-disable-next-line @next/next/no-img-element
  if ("app" in icon) return <img src={icon.app.icon} alt="" draggable={false} />;
  if ("project" in icon) return <ProjectIcon id={icon.project} size={30} />;
  // eslint-disable-next-line @next/next/no-img-element
  if ("image" in icon) return <img className={`is-picture${icon.wide ? " is-wide" : ""}`} src={icon.image} alt="" draggable={false} />;
  return <span className="spotlight-glyph" style={{ background: icon.color }}>{createElement(icon.glyph, { size: 17, strokeWidth: 2.2 })}</span>;
}

export default function Spotlight({ onClose, onChoose }: { onClose: () => void; onChoose: (result: SearchResult) => void }) {
  const dark = useIsDark();
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState("");
  /** What had the keyboard before, to give it back. */
  const [before] = useState(() => (typeof document === "undefined" ? null : document.activeElement));

  const sections = query.trim() ? search(query, { apps: LAUNCHABLE_APPS, label: (app) => app.name, dark }) : [{ title: "Suggestions", results: suggestions() }];
  const results = sections.flatMap((section) => section.results);

  useEffect(() => () => {
    if (before instanceof HTMLElement && before.isConnected && document.activeElement === document.body) before.focus({ preventScroll: true });
  }, [before]);
  useEffect(() => { listRef.current?.querySelector("[aria-selected='true']")?.scrollIntoView({ block: "nearest" }); }, [selected]);

  const choose = async (result: SearchResult | undefined) => {
    if (!result) return;
    if (!result.copy) onChoose(result);
    else if (await copyText(result.copy)) setCopied(result.copy);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setSelected((at) => (at + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      void choose(results[selected]);
    } else if (event.key === "Escape") {
      // The first Escape clears what's typed, as in the real one.
      event.stopPropagation();
      if (query) { setQuery(""); setSelected(0); } else onClose();
    }
  };

  return (
    <div className="spotlight-backdrop" onMouseDown={onClose}>
      <section className="spotlight-window glass-rim" role="dialog" aria-label="Spotlight" onMouseDown={(event) => event.stopPropagation()}>
        <label className="spotlight-field">
          <Search size={22} strokeWidth={2.2} aria-hidden="true" />
          <input
            value={query}
            placeholder="Spotlight Search"
            aria-label="Spotlight Search"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="spotlight-results"
            aria-activedescendant={results[selected] ? `spotlight-${selected}` : undefined}
            autoComplete="off"
            spellCheck={false}
            autoFocus
            onChange={(event) => { setQuery(event.target.value); setSelected(0); setCopied(""); }}
            onKeyDown={onKeyDown}
          />
        </label>
        <div ref={listRef} id="spotlight-results" className="spotlight-results" role="listbox" aria-label="Results">
          {sections.map((section) => (
            <div key={section.title} role="group" aria-label={section.title}>
              <h3>{section.title}</h3>
              {section.results.map((result) => {
                const index = results.indexOf(result);
                return (
                  <button
                    key={result.id}
                    id={`spotlight-${index}`}
                    type="button"
                    role="option"
                    aria-selected={index === selected}
                    tabIndex={-1}
                    // Only when the pointer moves: scrolling the list with the keys mustn't choose what slides under it.
                    onPointerMove={() => { if (index !== selected) setSelected(index); }}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => void choose(result)}
                  >
                    <ResultIcon icon={result.icon} />
                    <strong>{result.title}</strong>
                    <small>{result.copy ? (copied === result.copy ? "Copied" : `${result.detail ?? ""} · Return to copy`) : result.detail}</small>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
