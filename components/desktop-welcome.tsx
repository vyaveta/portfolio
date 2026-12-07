"use client";

import { useRef, type PointerEvent } from "react";

// The greeting in the middle of the wallpaper, set in Georama (a variable font). Every letter is its own
// span: the ones near the pointer swell to a heavier weight and ease back when it moves away, like a
// magnifier made of type.
//   rest / peak: the weight far from the pointer and right under it.
//   reach: how far the swell spreads, in multiples of the line's font size.
const LINES = [
  { text: "Hola, I’m Adwaith! Welcome to my", className: "desktop-welcome-subtitle", rest: 300, peak: 700, reach: 3 },
  { text: "Portfolio.", className: "desktop-welcome-title", rest: 400, peak: 900, reach: 1.1 },
];

const FULL_TEXT = LINES.map((line) => line.text).join(" ");

type Letter = { el: HTMLElement; x: number; y: number; rest: number; peak: number; reach: number };

export default function DesktopWelcome() {
  const textRef = useRef<HTMLHeadingElement>(null);
  const letters = useRef<Letter[] | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const frame = useRef(0);

  // Where each letter sits at rest. Measured when the pointer arrives, not on every move, so a letter
  // swelling and pushing its neighbours doesn't shift the targets under the pointer.
  const measure = (): Letter[] => {
    const lines = textRef.current?.querySelectorAll<HTMLElement>("[data-line]") ?? [];
    return [...lines].flatMap((line) => {
      const { rest, peak, reach } = LINES[Number(line.dataset.line)];
      const fontSize = parseFloat(getComputedStyle(line).fontSize);
      return [...line.children].map((child) => {
        const el = child as HTMLElement;
        const box = el.getBoundingClientRect();
        return { el, x: box.left + box.width / 2, y: box.top + box.height / 2, rest, peak, reach: fontSize * reach };
      });
    });
  };

  const paint = () => {
    frame.current = 0;
    letters.current ??= measure();
    const { x, y } = pointer.current;
    for (const letter of letters.current) {
      const distance = (x - letter.x) ** 2 + (y - letter.y) ** 2;
      const swell = Math.exp(-distance / (2 * letter.reach ** 2));
      letter.el.style.fontWeight = String(Math.round(letter.rest + (letter.peak - letter.rest) * swell));
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    pointer.current = { x: event.clientX, y: event.clientY };
    if (!frame.current) frame.current = requestAnimationFrame(paint);
  };

  // Hand every letter back to its line's resting weight; the CSS transition eases it there.
  const onPointerLeave = () => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    letters.current?.forEach((letter) => letter.el.style.removeProperty("font-weight"));
    letters.current = null;
  };

  return (
    <div className="desktop-welcome">
      <h1 ref={textRef} className="desktop-welcome-text" onPointerMove={onPointerMove} onPointerLeave={onPointerLeave}>
        <span className="sr-only">{FULL_TEXT}</span>
        {LINES.map((line, index) => (
          <span key={line.text} className={line.className} data-line={index} aria-hidden="true">
            {[...line.text].map((char, position) => <span key={position}>{char}</span>)}
          </span>
        ))}
      </h1>
    </div>
  );
}
