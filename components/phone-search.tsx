"use client";

// Spotlight on the phone: tap the Search pill, or pull the Home Screen down. It searches apps and everything on the
// résumé, does sums, and hands anything else to Siri (lib/search.ts). The keyboard's Go key opens the first result.

import { createElement, useState } from "react";
import { Check, ChevronRight, Copy, Search } from "lucide-react";
import { AppButton, AppIcon, labelFor } from "@/components/phone-icon";
import ProjectIcon from "@/components/project-icon";
import { PHONE_APPS, getApp, type AppDefinition, type AppId } from "@/constants/apps";
import { copyText } from "@/lib/contact";
import { BACK_LEVEL, usePhoneBack } from "@/lib/phone-back";
import { search, suggestions, type SearchIcon, type SearchResult } from "@/lib/search";
import { useIsDark } from "@/lib/settings";

/** What it suggests before you type, like Siri Suggestions. */
const SUGGESTED_APPS = (["finder", "app-store", "contact", "resume"] as const).map(getApp).filter((app): app is AppDefinition => Boolean(app));

function ResultIcon({ icon }: { icon: SearchIcon }) {
  if ("app" in icon) return <AppIcon app={icon.app} />;
  if ("project" in icon) return <ProjectIcon id={icon.project} size={38} />;
  // eslint-disable-next-line @next/next/no-img-element
  if ("image" in icon) return <img className={icon.wide ? "is-wide" : undefined} src={icon.image} alt="" draggable={false} />;
  return <span className="phone-result-glyph" style={{ background: icon.color }}>{createElement(icon.glyph, { size: 21, strokeWidth: 2.1 })}</span>;
}

function Row({ result, onChoose }: { result: SearchResult; onChoose: (result: SearchResult) => void }) {
  const [copied, setCopied] = useState(false);
  const choose = async () => {
    if (!result.copy) { onChoose(result); return; }
    if (await copyText(result.copy)) setCopied(true);
  };
  const Glyph = copied ? Check : result.copy ? Copy : ChevronRight;
  return (
    <li>
      <button type="button" className="phone-result" onClick={choose}>
        <ResultIcon icon={result.icon} />
        <span><strong>{result.title}</strong>{result.detail && <small>{copied ? "Copied" : result.detail}</small>}</span>
        <Glyph size={17} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </li>
  );
}

export default function PhoneSearch({ onClose, onOpen, onChoose }: { onClose: () => void; onOpen: (id: AppId) => void; onChoose: (result: SearchResult) => void }) {
  const [query, setQuery] = useState("");
  const dark = useIsDark();
  usePhoneBack(true, onClose, BACK_LEVEL.overlay);
  const sections = search(query, { apps: PHONE_APPS, label: labelFor, dark });
  const first = sections[0]?.results[0];

  return (
    <div className="phone-search" role="dialog" aria-modal="true" aria-label="Search" onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
      <div className="phone-search-bar">
        <label>
          <Search size={16} strokeWidth={2.4} />
          <input
            type="search"
            value={query}
            placeholder="Search"
            aria-label="Search"
            enterKeyHint="go"
            autoComplete="off"
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && first && !first.copy) onChoose(first); }}
          />
        </label>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>

      <div className="phone-search-results">
        {query.trim() ? sections.map((section) => (
          <section key={section.title} aria-label={section.title}>
            <h2>{section.title}</h2>
            {section.title === "Applications"
              ? <div className="phone-search-grid">{section.results.map((result) => "app" in result.icon && <AppButton key={result.id} app={result.icon.app} onOpen={onOpen} />)}</div>
              : <ul className="phone-results">{section.results.map((result) => <Row key={`${result.id}-${result.copy ?? ""}`} result={result} onChoose={onChoose} />)}</ul>}
          </section>
        )) : (
          <>
            <h2>Siri Suggestions</h2>
            <div className="phone-search-grid">{SUGGESTED_APPS.map((app) => <AppButton key={app.id} app={app} onOpen={onOpen} />)}</div>
            <ul className="phone-results is-suggested">{suggestions().map((result) => <Row key={result.id} result={result} onChoose={onChoose} />)}</ul>
          </>
        )}
      </div>
    </div>
  );
}
