"use client";

// Moving between apps on the phone: where an app grows from when it opens, and the pictures of open apps that the app
// switcher shows. The apps themselves stay open in the background (see Os in components/os-experience.tsx).

import type { AppId } from "@/constants/apps";

// ─── Where an app grows from ─────────────────────────────────────────────────
type Entrance = { app: AppId; from: { box: DOMRect; radius: number } | null; at: number };

let entrance: Entrance | null = null;

/** Call right before opening an app that shouldn't grow out of its Home Screen icon: it grows out of `element` instead
 *  (the Dynamic Island, say), or with null is simply there, because something else has already brought it up. */
export function growFrom(app: AppId, element: Element | null) {
  const from = element && { box: element.getBoundingClientRect(), radius: parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0 };
  entrance = { app, from, at: performance.now() };
}

/** Where this app should grow from, if `growFrom` was called for it a moment ago. */
export const entranceOf = (app: AppId): Entrance | null =>
  entrance?.app === app && performance.now() - entrance.at < 500 ? entrance : null;

// ─── Pictures of open apps ───────────────────────────────────────────────────
// iOS photographs an app as you leave it. Here it's a copy of its elements with everything that moves, plays or loads
// taken out: showing the app itself, small, would set it running twice.

const pictures = new Map<AppId, HTMLElement>();

/** A still of a video or canvas, or a plain panel in place of an embedded page (a copy would load it all over again). */
function still(node: HTMLVideoElement | HTMLCanvasElement | HTMLIFrameElement): HTMLElement {
  const box = { width: node.offsetWidth, height: node.offsetHeight };
  let copy: HTMLElement;
  if (node instanceof HTMLIFrameElement) copy = Object.assign(document.createElement("div"), { className: `${node.className} phone-picture-page` });
  else {
    const canvas = Object.assign(document.createElement("canvas"), { className: node.className, ...box });
    // Nothing is drawn if the video hasn't loaded yet.
    if (box.width && box.height) canvas.getContext("2d")?.drawImage(node, 0, 0, box.width, box.height);
    copy = canvas;
  }
  copy.style.cssText = `${node.style.cssText}; width: ${box.width}px; height: ${box.height}px;`;
  return copy;
}

export function takePicture(app: AppId, element: HTMLElement) {
  const picture = element.cloneNode(true) as HTMLElement;
  picture.removeAttribute("style"); // It may be half way through a swipe.
  const twins = picture.querySelectorAll<HTMLElement>("*");
  element.querySelectorAll<HTMLElement>("*").forEach((node, index) => {
    const twin = twins[index];
    // A copy loses what isn't in its attributes: how far things are scrolled, and what's typed.
    if (node.scrollTop || node.scrollLeft) twin.dataset.scrolled = `${node.scrollLeft},${node.scrollTop}`;
    if (node instanceof HTMLInputElement) twin.setAttribute("value", node.value);
    if (node instanceof HTMLTextAreaElement) twin.textContent = node.value;
    if (node instanceof HTMLVideoElement || node instanceof HTMLCanvasElement || node instanceof HTMLIFrameElement) twin.replaceWith(still(node));
    else if (node instanceof HTMLAudioElement) twin.remove();
    // Two elements can't share an id. (Drawings keep theirs: their gradients are looked up by it.)
    else if (node.id && !node.closest("svg")) twin.removeAttribute("id");
  });
  pictures.set(app, picture);
}

/** Puts an app's picture into `frame`. False if there isn't one. */
export function hangPicture(app: AppId, frame: HTMLElement): boolean {
  const picture = pictures.get(app);
  if (!picture) return false;
  frame.replaceChildren(picture);
  picture.querySelectorAll<HTMLElement>("[data-scrolled]").forEach((node) => {
    const [left, top] = node.dataset.scrolled!.split(",").map(Number);
    node.scrollTo({ left, top, behavior: "instant" });
  });
  return true;
}

export const dropPicture = (app: AppId) => pictures.delete(app);
