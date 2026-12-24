import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight } from "./FluentIcons";
import "../Desktop/contextmenu.css";

export interface PopupMenuItem {
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  disabled?: boolean;
  /** Set for toggles; shows a check mark when true. */
  checked?: boolean;
  onSelect?: () => void;
  items?: PopupMenuEntry[];
}

export type PopupMenuEntry = PopupMenuItem | "separator";

interface PopupMenuProps {
  x: number;
  y: number;
  label: string;
  /** Icon-only commands along the top, as in Windows 11's file menu. */
  strip?: PopupMenuItem[];
  entries: PopupMenuEntry[];
  /** Button that opened the menu; pressing it again is left to that button. */
  anchor?: HTMLElement;
  onClose: () => void;
}

const MENU_WIDTH = 248;
const EDGE = 8;

const rowsOf = (menu: Element | null) =>
  Array.from(menu?.querySelectorAll<HTMLElement>(":scope > .context-menu-row > button:not(:disabled)") ?? []);

/** Keeps a menu on screen once its real size is known. */
const fitOnScreen = (element: HTMLElement | null) => {
  if (!element) return;
  const box = element.getBoundingClientRect();
  const below = box.bottom - (window.innerHeight - EDGE);
  const beside = box.right - (window.innerWidth - EDGE);
  if (below > 0) element.style.marginTop = `${-Math.min(below, box.top - EDGE)}px`;
  if (beside > 0) element.style.marginLeft = `${-Math.min(beside, box.left - EDGE)}px`;
};

const MenuRows: React.FC<{
  entries: PopupMenuEntry[];
  flip: boolean;
  onClose: () => void;
}> = ({ entries, flip, onClose }) => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  return (
    <>
      {entries.map((entry, index) => {
        if (entry === "separator") {
          return <div key={index} className="context-menu-separator" role="separator" />;
        }
        const isOpen = openIndex === index;
        return (
          <div key={index} className="context-menu-row">
            <button
              type="button"
              role={entry.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={entry.checked}
              aria-haspopup={entry.items ? "menu" : undefined}
              aria-expanded={entry.items ? isOpen : undefined}
              disabled={entry.disabled}
              className={`context-menu-item${isOpen ? " submenu-open" : ""}${entry.checked ? " is-checked" : ""}`}
              onMouseEnter={() => setOpenIndex(entry.items ? index : null)}
              onClick={() => {
                if (entry.items) {
                  setOpenIndex(index);
                  return;
                }
                onClose();
                entry.onSelect?.();
              }}
              onKeyDown={(event) => {
                if (event.key !== "ArrowRight" || !entry.items) return;
                event.preventDefault();
                event.stopPropagation();
                const row = event.currentTarget.parentElement;
                setOpenIndex(index);
                requestAnimationFrame(() => rowsOf(row?.querySelector(".context-submenu") ?? null)[0]?.focus());
              }}
            >
              <span className="context-menu-icon-slot" aria-hidden="true">
                {entry.checked === undefined ? entry.icon : <Check size={16} className="context-menu-check" />}
              </span>
              <span>{entry.label}</span>
              {entry.shortcut && <span className="context-menu-shortcut">{entry.shortcut}</span>}
              {entry.items && <ChevronRight size={12} className="context-menu-chevron" />}
            </button>
            {entry.items && isOpen && (
              <div
                ref={fitOnScreen}
                className={`context-menu glass context-submenu${flip ? " flip" : ""}`}
                role="menu"
                aria-label={entry.label}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft") return;
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.parentElement?.querySelector("button")?.focus();
                  setOpenIndex(null);
                }}
              >
                <MenuRows entries={entry.items} flip={flip} onClose={onClose} />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};

/** Windows 11 context menu at a screen position, above every window. */
export const PopupMenu: React.FC<PopupMenuProps> = ({ x, y, label, strip, entries, anchor, onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    fitOnScreen(menu);
    const opener = document.activeElement as HTMLElement | null;
    menu.focus({ preventScroll: true });
    return () => {
      // Give the focus back unless the chosen command moved it on.
      const now = document.activeElement;
      if (!now || now === document.body || menu.contains(now)) opener?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !anchor?.contains(target)) onClose();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    // Clicking into an iframe or leaving the page blurs the window instead.
    window.addEventListener("blur", onClose);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("blur", onClose);
      window.removeEventListener("resize", onClose);
    };
  }, [anchor, onClose]);

  const left = Math.max(EDGE, Math.min(x, window.innerWidth - MENU_WIDTH - EDGE));

  return createPortal(
    <div
      ref={menuRef}
      className="context-menu glass popup-menu"
      style={{ left, top: Math.max(EDGE, y) }}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      onContextMenu={(event) => event.preventDefault()}
      // React bubbles through the portal: keep events from the opener below.
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" || event.key === "Tab") {
          event.preventDefault();
          onClose();
          return;
        }
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const target = event.target as HTMLElement;
        const rows = rowsOf(target.closest(".context-menu"));
        const index = rows.indexOf(target);
        rows[index < 0 && step < 0 ? rows.length - 1 : (index + step + rows.length) % rows.length]?.focus();
      }}
    >
      {strip && (
        <>
          <div className="context-menu-strip" role="group" aria-label="Komutlar">
            {strip.map((item) => (
              <button
                key={item.label}
                type="button"
                className="context-menu-strip-btn"
                title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
                aria-label={item.label}
                disabled={item.disabled}
                onClick={() => {
                  onClose();
                  item.onSelect?.();
                }}
              >
                {item.icon}
              </button>
            ))}
          </div>
          <div className="context-menu-separator" role="separator" />
        </>
      )}
      <MenuRows entries={entries} flip={left + MENU_WIDTH * 2 + 16 > window.innerWidth} onClose={onClose} />
    </div>,
    document.body,
  );
};

export default PopupMenu;
