import React, { useCallback, useState } from "react";
import PopupMenu, { type PopupMenuEntry } from "../../Common/PopupMenu";

export interface MenuDef {
  label: string;
  entries: PopupMenuEntry[];
}

/**
 * Windows 11 Notepad menu bar: click a title to open its flyout; while one is
 * open, hovering another title switches to it.
 */
export const MenuBar: React.FC<{ menus: MenuDef[] }> = ({ menus }) => {
  const [open, setOpen] = useState<{ index: number; button: HTMLElement } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const box = open?.button.getBoundingClientRect();

  return (
    <div className="notepad-menu-bar" role="menubar" aria-label="Menü çubuğu">
      {menus.map((menu, index) => (
        <button
          key={menu.label}
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={open?.index === index}
          className={`menu-bar-btn${open?.index === index ? " open" : ""}`}
          // The text keeps the focus and its selection while a menu is open.
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) =>
            setOpen(open?.index === index ? null : { index, button: event.currentTarget })
          }
          onPointerEnter={(event) => {
            if (open && open.index !== index) setOpen({ index, button: event.currentTarget });
          }}
        >
          {menu.label}
        </button>
      ))}
      {open && box && (
        <PopupMenu
          key={open.index}
          x={box.left}
          y={box.bottom + 2}
          label={menus[open.index].label}
          entries={menus[open.index].entries}
          anchor={open.button.parentElement ?? open.button}
          onClose={close}
        />
      )}
    </div>
  );
};
