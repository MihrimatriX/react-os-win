import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Checkmark } from "../../Common/FluentIcons";

export type MenuItemDef =
  | { separator: true }
  | {
      separator?: false;
      label: string;
      shortcut?: string;
      checked?: boolean;
      disabled?: boolean;
      onClick: () => void;
    };

export interface MenuDef {
  label: string;
  items: MenuItemDef[];
}

/**
 * Windows 11 Notepad menu bar: click a title to open its flyout; while one is
 * open, hovering another title switches to it.
 */
export const MenuBar: React.FC<{ menus: MenuDef[] }> = ({ menus }) => {
  const [open, setOpen] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<{ left: number; top: number } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);

  // The flyout lives in a portal so it can extend past the window edge.
  const openMenu = (index: number | null, button?: HTMLElement) => {
    setOpen(index);
    if (index !== null && button) {
      const rect = button.getBoundingClientRect();
      setAnchor({ left: rect.left, top: rect.bottom + 2 });
    }
  };

  useEffect(() => {
    if (open === null) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!barRef.current?.contains(target) && !flyoutRef.current?.contains(target)) {
        setOpen(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div className="notepad-menu-bar" ref={barRef} role="menubar">
      {menus.map((menu, index) => (
        <div key={menu.label} className="np-menu-root">
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === index}
            className={`menu-bar-btn${open === index ? " open" : ""}`}
            onClick={(event) => openMenu(open === index ? null : index, event.currentTarget)}
            onPointerEnter={(event) => {
              if (open !== null && open !== index) openMenu(index, event.currentTarget);
            }}
          >
            {menu.label}
          </button>
          {open === index && anchor && createPortal(
            <div
              ref={flyoutRef}
              className="np-menu"
              role="menu"
              aria-label={menu.label}
              style={{ left: anchor.left, top: anchor.top }}
            >
              {menu.items.map((item, i) =>
                item.separator ? (
                  <div key={`sep-${i}`} className="np-menu-sep" role="separator" />
                ) : (
                  <button
                    type="button"
                    key={item.label}
                    role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
                    aria-checked={item.checked}
                    className="np-menu-item"
                    disabled={item.disabled}
                    onClick={() => {
                      setOpen(null);
                      item.onClick();
                    }}
                  >
                    <span className="np-menu-check">
                      {item.checked && <Checkmark size={14} />}
                    </span>
                    <span className="np-menu-label">{item.label}</span>
                    {item.shortcut && <span className="np-menu-shortcut">{item.shortcut}</span>}
                  </button>
                ),
              )}
            </div>,
            document.body,
          )}
        </div>
      ))}
    </div>
  );
};
