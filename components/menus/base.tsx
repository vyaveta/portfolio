import type { CSSProperties, MouseEvent, ReactNode, Ref } from "react";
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
};

export function MenuItem({ children, onClick, shortcut, disabled = false, icon, submenu = false }: MenuItemProps) {
  return (
    <li>
      <button className="mac-menu-item" onClick={onClick} disabled={disabled}>
        {icon && <span className="mac-menu-icon" aria-hidden="true">{icon}</span>}
        <span className="mac-menu-label">{children}</span>
        {shortcut && <small>{shortcut}</small>}
        {submenu && <ChevronRight className="mac-menu-submenu" size={13} strokeWidth={2.4} aria-hidden="true" />}
      </button>
    </li>
  );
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
