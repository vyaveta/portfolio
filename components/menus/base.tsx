import { useState, type CSSProperties, type MouseEvent, type ReactNode, type Ref } from "react";
import { ChevronRight } from "lucide-react";

type MenuItemProps = {
  children: ReactNode;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  shortcut?: string;
  disabled?: boolean;
  /** A small symbol before the title, as Tahoe draws in its menus. */
  icon?: ReactNode;
  /** Draws the › that marks an item opening a submenu, at the right edge. */
  submenu?: boolean;
  /** Something that's on or off, or one of several: ticked if it's on. */
  checked?: boolean;
};

export function MenuItem({ children, onClick, shortcut, disabled = false, icon, submenu = false, checked }: MenuItemProps) {
  return (
    <li>
      <button type="button" className="mac-menu-item" onClick={onClick} disabled={disabled} aria-pressed={checked}>
        {checked !== undefined && <span className="mac-menu-check" aria-hidden="true">{checked ? "✓" : ""}</span>}
        {icon && <span className="mac-menu-icon" aria-hidden="true">{icon}</span>}
        <span className="mac-menu-label">{children}</span>
        {shortcut && <small>{shortcut}</small>}
        {submenu && <ChevronRight className="mac-menu-submenu" size={13} strokeWidth={2.4} aria-hidden="true" />}
      </button>
    </li>
  );
}

/** Keeps a submenu on the screen: on the other side of its item, or further up, if it would run off. (React may call this
 *  twice for the same menu: the second time has nothing left to move.) */
function fit(menu: HTMLDivElement | null) {
  const item = menu?.parentElement?.getBoundingClientRect();
  if (!menu || !item) return;
  if (item.right + menu.offsetWidth > window.innerWidth - 6) menu.classList.add("is-flipped");
  const over = item.top + menu.offsetTop + menu.offsetHeight - (window.innerHeight - 6);
  if (over > 0) menu.style.top = `${menu.offsetTop - over}px`;
}

/** An item that opens a menu of its own beside it: rest on it, click it, or press the right arrow. */
export function SubMenu({ label, icon, disabled = false, children }: { label: string; icon?: ReactNode; disabled?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <li
      className="mac-submenu"
      onPointerEnter={() => setOpen(!disabled)}
      onPointerLeave={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        // The left arrow comes back out to the item; on the item itself it's left to the menu bar.
        const inside = event.target instanceof Element && event.target.closest(".is-submenu") !== null;
        if (disabled || (event.key === "ArrowLeft" && !inside)) return;
        event.preventDefault();
        event.stopPropagation();
        const item = event.currentTarget;
        setOpen(event.key === "ArrowRight");
        if (event.key === "ArrowLeft") item.querySelector<HTMLElement>(".mac-menu-item")?.focus();
        else requestAnimationFrame(() => item.querySelector<HTMLElement>(".is-submenu .mac-menu-item:not(:disabled)")?.focus());
      }}
    >
      <button type="button" className={`mac-menu-item${open ? " is-open" : ""}`} disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(true)}>
        {icon && <span className="mac-menu-icon" aria-hidden="true">{icon}</span>}
        <span className="mac-menu-label">{label}</span>
        <ChevronRight className="mac-menu-submenu" size={13} strokeWidth={2.4} aria-hidden="true" />
      </button>
      {open && <MenuPopover ref={fit} className="is-submenu">{children}</MenuPopover>}
    </li>
  );
}

/** Up and down through an open menu. Returns whether the key was one of those. */
export function stepThroughMenu(menu: Element | null | undefined, key: string): boolean {
  if (!menu || (key !== "ArrowDown" && key !== "ArrowUp")) return false;
  const focused = document.activeElement;
  // Inside a submenu, only through that; otherwise past any that's open.
  const level = focused?.closest(".is-submenu") ?? menu;
  const items = [...level.querySelectorAll<HTMLElement>(".mac-menu-item:not(:disabled)")].filter((item) => item.closest(".mac-menu-popover") === level);
  const at = items.findIndex((item) => item === focused);
  items[key === "ArrowDown" ? (at + 1) % items.length : (at <= 0 ? items.length : at) - 1]?.focus();
  return true;
}

export function MenuItemGroup({ children }: { children: ReactNode }) {
  return <ul className="mac-menu-group">{children}</ul>;
}

type MenuPopoverProps = { children: ReactNode; className?: string; style?: CSSProperties; ref?: Ref<HTMLDivElement> };

export function MenuPopover({ children, className = "", style, ref }: MenuPopoverProps) {
  return <div ref={ref} className={`mac-menu-popover ${className}`} style={style}>{children}</div>;
}

export function MenuDivider() {
  return <div className="mac-menu-divider" role="separator" />;
}
