import React from "react";
import { useFS } from "../../context/FSContext";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import { setFileClipboard, useFileClipboard } from "../../fileClipboard";
import { useFileActions } from "../../hooks/useFileActions";
import { userPath } from "../../osUser";
import { RECYCLE_BIN, RECYCLE_BIN_APP_ID } from "../../vfs/vfsOps";
import PopupMenu, { type PopupMenuEntry } from "../Common/PopupMenu";
import {
  Add,
  ClipboardPaste,
  Copy,
  Cut,
  FilePlus,
  FolderPlus,
  LayoutDashboard,
  Monitor,
  Open,
  Paintbrush,
  RefreshCw,
  Rename,
  Terminal,
  Trash2,
} from "../Common/FluentIcons";
import { openNode } from "./openNode";

const DESKTOP_PATH = userPath("Desktop");

interface ContextMenuProps {
  x: number;
  y: number;
  /** Selected icons the menu acts on; empty for the desktop background. */
  targets: string[];
  onCreated: (name: string) => void;
  onRenamed: (name: string) => void;
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  targets,
  onCreated,
  onRenamed,
  onClose,
}) => {
  const { fs, createUniqueDirectory, createUniqueFile, getNodeByPath } = useFS();
  const { openApp } = useWindow();
  const { desktopAutoAlign, desktopAlignToGrid, setDesktopAutoAlign, setDesktopAlignToGrid } =
    useSystem();
  const { remove, renameWithPrompt, paste, copyPaths, emptyBin } = useFileActions();
  const clipboard = useFileClipboard();

  if (targets.length === 0) {
    const entries: PopupMenuEntry[] = [
      {
        label: "Görünüm",
        icon: <LayoutDashboard size={16} />,
        items: [
          {
            label: "Simgeleri otomatik düzenle",
            checked: desktopAutoAlign,
            onSelect: () => setDesktopAutoAlign(!desktopAutoAlign),
          },
          {
            label: "Simgeleri kılavuza hizala",
            checked: desktopAlignToGrid,
            onSelect: () => setDesktopAlignToGrid(!desktopAlignToGrid),
          },
        ],
      },
      {
        label: "Yenile",
        icon: <RefreshCw size={16} />,
        shortcut: "F5",
        onSelect: () => window.dispatchEvent(new CustomEvent("desktop-refresh")),
      },
      "separator",
      {
        label: "Yapıştır",
        icon: <ClipboardPaste size={16} />,
        shortcut: "Ctrl+V",
        disabled: !clipboard,
        onSelect: () => paste(DESKTOP_PATH),
      },
      {
        label: "Yeni",
        icon: <Add size={16} />,
        items: [
          {
            label: "Klasör",
            icon: <FolderPlus size={16} />,
            onSelect: () => onCreated(createUniqueDirectory(DESKTOP_PATH, "Yeni klasör")),
          },
          "separator",
          {
            label: "Metin Belgesi",
            icon: <FilePlus size={16} />,
            onSelect: () => onCreated(createUniqueFile(DESKTOP_PATH, "Yeni Metin Belgesi.txt", "")),
          },
        ],
      },
      "separator",
      {
        label: "Görüntü ayarları",
        icon: <Monitor size={16} />,
        onSelect: () => openApp("settings", { tab: "display" }),
      },
      {
        label: "Kişiselleştir",
        icon: <Paintbrush size={16} />,
        onSelect: () => openApp("settings", { tab: "personalization" }),
      },
      "separator",
      {
        label: "Terminalde aç",
        icon: <Terminal size={16} />,
        onSelect: () => openApp("cmd", { initialPath: DESKTOP_PATH }),
      },
    ];
    return <PopupMenu x={x} y={y} label="Masaüstü menüsü" entries={entries} onClose={onClose} />;
  }

  const nodes = targets.flatMap((name) => getNodeByPath([...DESKTOP_PATH, name]) ?? []);
  const isBin = nodes.length === 1 && nodes[0].appId === RECYCLE_BIN_APP_ID;
  const isSingle = targets.length === 1;
  const rename = async () => {
    const next = await renameWithPrompt(DESKTOP_PATH, targets[0]);
    if (next) onRenamed(next);
  };
  const open = {
    label: "Aç",
    icon: <Open size={16} />,
    shortcut: "Enter",
    onSelect: () => nodes.forEach((node) => openNode(node, DESKTOP_PATH, openApp)),
  };

  if (isBin) {
    const isEmpty = Object.keys(fs.children?.[RECYCLE_BIN]?.children ?? {}).length === 0;
    return (
      <PopupMenu
        x={x}
        y={y}
        label={`${targets[0]} menüsü`}
        entries={[
          open,
          "separator",
          {
            label: "Geri Dönüşüm Kutusu'nu boşalt",
            icon: <Trash2 size={16} />,
            disabled: isEmpty,
            onSelect: () => void emptyBin(),
          },
          { label: "Yeniden adlandır", icon: <Rename size={16} />, shortcut: "F2", onSelect: () => void rename() },
        ]}
        onClose={onClose}
      />
    );
  }

  return (
    <PopupMenu
      x={x}
      y={y}
      label={isSingle ? `${targets[0]} menüsü` : `${targets.length} öğe menüsü`}
      strip={[
        {
          label: "Kes",
          icon: <Cut size={16} />,
          shortcut: "Ctrl+X",
          onSelect: () => setFileClipboard({ names: targets, sourcePath: DESKTOP_PATH, action: "cut" }),
        },
        {
          label: "Kopyala",
          icon: <Copy size={16} />,
          shortcut: "Ctrl+C",
          onSelect: () => setFileClipboard({ names: targets, sourcePath: DESKTOP_PATH, action: "copy" }),
        },
        {
          label: "Yeniden adlandır",
          icon: <Rename size={16} />,
          shortcut: "F2",
          disabled: !isSingle,
          onSelect: () => void rename(),
        },
        {
          label: "Sil",
          icon: <Trash2 size={16} />,
          shortcut: "Delete",
          onSelect: () => void remove(DESKTOP_PATH, targets),
        },
      ]}
      entries={[
        open,
        {
          label: "Yol olarak kopyala",
          icon: <Copy size={16} />,
          shortcut: "Ctrl+Shift+C",
          onSelect: () => void copyPaths(DESKTOP_PATH, targets),
        },
      ]}
      onClose={onClose}
    />
  );
};

export default ContextMenu;
