"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Download, Eye, FileText, Mail, Phone, Search, UserPlus } from "lucide-react";
import { WindowTitlebar, useWindow } from "@/components/window-manager/window";
import { PROFILE, displayPhone, shortUrl, vCard } from "@/constants/profile";

const GitHubIcon = ({ size = 16 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .1-.78.42-1.3.76-1.6-2.67-.31-5.47-1.34-5.47-5.94 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.8 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.21.69.82.57A12 12 0 0 0 12 .3" />
  </svg>
);

const LinkedInIcon = ({ size = 16 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
  </svg>
);

/** A labelled value on the card, with a copy button that appears on hover (always visible on phones). */
function Field({ label, value, href, copyText, external }: { label: string; value: ReactNode; href?: string; copyText?: string; external?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!copyText) return;
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the value is still selectable.
    }
  };
  return (
    <div className="contacts-field">
      <span className="contacts-field-label">{label}</span>
      <span className="contacts-field-value">
        {href ? <a href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>{value}</a> : value}
      </span>
      {copyText && (
        <button type="button" className={`contacts-copy${copied ? " is-copied" : ""}`} onClick={copy} aria-label={copied ? "Copied" : `Copy ${label}`} title={copied ? "Copied" : "Copy"}>
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>
      )}
    </div>
  );
}

function Card() {
  const saveContact = () => {
    const url = URL.createObjectURL(new Blob([vCard()], { type: "text/vcard" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `${PROFILE.name}.vcf` });
    link.click();
    URL.revokeObjectURL(url);
  };

  const actions = [
    { label: "mail", href: `mailto:${PROFILE.email}`, icon: <Mail size={17} /> },
    { label: "call", href: `tel:${PROFILE.phone}`, icon: <Phone size={16} /> },
    { label: "GitHub", href: PROFILE.github, icon: <GitHubIcon size={17} />, external: true },
    { label: "LinkedIn", href: PROFILE.linkedin, icon: <LinkedInIcon size={16} />, external: true },
  ];

  return (
    <article className="contacts-card">
      <header className="contacts-card-header">
        <div className="contacts-avatar is-large" aria-hidden="true">{PROFILE.initials}</div>
        <h1>{PROFILE.name}</h1>
        <p>{PROFILE.title}</p>
        <div className="contacts-actions">
          {actions.map((action) => (
            <a key={action.label} className="contacts-action" href={action.href} {...(action.external ? { target: "_blank", rel: "noreferrer" } : {})}>
              <span>{action.icon}</span>
              <small>{action.label}</small>
            </a>
          ))}
        </div>
      </header>

      <section className="contacts-fields" aria-label="Contact details">
        <Field label="mobile" value={displayPhone(PROFILE.phone)} href={`tel:${PROFILE.phone}`} copyText={PROFILE.phone} />
        <Field label="email" value={PROFILE.email} href={`mailto:${PROFILE.email}`} copyText={PROFILE.email} />
        <Field label="GitHub" value={shortUrl(PROFILE.github)} href={PROFILE.github} copyText={PROFILE.github} external />
        <Field label="LinkedIn" value={PROFILE.linkedinHandle} href={PROFILE.linkedin} copyText={PROFILE.linkedin} external />
        <Field label="website" value={shortUrl(PROFILE.website)} href={PROFILE.website} copyText={PROFILE.website} external />
        <Field label="location" value={PROFILE.location} />
      </section>

      <section className="contacts-fields" aria-label="Résumé">
        <div className="contacts-field">
          <span className="contacts-field-label">résumé</span>
          <span className="contacts-attachment">
            <FileText size={26} strokeWidth={1.4} />
            <span>
              <strong>{PROFILE.resumeFileName}</strong>
              <small>PDF document</small>
            </span>
          </span>
        </div>
        <div className="contacts-resume-buttons">
          <a className="contacts-button" href={PROFILE.resume} target="_blank" rel="noreferrer"><Eye size={14} />View</a>
          <a className="contacts-button is-primary" href={PROFILE.resume} download={PROFILE.resumeFileName}><Download size={14} />Download</a>
        </div>
      </section>

      <footer className="contacts-card-footer">
        <button type="button" className="contacts-button" onClick={saveContact}><UserPlus size={14} />Add to My Contacts</button>
      </footer>
    </article>
  );
}

export default function Contacts() {
  const { mobile } = useWindow();
  const [query, setQuery] = useState("");
  const matches = PROFILE.name.toLowerCase().includes(query.trim().toLowerCase());

  return (
    <>
      <WindowTitlebar className="contacts-titlebar"><span /></WindowTitlebar>
      <div className="contacts-layout">
        {!mobile && (
          <aside className="contacts-sidebar">
            <label className="contacts-search">
              <Search size={13} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search contacts" />
            </label>
            <h4>All Contacts</h4>
            {matches ? (
              <button type="button" className="contacts-row is-selected">
                <span className="contacts-avatar" aria-hidden="true">{PROFILE.initials}</span>
                <span><strong>{PROFILE.firstName}</strong> {PROFILE.lastName}</span>
                <small>My Card</small>
              </button>
            ) : (
              <p className="contacts-empty">No Results</p>
            )}
          </aside>
        )}
        <main className="contacts-main">{(matches || mobile) && <Card />}</main>
      </div>
    </>
  );
}
