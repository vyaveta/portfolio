"use client";

// Ways to reach Adwaith, wherever they're offered: the Contacts app, Spotlight, and the shortcuts on an app's icon.
// Email and phone links hand over to the visitor's own mail and phone apps.

import { PROFILE, vCard } from "@/constants/profile";

export const emailAdwaith = () => { window.location.href = `mailto:${PROFILE.email}`; };
export const callAdwaith = () => { window.location.href = `tel:${PROFILE.phone}`; };

function download(href: string, fileName: string) {
  Object.assign(document.createElement("a"), { href, download: fileName }).click();
}

/** Downloads his contact card, which an address book opens. */
export function saveContact() {
  const url = URL.createObjectURL(new Blob([vCard()], { type: "text/vcard" }));
  download(url, `${PROFILE.name}.vcf`);
  // Not at once: Safari may not have read it yet.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const downloadResume = () => download(PROFILE.resume, PROFILE.resumeFileName);

/** False when the browser won't allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The system's own share sheet where there is one, otherwise the link is copied. */
export async function sharePortfolio() {
  const data = { title: `${PROFILE.firstName}'s Portfolio`, url: PROFILE.website };
  if (!navigator.share) { await copyText(data.url); return; }
  // Closing the sheet without sharing counts as an error, but there's nothing to do about it.
  await navigator.share(data).catch(() => undefined);
}
