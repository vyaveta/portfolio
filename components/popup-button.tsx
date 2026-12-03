"use client";

// A macOS pop-up button: a rounded button with ⌃⌄ arrows that opens a translucent menu over itself,
// with the chosen item lined up on the button and a ✓ beside it. Used instead of <select>, whose open
// list is drawn by the browser and can't be styled.

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronsUpDown } from "lucide-react";

export type PopUpItem = { value: string; label: string; group?: string };

type PopUpButtonProps = {
  value: string;
  items: PopUpItem[];
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
};

const EDGE = 8;

export default function PopUpButton({ value, items, onChange, ariaLabel, className = "" }: PopUpButtonProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(0, items.findIndex((item) => item.value === value));
  const selected = items[selectedIndex];

  const show = () => { setActive(selectedIndex); setOpen(true); };
  const close = (refocus = true) => { setOpen(false); if (refocus) buttonRef.current?.focus(); };
  const choose = (index: number) => { const item = items[index]; if (item) onChange(item.value); close(); };

  // Place the menu over the button with the chosen item on top of it, kept inside the screen.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const button = buttonRef.current;
    if (!open || !menu || !button) return;
    const rect = button.getBoundingClientRect();
    menu.style.minWidth = `${rect.width + 16}px`;
    menu.style.maxHeight = `${window.innerHeight - EDGE * 2}px`;
    const row = menu.querySelector<HTMLElement>(`[data-index="${selectedIndex}"]`);
    const rowCentre = row ? row.offsetTop + row.offsetHeight / 2 : 0;
    const top = Math.min(Math.max(EDGE, rect.top + rect.height / 2 - rowCentre), window.innerHeight - menu.offsetHeight - EDGE);
    const left = Math.min(Math.max(EDGE, rect.left - 8), window.innerWidth - menu.offsetWidth - EDGE);
    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;
    menu.focus({ preventScroll: true });
  }, [open, selectedIndex]);

  // Keep the highlighted row visible when moving with the arrow keys.
  useEffect(() => {
    if (open) menuRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  // Close on a click elsewhere, or when the page scrolls or resizes under the menu.
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    const dismiss = () => setOpen(false);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", outside, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("blur", dismiss);
    };
  }, [open]);

  const onButtonKey = (event: KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(event.key)) { event.preventDefault(); show(); }
  };

  const onMenuKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setActive((index) => Math.min(items.length - 1, index + 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => Math.max(0, index - 1)); }
    else if (event.key === "Home") { event.preventDefault(); setActive(0); }
    else if (event.key === "End") { event.preventDefault(); setActive(items.length - 1); }
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(active); }
    else if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "Tab") close(false);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`popup-button ${open ? "is-open" : ""} ${className}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : show())}
        onKeyDown={onButtonKey}
      >
        <span className="popup-button-label">{selected?.label ?? ""}</span>
        <span className="popup-button-arrows" aria-hidden="true"><ChevronsUpDown size={11} strokeWidth={2.6} /></span>
      </button>
      {open && createPortal(
        <div ref={menuRef} className="popup-menu" role="listbox" aria-label={ariaLabel} tabIndex={-1} onKeyDown={onMenuKey}
          aria-activedescendant={`popup-item-${active}`}>
          {items.map((item, index) => {
            const newGroup = item.group && item.group !== items[index - 1]?.group;
            return (
              <Fragment key={item.value}>
                {newGroup && index > 0 && <div className="popup-menu-separator" role="separator" />}
                {newGroup && <div className="popup-menu-heading" role="presentation">{item.group}</div>}
                <div
                  id={`popup-item-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={item.value === value}
                  className={`popup-menu-item${index === active ? " is-active" : ""}`}
                  onPointerMove={() => { if (active !== index) setActive(index); }}
                  onClick={() => choose(index)}
                >
                  <span className="popup-menu-check">{item.value === value && <Check size={12} strokeWidth={3} />}</span>
                  {item.label}
                </div>
              </Fragment>
            );
          })}
        </div>,
        document.body,
      )}
    </>
  );
}
