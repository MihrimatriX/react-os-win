import React, { useEffect, useRef, useState } from "react";
import { useFS } from "../../context/FSContext";
import { useWindow } from "../../context/WindowContext";
import {
  RefreshCw,
  FolderPlus,
  FilePlus,
  Settings,
  Check,
  Trash2,
  Edit3,
  ChevronRight,
  LayoutDashboard,
  Monitor,
  Terminal,
  Copy,
  Open,
  Add,
} from "../Common/FluentIcons";
import { useSystem } from "../../context/SystemContext";
import { userPath } from "../../osUser";
import { openNode } from "./openNode";
import "./contextmenu.css";

const DESKTOP_PATH = userPath("Desktop");

interface ContextMenuProps {
  x: number;
  y: number;
  type: "desktop" | "icon";
  targetNodeName?: string;
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  type,
  targetNodeName,
  onClose,
}) => {
  const {
    createUniqueDirectory,
    createUniqueFile,
    renameNode,
    deleteNode,
    getNodeByPath,
  } = useFS();
  const { openApp } = useWindow();
  const { desktopAutoAlign, desktopAlignToGrid, setDesktopAutoAlign, setDesktopAlignToGrid } =
    useSystem();
  const menuRef = useRef<HTMLDivElement>(null);
  const [submenu, setSubmenu] = useState<"view" | "new" | null>(null);
  // Flip submenus to the left near the right screen edge (Win11 behaviour).
  const submenuLeft = x + 248 * 2 + 16 > window.innerWidth;

  // Close context menu if clicked outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [onClose]);

  useEffect(() => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(".context-menu-item") ??
        [],
    );
    items.forEach((item) => {
      item.tabIndex = 0;
      item.setAttribute("role", "menuitem");
    });
    items[0]?.focus();
  }, [type]);

  const handleRefresh = () => {
    window.dispatchEvent(new CustomEvent("desktop-refresh"));
    onClose();
  };

  const handleNewFolder = () => {
    const name = `Yeni Klasör`;
    createUniqueDirectory(DESKTOP_PATH, name);
    onClose();
  };

  const handleNewFile = () => {
    const name = `yeni_belge.txt`;
    createUniqueFile(DESKTOP_PATH, name, "");
    onClose();
  };

  const handleDisplaySettings = () => {
    openApp("settings", { tab: "system" });
    onClose();
  };

  const handleOpenTerminal = () => {
    openApp("cmd");
    onClose();
  };

  const handleCopyPath = () => {
    if (targetNodeName) {
      const path = [...DESKTOP_PATH, targetNodeName].join("\\");
      void navigator.clipboard?.writeText(`"${path}"`).catch(() => undefined);
    }
    onClose();
  };

  const handlePersonalize = () => {
    openApp("settings", { tab: "personalization" });
    onClose();
  };

  // ICON CONTEXT MENU ACTIONS
  const handleOpenIcon = () => {
    if (!targetNodeName) return;
    const node = getNodeByPath([...DESKTOP_PATH, targetNodeName]);
    if (!node) return;
    openNode(node, DESKTOP_PATH, openApp);
    onClose();
  };

  const handleDeleteIcon = () => {
    if (!targetNodeName) return;
    if (
      confirm(`"${targetNodeName}" öğesini silmek istediğinizden emin misiniz?`)
    ) {
      deleteNode(DESKTOP_PATH, targetNodeName);
    }
    onClose();
  };

  const handleRenameIcon = () => {
    if (!targetNodeName) return;
    const node = getNodeByPath([...DESKTOP_PATH, targetNodeName]);
    if (!node) return;

    const newName = prompt(
      `"${targetNodeName}" öğesini yeniden adlandır:`,
      targetNodeName,
    );
    if (newName && newName.trim() && newName.trim() !== targetNodeName) {
      const trimmed = newName.trim();
      const desktop = getNodeByPath(DESKTOP_PATH);
      if (desktop?.children?.[trimmed]) {
        alert(`"${trimmed}" adında bir öğe zaten var.`);
      } else {
        renameNode(DESKTOP_PATH, targetNodeName, trimmed);
      }
    }
    onClose();
  };

  const submenuProps = (id: "view" | "new") => ({
    className: `context-menu-item context-menu-item-with-submenu ${submenu === id ? "submenu-open" : ""}`,
    onMouseEnter: () => setSubmenu(id),
    onClick: () => setSubmenu(id),
    "aria-haspopup": "menu" as const,
    "aria-expanded": submenu === id,
  });

  return (
    <div
      ref={menuRef}
      className="context-menu glass"
      style={{
        top: `${Math.max(8, Math.min(y, window.innerHeight - (type === "desktop" ? 300 : 230)))}px`,
        left: `${Math.max(8, Math.min(x, window.innerWidth - 250))}px`,
      }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(event) => {
        const items = Array.from(
          menuRef.current?.querySelectorAll<HTMLElement>(
            ".context-menu-item",
          ) ?? [],
        );
        const currentIndex = items.indexOf(event.target as HTMLElement);
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const direction = event.key === "ArrowDown" ? 1 : -1;
          items[(currentIndex + direction + items.length) % items.length]?.focus();
        } else if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          (event.target as HTMLElement).click();
        }
      }}
      role="menu"
      aria-label={type === "desktop" ? "Masaüstü menüsü" : "Öğe menüsü"}
    >
      {type === "desktop" ? (
        <>
          <div {...submenuProps("view")}>
            <LayoutDashboard size={16} className="context-menu-icon" />
            <span>Görünüm</span>
            <ChevronRight size={12} className="context-menu-chevron" />
            {submenu === "view" && (
              <div
                className={`context-menu glass context-submenu ${submenuLeft ? "flip" : ""}`}
                role="menu"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  className={`context-menu-item ${desktopAutoAlign ? "is-checked" : ""}`}
                  onClick={() => {
                    setDesktopAutoAlign(!desktopAutoAlign);
                    onClose();
                  }}
                >
                  <Check size={16} className="context-menu-icon context-menu-check" />
                  <span>Simgeleri otomatik düzenle</span>
                </div>
                <div
                  className={`context-menu-item ${desktopAlignToGrid ? "is-checked" : ""}`}
                  onClick={() => {
                    setDesktopAlignToGrid(!desktopAlignToGrid);
                    onClose();
                  }}
                >
                  <Check size={16} className="context-menu-icon context-menu-check" />
                  <span>Simgeleri kılavuza hizala</span>
                </div>
              </div>
            )}
          </div>

          <div
            className="context-menu-item"
            onClick={handleRefresh}
            onMouseEnter={() => setSubmenu(null)}
          >
            <RefreshCw size={16} className="context-menu-icon" />
            <span>Yenile</span>
          </div>

          <div className="context-menu-separator" />

          <div {...submenuProps("new")}>
            <Add size={16} className="context-menu-icon" />
            <span>Yeni</span>
            <ChevronRight size={12} className="context-menu-chevron" />
            {submenu === "new" && (
              <div
                className={`context-menu glass context-submenu ${submenuLeft ? "flip" : ""}`}
                role="menu"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="context-menu-item" onClick={handleNewFolder}>
                  <FolderPlus size={16} className="context-menu-icon" />
                  <span>Klasör</span>
                </div>
                <div className="context-menu-separator" />
                <div className="context-menu-item" onClick={handleNewFile}>
                  <FilePlus size={16} className="context-menu-icon" />
                  <span>Metin Belgesi</span>
                </div>
              </div>
            )}
          </div>

          <div className="context-menu-separator" />

          <div
            className="context-menu-item"
            onClick={handleDisplaySettings}
            onMouseEnter={() => setSubmenu(null)}
          >
            <Monitor size={16} className="context-menu-icon" />
            <span>Görüntü ayarları</span>
          </div>

          <div className="context-menu-item" onClick={handlePersonalize}>
            <Settings size={16} className="context-menu-icon" />
            <span>Kişiselleştir</span>
          </div>

          <div className="context-menu-separator" />

          <div className="context-menu-item" onClick={handleOpenTerminal}>
            <Terminal size={16} className="context-menu-icon" />
            <span>Terminalde aç</span>
          </div>
        </>
      ) : (
        <>
          {/* Win11: common commands as an icon strip at the top */}
          <div className="context-menu-strip" role="group" aria-label="Komutlar">
            <button
              type="button"
              className="context-menu-strip-btn"
              onClick={handleRenameIcon}
              title="Yeniden adlandır"
              aria-label="Yeniden adlandır"
            >
              <Edit3 size={16} />
            </button>
            <button
              type="button"
              className="context-menu-strip-btn"
              onClick={handleDeleteIcon}
              title="Sil"
              aria-label="Sil"
            >
              <Trash2 size={16} />
            </button>
          </div>

          <div className="context-menu-separator" />

          <div className="context-menu-item" onClick={handleOpenIcon}>
            <Open size={16} className="context-menu-icon" />
            <span>Aç</span>
            <span className="context-menu-shortcut">Enter</span>
          </div>

          <div className="context-menu-item" onClick={handleCopyPath}>
            <Copy size={16} className="context-menu-icon" />
            <span>Yol olarak kopyala</span>
            <span className="context-menu-shortcut">Ctrl+Shift+C</span>
          </div>
        </>
      )}
    </div>
  );
};
export default ContextMenu;
