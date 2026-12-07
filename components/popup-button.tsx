"use client";

// macOS menu buttons, used instead of <select>, whose open list is drawn by the browser and can't be styled.
//  - PopUpButton: a rounded button with ⌃⌄ arrows showing the chosen item. Its menu opens over the
//    button, with the chosen item lined up on it and a ✓ beside it.
//  - PullDownButton: a toolbar button (an icon and a chevron) whose menu drops below it, like the
//    Group/Sort button in Finder's toolbar.

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronsUpDown } from "lucide-react";

export type PopUpItem = { value: string; label: string; group?: string };

type MenuButtonProps = {
  value: string;
  items: PopUpItem[];
  onChange: (value: string) => void;
  ariaLabel: string;
  /** "over": the menu covers the button, chosen item on top of it. "below": the menu drops under it. */
  placement: "over" | "below";
  buttonClassName: string;
  /** A title row at the top of the menu ("Sort By"). */
  heading?: string;
  title?: string;
  children: ReactNode;
};

const EDGE = 8;

function MenuButton({ value, items, onChange, ariaLabel, placement, buttonClassName, heading, title, children }: MenuButtonProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const idPrefix = useId();
  const selectedIndex = Math.max(0, items.findIndex((item) => item.value === value));

  const show = () => { setActive(selectedIndex); setOpen(true); };
  const close = (refocus = true) => { setOpen(false); if (refocus) buttonRef.current?.focus(); };
  const choose = (index: number) => { const item = items[index]; if (item) onChange(item.value); close(); };

  // Place the menu, kept inside the screen.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const button = buttonRef.current;
    if (!open || !menu || !button) return;
    const rect = button.getBoundingClientRect();
    menu.style.maxHeight = `${window.innerHeight - EDGE * 2}px`;
    let top: number;
    let left: number;
    if (placement === "over") {
      menu.style.minWidth = `${rect.width + 16}px`;
      const row = menu.querySelector<HTMLElement>(`[data-index="${selectedIndex}"]`);
      const rowCentre = row ? row.offsetTop + row.offsetHeight / 2 : 0;
      top = rect.top + rect.height / 2 - rowCentre;
      left = rect.left - 8;
    } else {
      menu.style.minWidth = `${Math.max(rect.width, 150)}px`;
      top = rect.bottom + 5;
      left = rect.left;
    }
    menu.style.top = `${Math.min(Math.max(EDGE, top), window.innerHeight - menu.offsetHeight - EDGE)}px`;
    menu.style.left = `${Math.min(Math.max(EDGE, left), window.innerWidth - menu.offsetWidth - EDGE)}px`;
    menu.focus({ preventScroll: true });
  }, [open, selectedIndex, placement]);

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
        className={`${buttonClassName}${open ? " is-open" : ""}`}
        aria-label={ariaLabel}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : show())}
        onKeyDown={onButtonKey}
      >
        {children}
      </button>
      {open && createPortal(
        // React bubbles events from a portal to its React parents. Stop them here, so a menu opened from a
        // window's title bar doesn't start dragging the window when an item is pressed.
        <div ref={menuRef} className={`popup-menu is-${placement}`} role="listbox" aria-label={ariaLabel} tabIndex={-1} onKeyDown={onMenuKey}
          aria-activedescendant={`${idPrefix}-${active}`} data-no-drag
          onPointerDown={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
          {heading && <div className="popup-menu-title" role="presentation">{heading}</div>}
          {items.map((item, index) => {
            const newGroup = item.group && item.group !== items[index - 1]?.group;
            return (
              <Fragment key={item.value}>
                {newGroup && index > 0 && <div className="popup-menu-separator" role="separator" />}
                {newGroup && <div className="popup-menu-heading" role="presentation">{item.group}</div>}
                <div
                  id={`${idPrefix}-${index}`}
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

type PopUpButtonProps = { value: string; items: PopUpItem[]; onChange: (value: string) => void; ariaLabel: string; className?: string };

export default function PopUpButton({ className = "", ...props }: PopUpButtonProps) {
  const selected = props.items.find((item) => item.value === props.value) ?? props.items[0];
  return (
    <MenuButton {...props} placement="over" buttonClassName={`popup-button ${className}`}>
      <span className="popup-button-label">{selected?.label ?? ""}</span>
      <span className="popup-button-arrows" aria-hidden="true"><ChevronsUpDown size={11} strokeWidth={2.6} /></span>
    </MenuButton>
  );
}

type PullDownButtonProps = PopUpButtonProps & { heading?: string; children: ReactNode };

export function PullDownButton({ className = "", heading, children, ...props }: PullDownButtonProps) {
  return (
    <MenuButton {...props} placement="below" heading={heading} title={props.ariaLabel} buttonClassName={`pulldown-button ${className}`}>
      {children}
    </MenuButton>
  );
}
