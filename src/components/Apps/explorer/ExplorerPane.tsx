import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useFS } from "../../../context/FSContext";
import { useSystem } from "../../../context/SystemContext";
import { useWindow } from "../../../context/WindowContext";
import { osAlert } from "../../../dialogs";
import { setFileClipboard, useFileClipboard } from "../../../fileClipboard";
import { endFileDrag, startFileDrag, useFileActions } from "../../../hooks/useFileActions";
import { userPath } from "../../../osUser";
import { foldForSearch } from "../../../turkish";
import { HOME, QUICK_ACCESS, THIS_PC, locationTitle, samePath } from "../../../vfs/places";
import { RECYCLE_BIN } from "../../../vfs/vfsOps";
import { isNodeInstalled, nodeLocation, openNode } from "../../Desktop/openNode";
import {
  Add,
  ArrowLeft,
  ArrowRight,
  ArrowSort,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Cut,
  Delete,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Info,
  MoreHorizontal,
  Open,
  Pin,
  Refresh,
  Rename,
  Search,
  SelectAll,
  Share,
  Terminal,
  Undo,
  ViewDetails,
  ViewGrid,
  ViewList,
} from "../../Common/FluentIcons";
import PopupMenu, { type PopupMenuEntry, type PopupMenuItem } from "../../Common/PopupMenu";
import { ItemIcon, PlaceIcon } from "./PlaceIcon";
import {
  DISK_USAGE,
  describeItems,
  folderStats,
  formatBytes,
  formatDate,
  formatSize,
  isRecycleBinPath,
  itemDate,
  makeItem,
  nodeSize,
  recentFiles,
  resolveAddress,
  searchItems,
  sortItems,
  typeLabel,
  type ExplorerItem,
  type SortKey,
  type SortState,
  type ViewMode,
} from "./explorerModel";

interface Props {
  initialPath: string[];
  isActive: boolean;
  view: ViewMode;
  setView: (view: ViewMode) => void;
  sort: SortState;
  setSort: (sort: SortState) => void;
  detailsPane: boolean;
  toggleDetailsPane: () => void;
  onLocationChange: (path: string[]) => void;
  onOpenInNewTab: (path: string[]) => void;
}

const VIEW_OPTIONS: { mode: ViewMode; label: string; icon: React.ReactNode }[] = [
  { mode: "large", label: "Büyük simgeler", icon: <ViewGrid size={16} /> },
  { mode: "medium", label: "Orta boyutlu simgeler", icon: <ViewGrid size={16} /> },
  { mode: "list", label: "Liste", icon: <ViewList size={16} /> },
  { mode: "details", label: "Ayrıntılar", icon: <ViewDetails size={16} /> },
];

const ICON_SIZES: Record<ViewMode, number> = { large: 64, medium: 40, list: 16, details: 16 };

type MenuKind = "new" | "sort" | "view" | "more" | "items" | "background";

interface MenuState {
  kind: MenuKind;
  x: number;
  y: number;
  anchor?: HTMLElement;
}

interface Column {
  label: string;
  sortKey?: SortKey;
  text: (item: ExplorerItem) => string;
  className?: string;
}

interface Section {
  title?: string;
  layout: "tiles" | "table" | ViewMode;
  columns?: Column[];
  items: ExplorerItem[];
  empty?: string;
}

const NAME_COLUMN: Column = { label: "Ad", sortKey: "name", text: (item) => item.label };
const DATE_COLUMN: Column = {
  label: "Değiştirme tarihi",
  sortKey: "date",
  text: (item) => formatDate(item.node.updatedAt),
};
const TYPE_COLUMN: Column = { label: "Tür", sortKey: "type", text: (item) => typeLabel(item.node) };
const SIZE_COLUMN: Column = {
  label: "Boyut",
  sortKey: "size",
  text: (item) => formatSize(nodeSize(item.node)),
  className: "ex-td-size",
};
const PLACE_COLUMN: Column = { label: "Dosya konumu", text: (item) => locationTitle(item.path) };

const FOLDER_COLUMNS = [NAME_COLUMN, DATE_COLUMN, TYPE_COLUMN, SIZE_COLUMN];
const SEARCH_COLUMNS = [NAME_COLUMN, PLACE_COLUMN, DATE_COLUMN, SIZE_COLUMN];
const RECENT_COLUMNS = [NAME_COLUMN, DATE_COLUMN, PLACE_COLUMN];
const BIN_COLUMNS: Column[] = [
  NAME_COLUMN,
  { label: "Özgün konum", text: (item) => item.node.trashed?.from.join("\\") ?? "" },
  { ...DATE_COLUMN, label: "Silinme tarihi", text: (item) => formatDate(itemDate(item.node)) },
  SIZE_COLUMN,
];

const itemTooltip = ({ label, node, path }: ExplorerItem) =>
  [
    label,
    `Tür: ${typeLabel(node)}`,
    nodeSize(node) !== null && `Boyut: ${formatSize(nodeSize(node))}`,
    `Konum: ${(node.trashed?.from ?? path).join("\\") || THIS_PC}`,
    `Değiştirme tarihi: ${formatDate(node.updatedAt)}`,
  ]
    .filter(Boolean)
    .join("\n");

const IconButton: React.FC<{
  label: string;
  icon: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}> = ({ label, icon, disabled, onClick }) => (
  <button
    type="button"
    className="ex-cmd-icon"
    title={label}
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
  >
    {icon}
  </button>
);

/** One File Explorer tab: its own location, history, selection and search. */
export const ExplorerPane: React.FC<Props> = ({
  initialPath,
  isActive,
  view,
  setView,
  sort,
  setSort,
  detailsPane,
  toggleDetailsPane,
  onLocationChange,
  onOpenInNewTab,
}) => {
  const {
    fs,
    createUniqueFile,
    createUniqueDirectory,
    getNodeByPath,
    restoreFromRecycleBin,
  } = useFS();
  const { openApp } = useWindow();
  const { installedAppIds } = useSystem();
  const actions = useFileActions();
  const clipboard = useFileClipboard();

  const [history, setHistory] = useState<string[][]>([initialPath]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentPath = history[historyIndex];
  const [selected, setSelected] = useState<string[]>([]);
  /** Item the arrow keys start from, and the fixed end of a Shift selection. */
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [anchorKey, setAnchorKey] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [searchVal, setSearchVal] = useState("");
  const [editingAddress, setEditingAddress] = useState(false);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const idPrefix = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typedRef = useRef({ text: "", at: 0 });

  const isHome = currentPath.length === 0;
  const isThisPC = samePath(currentPath, [THIS_PC]);
  const inBin = isRecycleBinPath(currentPath);
  const isVirtual = isHome || isThisPC;
  const cwdNode = isVirtual ? null : getNodeByPath(currentPath);
  const title = locationTitle(currentPath);
  const canCreate = cwdNode?.type === "dir" && !inBin;

  useEffect(() => {
    if (!isActive) return;
    onLocationChange(currentPath);
    // Arrow keys and shortcuts work right after opening a folder.
    const content = contentRef.current;
    if (content?.closest(".window-container.active")) content.focus({ preventScroll: true });
    content?.scrollTo(0, 0);
  }, [isActive, currentPath, onLocationChange]);

  // ── Data ─────────────────────────────────────────────────────────────────
  const query = searchVal.trim();
  const isShown = (item: ExplorerItem) => isNodeInstalled(item.node, installedAppIds);
  const placeItems = (paths: string[][]) =>
    paths.flatMap((path) => {
      const node = getNodeByPath(path);
      return node ? [makeItem(node, path.slice(0, -1))] : [];
    });

  const readSections = (): Section[] => {
    if (query) {
      const root = isHome ? userPath() : isThisPC ? ["C:"] : currentPath;
      const node = getNodeByPath(root);
      // Folders in the bin cannot be opened, so only the deleted items count.
      const found = (node ? searchItems(node, root, query) : []).filter(
        (item) => !inBin || samePath(item.path, root),
      );
      return [
        {
          layout: view,
          columns: inBin ? BIN_COLUMNS : SEARCH_COLUMNS,
          items: sortItems(found.filter(isShown), sort),
          empty: "Arama ölçütlerinizle eşleşen öğe yok.",
        },
      ];
    }
    if (isHome) {
      return [
        { title: "Hızlı erişim", layout: "tiles", items: placeItems(QUICK_ACCESS) },
        {
          title: "Son kullanılan",
          layout: "table",
          columns: RECENT_COLUMNS,
          items: recentFiles(QUICK_ACCESS.map((path) => ({ path, node: getNodeByPath(path) }))).map(
            ({ node, path }) => makeItem(node, path),
          ),
          empty: "Son kullanılan dosya yok.",
        },
      ];
    }
    if (isThisPC) {
      return [
        { title: "Klasörler", layout: "tiles", items: placeItems(QUICK_ACCESS) },
        { title: "Cihazlar ve sürücüler", layout: "tiles", items: placeItems([["C:"]]) },
      ];
    }
    return [
      {
        layout: view,
        columns: inBin ? BIN_COLUMNS : FOLDER_COLUMNS,
        items: sortItems(
          Object.values(cwdNode?.children ?? {})
            .map((node) => makeItem(node, currentPath))
            .filter(isShown),
          sort,
        ),
        empty: !cwdNode
          ? "Bu konum artık yok. Taşınmış veya silinmiş olabilir."
          : inBin
            ? "Geri Dönüşüm Kutusu boş."
            : "Bu klasör boş.",
      },
    ];
  };

  const sections = readSections();
  const items = sections.flatMap((section) =>
    section.title && collapsed.includes(section.title) ? [] : section.items,
  );
  const targets = items.filter((item) => selected.includes(item.key));
  const names = targets.map((item) => item.node.name);
  // Commands act within one folder; search results can come from several.
  const parent =
    targets.length > 0 && targets.every((item) => samePath(item.path, targets[0].path))
      ? targets[0].path
      : null;
  const selectedBytes = targets.reduce((sum, item) => sum + (nodeSize(item.node) ?? 0), 0);
  const hasFiles = targets.some((item) => item.node.type === "file");

  // ── Navigation ───────────────────────────────────────────────────────────
  const resetView = () => {
    setSelected([]);
    setFocusedKey(null);
    setAnchorKey(null);
    setRenaming(null);
    setSearchVal("");
    setEditingAddress(false);
  };

  const navigateTo = (path: string[]) => {
    resetView();
    if (samePath(path, currentPath)) return;
    const next = [...history.slice(0, historyIndex + 1), path];
    setHistory(next);
    setHistoryIndex(next.length - 1);
  };

  const go = (step: 1 | -1) => {
    const index = historyIndex + step;
    if (index < 0 || index >= history.length) return;
    setHistoryIndex(index);
    resetView();
  };

  const goUp = () => {
    if (isHome) return;
    if (isThisPC || inBin) navigateTo([]);
    else navigateTo(currentPath.length === 1 ? [THIS_PC] : currentPath.slice(0, -1));
  };

  const refresh = () => {
    contentRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], 150);
  };

  const goToAddress = (text: string) => {
    const path = resolveAddress(fs, text);
    if (!path) {
      void osAlert(
        "Dosya Gezgini",
        `Windows "${text.trim()}" öğesini bulamıyor. Yazımı denetleyin ve yeniden deneyin.`,
      );
      return;
    }
    setEditingAddress(false);
    const node = getNodeByPath(path);
    if (path.length > 1 && node && node.type !== "dir") openNode(node, path.slice(0, -1), openApp);
    else navigateTo(path);
  };

  const showProperties = (shown: ExplorerItem[]) => {
    if (shown.length === 0) return;
    void osAlert(
      shown.length === 1 ? `${shown[0].label} özellikleri` : `${shown.length} öğenin özellikleri`,
      describeItems(shown),
    );
  };

  const openItems = (opened: ExplorerItem[]) => {
    // Items in the bin cannot be opened, only looked at or restored.
    if (inBin) return showProperties(opened);
    const [first] = opened;
    if (!first) return;
    const location = nodeLocation(first.node, first.path);
    if (opened.length === 1 && location) navigateTo(location);
    else
      opened.forEach(({ node, path }) => {
        const place = nodeLocation(node, path);
        if (place) onOpenInNewTab(place);
        else openNode(node, path, openApp);
      });
  };

  // ── Selection ────────────────────────────────────────────────────────────
  const elementOf = (key: string) =>
    contentRef.current?.querySelector<HTMLElement>(`[data-item-key="${CSS.escape(key)}"]`);

  const selectOnly = (key: string) => {
    setSelected([key]);
    setFocusedKey(key);
    setAnchorKey(key);
  };

  const selectTo = (key: string) => {
    const from = Math.max(0, items.findIndex((item) => item.key === (anchorKey ?? focusedKey)));
    const to = items.findIndex((item) => item.key === key);
    setSelected(items.slice(Math.min(from, to), Math.max(from, to) + 1).map((item) => item.key));
    setAnchorKey(items[from].key);
    setFocusedKey(key);
  };

  const toggle = (key: string) => {
    setSelected(selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key]);
    setFocusedKey(key);
    setAnchorKey(key);
  };

  const moveFocus = (key: string, event: React.KeyboardEvent) => {
    const elements = [...(contentRef.current?.querySelectorAll<HTMLElement>("[data-item-key]") ?? [])];
    if (elements.length === 0) return;
    const current = elements.find((element) => element.dataset.itemKey === focusedKey);
    let next: HTMLElement | undefined;
    if (key === "Home" || !current) [next] = elements;
    else if (key === "End") next = elements[elements.length - 1];
    else {
      const from = current.getBoundingClientRect();
      const horizontal = key === "ArrowLeft" || key === "ArrowRight";
      const sign = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
      // Nearest item that way; drifting off the row or column counts double.
      next = elements
        .map((element) => {
          const to = element.getBoundingClientRect();
          const along = (horizontal ? to.left - from.left : to.top - from.top) * sign;
          const across = Math.abs(horizontal ? to.top - from.top : to.left - from.left);
          return { element, along, across, cost: along + across * 2 };
        })
        .filter((item) => item.along > 1 && (!horizontal || item.across < from.height))
        .sort((a, b) => a.cost - b.cost)[0]?.element;
    }
    const target = next?.dataset.itemKey;
    if (!next || !target) return;
    next.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (event.shiftKey) selectTo(target);
    else if (event.ctrlKey) setFocusedKey(target);
    else selectOnly(target);
  };

  const typeAhead = (character: string, now: number) => {
    const typed = typedRef.current;
    typed.text = now - typed.at > 900 ? character : typed.text + character;
    typed.at = now;
    // The same letter again steps through the items that start with it.
    const repeated = [...typed.text].every((letter) => letter === typed.text[0]);
    const prefix = foldForSearch(repeated ? typed.text[0] : typed.text);
    const from = items.findIndex((item) => item.key === focusedKey) + (repeated ? 1 : 0);
    const start = Math.max(0, from);
    const match = [...items.slice(start), ...items.slice(0, start)].find((item) =>
      foldForSearch(item.label).startsWith(prefix),
    );
    if (!match) return;
    selectOnly(match.key);
    elementOf(match.key)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  // ── Commands ─────────────────────────────────────────────────────────────
  const create = (kind: "folder" | "text") => {
    if (!canCreate) return;
    const name =
      kind === "folder"
        ? createUniqueDirectory(currentPath, "Yeni klasör")
        : createUniqueFile(currentPath, "Yeni Metin Belgesi.txt", "");
    const key = [...currentPath, name].join("\\");
    setSearchVal("");
    selectOnly(key);
    setRenaming(key);
  };

  const startRename = () => {
    if (targets.length === 0 || inBin) return;
    const [item] = targets;
    if (!actions.canRename(item.path, item.node.name)) return;
    selectOnly(item.key);
    setRenaming(item.key);
  };

  const commitRename = (item: ExplorerItem, raw: string) => {
    setRenaming(null);
    const name = raw.trim();
    if (name && name !== item.node.name && actions.rename(item.path, item.node.name, name)) {
      selectOnly([...item.path, name].join("\\"));
    }
  };

  const remove = async (permanent = false) => {
    if (parent && (await actions.remove(parent, names, permanent))) setSelected([]);
  };

  const toClipboard = (action: "cut" | "copy") => {
    if (parent && !(inBin && action === "copy")) setFileClipboard({ names, sourcePath: parent, action });
  };

  const paste = () => {
    if (canCreate) actions.paste(currentPath);
  };

  const share = () => {
    if (!parent) return;
    const url = targets.length === 1 && targets[0].node.url;
    if (url) void actions.copyText("Bağlantı kopyalandı", url);
    else void actions.copyPaths(parent, names);
  };

  const restore = (restored: ExplorerItem[]) => {
    restored.forEach((item) => restoreFromRecycleBin(item.node.name));
    setSelected([]);
  };

  const selectAll = () => setSelected(items.map((item) => item.key));

  // Toolbar buttons may disable themselves; keep the keyboard on the items.
  const command = (run: () => void) => {
    contentRef.current?.focus({ preventScroll: true });
    run();
  };

  // ── Keyboard ─────────────────────────────────────────────────────────────
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if ((event.target as HTMLElement).matches("input, textarea")) return;
    const ctrl = event.ctrlKey || event.metaKey;
    const key = event.key.toLocaleLowerCase("en-US");
    const run = (fn: () => void) => {
      event.preventDefault();
      fn();
    };
    if (event.altKey) {
      if (event.key === "ArrowLeft") return run(() => go(-1));
      if (event.key === "ArrowRight") return run(() => go(1));
      if (event.key === "ArrowUp") return run(goUp);
      if (event.key === "Enter") return run(() => showProperties(targets));
      if (key === "d") return run(() => setEditingAddress(true));
      return;
    }
    if (ctrl) {
      if (event.shiftKey && key === "n") return run(() => create("folder"));
      if (event.shiftKey && key === "c") return run(() => void (parent && actions.copyPaths(parent, names)));
      if (key === "a") return run(selectAll);
      if (key === "c") return run(() => toClipboard("copy"));
      if (key === "x") return run(() => toClipboard("cut"));
      if (key === "v") return run(paste);
      if (key === "l") return run(() => setEditingAddress(true));
      if (key === "f" || key === "e") return run(() => searchRef.current?.focus());
    }
    if (event.key === "Delete") return run(() => void remove(event.shiftKey));
    if (event.key === "F2") return run(startRename);
    if (event.key === "F3") return run(() => searchRef.current?.focus());
    if (event.key === "F4") return run(() => setEditingAddress(true));
    if (event.key === "F5") return run(refresh);
    if (event.key === "Backspace") return run(() => go(-1));
    // The rest acts on items, so not while a toolbar button has the focus.
    if (event.target !== contentRef.current) return;
    if (event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End") {
      return run(() => moveFocus(event.key, event));
    }
    if (event.key === "Enter") return run(() => openItems(targets));
    if (event.key === "Escape") return setSelected([]);
    if (event.key === " ") {
      return run(() => focusedKey && (ctrl ? toggle(focusedKey) : selectOnly(focusedKey)));
    }
    if (event.key.length === 1 && !ctrl) return run(() => typeAhead(event.key, event.timeStamp));
  };

  // ── Rubber-band selection ────────────────────────────────────────────────
  const contentPoint = (event: React.PointerEvent) => {
    const content = contentRef.current!;
    const box = content.getBoundingClientRect();
    return {
      x: event.clientX - box.left + content.scrollLeft,
      y: event.clientY - box.top + content.scrollTop,
    };
  };

  const handleContentPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("[data-item-key], button, input")) return;
    const content = event.currentTarget;
    const box = content.getBoundingClientRect();
    const onScrollbar =
      event.clientX - box.left >= content.clientWidth || event.clientY - box.top >= content.clientHeight;
    if (onScrollbar) return;
    if (event.button === 0 && !event.ctrlKey && !event.shiftKey) setSelected([]);
    if (event.button !== 0 || event.pointerType === "touch") return;
    content.setPointerCapture(event.pointerId);
    const { x, y } = contentPoint(event);
    setMarquee({ x0: x, y0: y, x1: x, y1: y });
  };

  const handleContentPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!marquee) return;
    const { x, y } = contentPoint(event);
    const next = { ...marquee, x1: x, y1: y };
    setMarquee(next);
    const content = event.currentTarget;
    const box = content.getBoundingClientRect();
    const left = Math.min(next.x0, x) - content.scrollLeft + box.left;
    const right = Math.max(next.x0, x) - content.scrollLeft + box.left;
    const top = Math.min(next.y0, y) - content.scrollTop + box.top;
    const bottom = Math.max(next.y0, y) - content.scrollTop + box.top;
    setSelected(
      [...content.querySelectorAll<HTMLElement>("[data-item-key]")]
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.left < right && rect.right > left && rect.top < bottom && rect.bottom > top;
        })
        .map((element) => element.dataset.itemKey!),
    );
  };

  // ── Menus ────────────────────────────────────────────────────────────────
  const closeMenu = useCallback(() => setMenu(null), []);

  const toggleMenu = (kind: MenuKind) => (event: React.MouseEvent<HTMLButtonElement>) => {
    if (menu?.kind === kind) return setMenu(null);
    const anchor = event.currentTarget;
    const box = anchor.getBoundingClientRect();
    setMenu({ kind, x: box.left, y: box.bottom + 4, anchor });
  };

  const handleContextMenu = (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).matches("input")) return;
    event.preventDefault();
    const key = (event.target as HTMLElement).closest<HTMLElement>("[data-item-key]")?.dataset.itemKey;
    if (key) {
      if (!selected.includes(key)) selectOnly(key);
      setMenu({ kind: "items", x: event.clientX, y: event.clientY });
      return;
    }
    // The menu key reports the whole list; it means the selected items.
    if (event.button !== 2 && targets.length > 0) {
      const box = elementOf(targets[0].key)?.getBoundingClientRect();
      setMenu({ kind: "items", x: (box?.left ?? event.clientX) + 24, y: (box?.top ?? event.clientY) + 24 });
      return;
    }
    setSelected([]);
    setMenu({ kind: "background", x: event.clientX, y: event.clientY });
  };

  const newEntries: PopupMenuEntry[] = [
    {
      label: "Klasör",
      icon: <FolderPlus size={16} />,
      onSelect: () => create("folder"),
    },
    "separator",
    { label: "Metin Belgesi", icon: <FilePlus size={16} />, onSelect: () => create("text") },
  ];
  const sortOption = (key: SortKey, label: string): PopupMenuItem => ({
    label,
    checked: sort.key === key,
    onSelect: () => setSort({ ...sort, key }),
  });
  const sortEntries: PopupMenuEntry[] = [
    sortOption("name", "Ad"),
    sortOption("date", inBin ? "Silinme tarihi" : "Değiştirme tarihi"),
    sortOption("type", "Tür"),
    sortOption("size", "Boyut"),
    "separator",
    { label: "Artan", checked: sort.ascending, onSelect: () => setSort({ ...sort, ascending: true }) },
    { label: "Azalan", checked: !sort.ascending, onSelect: () => setSort({ ...sort, ascending: false }) },
  ];
  const viewEntries: PopupMenuEntry[] = [
    ...VIEW_OPTIONS.map((option) => ({
      label: option.label,
      checked: view === option.mode,
      onSelect: () => setView(option.mode),
    })),
    "separator",
    { label: "Ayrıntılar bölmesi", checked: detailsPane, onSelect: toggleDetailsPane },
  ];
  const terminalEntry = (path: string[]): PopupMenuItem => ({
    label: "Terminalde aç",
    icon: <Terminal size={16} />,
    onSelect: () => openApp("cmd", { initialPath: path }),
  });
  const pathEntry: PopupMenuItem = {
    label: "Yol olarak kopyala",
    icon: <Copy size={16} />,
    shortcut: "Ctrl+Shift+C",
    disabled: !parent,
    onSelect: () => parent && void actions.copyPaths(parent, names),
  };
  const propertiesEntry = (shown: ExplorerItem[]): PopupMenuItem => ({
    label: "Özellikler",
    icon: <Info size={16} />,
    shortcut: shown === targets ? "Alt+Enter" : undefined,
    onSelect: () => showProperties(shown),
  });
  const emptyBinEntry: PopupMenuItem = {
    label: "Geri Dönüşüm Kutusu'nu boşalt",
    icon: <Delete size={16} />,
    disabled: Object.keys(fs.children?.[RECYCLE_BIN]?.children ?? {}).length === 0,
    onSelect: () => void actions.emptyBin(),
  };
  const cutItem: PopupMenuItem = {
    label: "Kes",
    icon: <Cut size={16} />,
    shortcut: "Ctrl+X",
    disabled: !parent,
    onSelect: () => toClipboard("cut"),
  };
  const deleteItem: PopupMenuItem = {
    label: "Sil",
    icon: <Delete size={16} />,
    shortcut: "Delete",
    disabled: !parent,
    onSelect: () => void remove(),
  };
  const strip: PopupMenuItem[] = [
    cutItem,
    {
      label: "Kopyala",
      icon: <Copy size={16} />,
      shortcut: "Ctrl+C",
      disabled: !parent || inBin,
      onSelect: () => toClipboard("copy"),
    },
    {
      label: "Yeniden adlandır",
      icon: <Rename size={16} />,
      shortcut: "F2",
      disabled: targets.length !== 1 || inBin,
      onSelect: startRename,
    },
    { label: "Paylaş", icon: <Share size={16} />, disabled: !parent || inBin, onSelect: share },
    deleteItem,
  ];

  const itemEntries = (): PopupMenuEntry[] => {
    if (inBin) {
      return [
        { label: "Geri yükle", icon: <Undo size={16} />, onSelect: () => restore(targets) },
        "separator",
        cutItem,
        deleteItem,
        "separator",
        propertiesEntry(targets),
      ];
    }
    const location = targets.length === 1 ? nodeLocation(targets[0].node, targets[0].path) : null;
    return [
      { label: "Aç", icon: <Open size={16} />, shortcut: "Enter", onSelect: () => openItems(targets) },
      ...(location
        ? [
            { label: "Yeni sekmede aç", icon: <Add size={16} />, onSelect: () => onOpenInNewTab(location) },
            ...(getNodeByPath(location) && !isRecycleBinPath(location) ? [terminalEntry(location)] : []),
          ]
        : []),
      ...(query && targets.length === 1
        ? [
            {
              label: "Dosya konumunu aç",
              icon: <FolderOpen size={16} />,
              onSelect: () => navigateTo(targets[0].path),
            },
          ]
        : []),
      "separator",
      pathEntry,
      propertiesEntry(targets),
    ];
  };

  const backgroundEntries = (): PopupMenuEntry[] => [
    { label: "Görünüm", icon: <ViewGrid size={16} />, items: viewEntries },
    ...(isVirtual ? [] : [{ label: "Sıralama ölçütü", icon: <ArrowSort size={16} />, items: sortEntries }]),
    { label: "Yenile", icon: <Refresh size={16} />, shortcut: "F5", onSelect: refresh },
    ...(inBin ? (["separator", emptyBinEntry] as const) : []),
    ...(canCreate
      ? ([
          "separator",
          {
            label: "Yapıştır",
            icon: <ClipboardPaste size={16} />,
            shortcut: "Ctrl+V",
            disabled: !clipboard,
            onSelect: paste,
          },
          { label: "Yeni", icon: <Add size={16} />, items: newEntries },
          "separator",
          terminalEntry(currentPath),
          propertiesEntry([makeItem(cwdNode!, currentPath.slice(0, -1))]),
        ] as const)
      : []),
  ];

  const moreEntries: PopupMenuEntry[] = [
    {
      label: "Tümünü seç",
      icon: <SelectAll size={16} />,
      shortcut: "Ctrl+A",
      disabled: items.length === 0,
      onSelect: selectAll,
    },
    { label: "Seçimi kaldır", disabled: targets.length === 0, onSelect: () => setSelected([]) },
    {
      label: "Seçimi ters çevir",
      disabled: items.length === 0,
      onSelect: () =>
        setSelected(items.filter((item) => !selected.includes(item.key)).map((item) => item.key)),
    },
    "separator",
    pathEntry,
    { label: "Yeni sekmede aç", icon: <Add size={16} />, onSelect: () => onOpenInNewTab(currentPath) },
    { ...propertiesEntry(targets), disabled: targets.length === 0 },
  ];

  const menuContent = (kind: MenuKind): { label: string; entries: PopupMenuEntry[] } =>
    ({
      new: () => ({ label: "Yeni", entries: newEntries }),
      sort: () => ({ label: "Sırala", entries: sortEntries }),
      view: () => ({ label: "Görünüm", entries: viewEntries }),
      more: () => ({ label: "Diğer seçenekler", entries: moreEntries }),
      items: () => ({ label: "Öğe menüsü", entries: itemEntries() }),
      background: () => ({ label: "Klasör menüsü", entries: backgroundEntries() }),
    })[kind]();

  // ── Pieces ───────────────────────────────────────────────────────────────
  const menuButton = (kind: MenuKind, label: string, icon: React.ReactNode, disabled = false) => (
    <button
      type="button"
      className={kind === "new" ? "ex-cmd-new" : "ex-cmd-text"}
      title={label}
      disabled={disabled}
      aria-haspopup="menu"
      aria-expanded={menu?.kind === kind}
      onClick={toggleMenu(kind)}
    >
      {icon}
      <span className="ex-cmd-label">{label}</span>
      <ChevronDown size={12} />
    </button>
  );

  const renderLabel = (item: ExplorerItem) =>
    renaming === item.key ? (
      <input
        className="ex-rename"
        defaultValue={item.node.name}
        autoFocus
        spellCheck={false}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onFocus={(event) => {
          // Like Explorer: select the name without its extension.
          const dot = item.node.type === "dir" ? -1 : item.node.name.lastIndexOf(".");
          event.currentTarget.setSelectionRange(0, dot > 0 ? dot : item.node.name.length);
        }}
        onBlur={(event) => commitRename(item, event.currentTarget.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") event.currentTarget.value = item.node.name;
          if (event.key === "Enter" || event.key === "Escape") {
            contentRef.current?.focus({ preventScroll: true });
          }
        }}
        aria-label="Yeni ad"
      />
    ) : (
      <span className="ex-item-name">{item.label}</span>
    );

  const itemProps = (item: ExplorerItem, className: string) => {
    const isSelected = selected.includes(item.key);
    const location = inBin ? null : nodeLocation(item.node, item.path);
    const isCut =
      clipboard?.action === "cut" &&
      clipboard.names.includes(item.node.name) &&
      samePath(clipboard.sourcePath, item.path);
    return {
      ...(location && !samePath(location, [THIS_PC]) ? actions.dropTarget(location) : null),
      "data-item-key": item.key,
      id: `${idPrefix}-${items.indexOf(item)}`,
      role: "option",
      "aria-selected": isSelected,
      className: [
        className,
        isSelected && "selected",
        focusedKey === item.key && "focused",
        isCut && "cut",
      ]
        .filter(Boolean)
        .join(" "),
      title: itemTooltip(item),
      draggable: renaming !== item.key,
      onMouseDown: (event: React.MouseEvent) => {
        // Selecting on press lets one gesture select and drag an item.
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (!isSelected) selectOnly(item.key);
      },
      onClick: (event: React.MouseEvent) => {
        if (event.shiftKey) selectTo(item.key);
        else if (event.ctrlKey || event.metaKey) toggle(item.key);
        else selectOnly(item.key);
      },
      onDoubleClick: () => openItems([item]),
      onAuxClick: (event: React.MouseEvent) => {
        if (event.button === 1 && location) onOpenInNewTab(location);
      },
      onDragStart: (event: React.DragEvent) => {
        const dragged = isSelected && parent ? names : [item.node.name];
        startFileDrag(event, item.path, dragged);
      },
      onDragEnd: endFileDrag,
    };
  };

  const renderTile = (item: ExplorerItem) => {
    const isDrive = item.path.length === 0;
    return (
      <div key={item.key} {...itemProps(item, "ex-tile")}>
        <ItemIcon item={item} size={40} />
        <span>
          <strong>{item.label}</strong>
          {isDrive && (
            <span className="ex-drive-bar">
              <span style={{ width: `${DISK_USAGE.percent}%` }} />
            </span>
          )}
          <small>{isDrive ? DISK_USAGE.text : isHome ? "Bu bilgisayarda depolanıyor" : "Klasör"}</small>
        </span>
      </div>
    );
  };

  const renderTable = ({ layout, columns = FOLDER_COLUMNS, items: rows }: Section) => (
    <div className={`ex-details cols-${columns.length}`}>
      <div className="ex-details-head">
        {columns.map(({ label, sortKey }) =>
          // Recent files are always newest first.
          sortKey && layout === "details" ? (
            <button
              type="button"
              key={label}
              className={`ex-th${sort.key === sortKey ? " sorted" : ""}`}
              title={`${label} ölçütüne göre sırala`}
              onClick={() =>
                command(() =>
                  setSort({ key: sortKey, ascending: sort.key === sortKey ? !sort.ascending : true }),
                )
              }
            >
              <span>{label}</span>
              {sort.key === sortKey && (
                <ChevronDown size={12} className={sort.ascending ? "flip" : undefined} />
              )}
            </button>
          ) : (
            <span key={label} className="ex-th">
              <span>{label}</span>
            </span>
          ),
        )}
      </div>
      {rows.map((item) => (
        <div key={item.key} {...itemProps(item, "ex-item ex-row")}>
          <span className="ex-td ex-td-name">
            <ItemIcon item={item} size={16} />
            {renderLabel(item)}
          </span>
          {columns.slice(1).map((column) => (
            <span key={column.label} className={`ex-td ${column.className ?? ""}`}>
              <span>{column.text(item)}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  );

  const renderSection = (section: Section) => {
    const { title: heading, layout, items: shown, empty } = section;
    const isCollapsed = Boolean(heading) && collapsed.includes(heading!);
    const body = () => {
      if (shown.length === 0) return <div className={`ex-empty${heading ? " small" : ""}`}>{empty}</div>;
      if (layout === "tiles") return <div className="ex-tiles">{shown.map(renderTile)}</div>;
      if (layout === "table" || layout === "details") return renderTable(section);
      return (
        <div className={`ex-grid ex-grid-${layout}`}>
          {shown.map((item) => (
            <div key={item.key} {...itemProps(item, "ex-item")}>
              <span className="ex-item-icon">
                <ItemIcon item={item} size={ICON_SIZES[layout]} />
              </span>
              {renderLabel(item)}
            </div>
          ))}
        </div>
      );
    };
    return (
      <React.Fragment key={heading ?? "folder"}>
        {heading && (
          <button
            type="button"
            className="ex-section-title"
            aria-expanded={!isCollapsed}
            onClick={() =>
              setCollapsed(
                isCollapsed ? collapsed.filter((name) => name !== heading) : [...collapsed, heading],
              )
            }
          >
            {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />} {heading}
          </button>
        )}
        {!isCollapsed && body()}
      </React.Fragment>
    );
  };

  const crumbs = [
    ...(isVirtual || inBin ? [] : [[THIS_PC]]),
    ...(isHome ? [[]] : currentPath.map((_, index) => currentPath.slice(0, index + 1))),
  ];

  const sidebarItem = (path: string[], pinned = false) => (
    <button
      type="button"
      key={path.join("/")}
      {...(getNodeByPath(path) && path.length > 0 ? actions.dropTarget(path) : null)}
      className={`ex-nav-item${samePath(path, currentPath) ? " active" : ""}`}
      aria-current={samePath(path, currentPath) ? "location" : undefined}
      onClick={() => navigateTo(path)}
      onAuxClick={(event) => {
        if (event.button === 1) onOpenInNewTab(path);
      }}
    >
      <PlaceIcon path={path} size={16} />
      <span>{locationTitle(path)}</span>
      {pinned && <Pin size={12} className="ex-pin" />}
    </button>
  );

  const focusedIndex = items.findIndex((item) => item.key === focusedKey);
  const single = targets.length === 1 ? targets[0] : null;
  const singleStats = single?.node.type === "dir" ? folderStats(single.node) : null;

  return (
    <div className="ex-pane" hidden={!isActive} onKeyDown={handleKeyDown}>
      {/* Navigation row: back / forward / up / refresh, address, search */}
      <div className="ex-navbar">
        <div className="ex-nav-buttons">
          <IconButton
            label="Geri (Alt+Sol ok)"
            icon={<ArrowLeft size={16} />}
            disabled={historyIndex === 0}
            onClick={() => command(() => go(-1))}
          />
          <IconButton
            label="İleri (Alt+Sağ ok)"
            icon={<ArrowRight size={16} />}
            disabled={historyIndex >= history.length - 1}
            onClick={() => command(() => go(1))}
          />
          <IconButton
            label="Yukarı (Alt+Yukarı ok)"
            icon={<ArrowUp size={16} />}
            disabled={isHome}
            onClick={() => command(goUp)}
          />
          <IconButton
            label="Yenile (F5)"
            icon={<Refresh size={16} />}
            onClick={() => command(refresh)}
          />
        </div>
        <div
          className={`ex-address${editingAddress ? " editing" : ""}`}
          onClick={(event) => {
            if (!(event.target as HTMLElement).closest("button, input")) setEditingAddress(true);
          }}
        >
          <span className="ex-address-icon">
            <PlaceIcon path={currentPath} size={16} />
          </span>
          {editingAddress ? (
            <input
              className="ex-address-input"
              defaultValue={currentPath.join("\\") || HOME}
              autoFocus
              spellCheck={false}
              aria-label="Adres çubuğu"
              onFocus={(event) => event.currentTarget.select()}
              onBlur={() => setEditingAddress(false)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Enter") goToAddress(event.currentTarget.value);
                if (event.key === "Escape") contentRef.current?.focus({ preventScroll: true });
              }}
            />
          ) : (
            <div className="ex-crumbs">
              {crumbs.map((path, index) => (
                <React.Fragment key={path.join("/")}>
                  <ChevronRight size={12} className="ex-crumb-sep" />
                  <button
                    type="button"
                    className="ex-crumb"
                    title={locationTitle(path)}
                    // Without room, the folders furthest up are cut short first.
                    style={{ flexShrink: 1e5 ** (crumbs.length - index - 1) }}
                    onClick={() => navigateTo(path)}
                  >
                    {locationTitle(path)}
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
        <label className="ex-search">
          <input
            ref={searchRef}
            type="search"
            placeholder={`Ara: ${title}`}
            value={searchVal}
            onChange={(event) => {
              setSearchVal(event.target.value);
              setSelected([]);
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Escape") setSearchVal("");
              if (event.key === "Escape" || event.key === "Enter" || event.key === "ArrowDown") {
                event.preventDefault();
                contentRef.current?.focus({ preventScroll: true });
              }
            }}
            aria-label={`${title} içinde ara`}
          />
          <Search size={16} />
        </label>
      </div>

      {/* Command bar */}
      <div className={`ex-commandbar${inBin ? " in-bin" : ""}`}>
        <div className="ex-cmd-group">
          {menuButton("new", "Yeni", <Add size={16} />, !canCreate)}
          <span className="ex-cmd-sep" />
          <IconButton
            label="Kes (Ctrl+X)"
            icon={<Cut size={16} />}
            disabled={!parent}
            onClick={() => command(() => toClipboard("cut"))}
          />
          <IconButton
            label="Kopyala (Ctrl+C)"
            icon={<Copy size={16} />}
            disabled={!parent || inBin}
            onClick={() => command(() => toClipboard("copy"))}
          />
          <IconButton
            label="Yapıştır (Ctrl+V)"
            icon={<ClipboardPaste size={16} />}
            disabled={!clipboard || !canCreate}
            onClick={() => command(paste)}
          />
          <IconButton
            label="Yeniden adlandır (F2)"
            icon={<Rename size={16} />}
            disabled={targets.length !== 1 || inBin}
            onClick={() => command(startRename)}
          />
          <IconButton
            label="Paylaş"
            icon={<Share size={16} />}
            disabled={!parent || inBin}
            onClick={() => command(share)}
          />
          <IconButton
            label="Sil (Delete)"
            icon={<Delete size={16} />}
            disabled={!parent}
            onClick={() => command(() => void remove())}
          />
          <span className="ex-cmd-sep" />
          {menuButton("sort", "Sırala", <ArrowSort size={16} />, isVirtual && !query)}
          {menuButton("view", "Görünüm", VIEW_OPTIONS.find((option) => option.mode === view)?.icon)}
          {inBin && (
            <>
              <span className="ex-cmd-sep" />
              <button
                type="button"
                className="ex-cmd-text"
                title={emptyBinEntry.label}
                disabled={emptyBinEntry.disabled}
                onClick={() => command(() => void actions.emptyBin())}
              >
                <Delete size={16} /> <span className="ex-cmd-label ex-bin-label">Boşalt</span>
              </button>
              <button
                type="button"
                className="ex-cmd-text"
                title={targets.length > 0 ? "Seçili öğeleri geri yükle" : "Tüm öğeleri geri yükle"}
                disabled={items.length === 0}
                onClick={() => command(() => restore(targets.length > 0 ? targets : items))}
              >
                <Undo size={16} />{" "}
                <span className="ex-cmd-label ex-bin-label">
                  {targets.length > 0 ? "Seçilenleri geri yükle" : "Tümünü geri yükle"}
                </span>
              </button>
            </>
          )}
          <button
            type="button"
            className="ex-cmd-icon"
            title="Diğer seçenekler"
            aria-label="Diğer seçenekler"
            aria-haspopup="menu"
            aria-expanded={menu?.kind === "more"}
            onClick={toggleMenu("more")}
          >
            <MoreHorizontal size={16} />
          </button>
        </div>
        <button
          type="button"
          className={`ex-cmd-text ex-details-toggle${detailsPane ? " on" : ""}`}
          title="Ayrıntılar bölmesi"
          aria-pressed={detailsPane}
          onClick={toggleDetailsPane}
        >
          <Info size={16} /> <span className="ex-cmd-label">Ayrıntılar</span>
        </button>
      </div>

      <div className="ex-body">
        <nav className="ex-sidebar" aria-label="Gezinti bölmesi">
          {sidebarItem([])}
          <div className="ex-nav-sep" />
          {QUICK_ACCESS.map((path) => sidebarItem(path, true))}
          <div className="ex-nav-sep" />
          {sidebarItem([THIS_PC])}
          {sidebarItem(["C:"])}
          {sidebarItem([RECYCLE_BIN])}
        </nav>

        <div
          ref={contentRef}
          className={`ex-content${isVirtual && !query ? " ex-home" : ""}`}
          role="listbox"
          aria-multiselectable="true"
          aria-label={title}
          aria-activedescendant={focusedIndex >= 0 ? `${idPrefix}-${focusedIndex}` : undefined}
          tabIndex={0}
          {...(cwdNode ? actions.dropTarget(currentPath) : null)}
          onPointerDown={handleContentPointerDown}
          onPointerMove={handleContentPointerMove}
          onPointerUp={() => setMarquee(null)}
          onPointerCancel={() => setMarquee(null)}
          onContextMenu={handleContextMenu}
        >
          {sections.map(renderSection)}
          {marquee && (
            <div
              className="ex-marquee"
              style={{
                left: Math.min(marquee.x0, marquee.x1),
                top: Math.min(marquee.y0, marquee.y1),
                width: Math.abs(marquee.x1 - marquee.x0),
                height: Math.abs(marquee.y1 - marquee.y0),
              }}
            />
          )}
        </div>

        {detailsPane && (
          <aside className="ex-detail-pane" aria-label="Ayrıntılar bölmesi">
            <div className="ex-detail-preview">
              {single ? <ItemIcon item={single} size={96} /> : <PlaceIcon path={currentPath} size={96} />}
            </div>
            {single ? (
              <>
                <h4>{single.label}</h4>
                <dl>
                  <dt>Tür</dt>
                  <dd>{typeLabel(single.node)}</dd>
                  {(singleStats || nodeSize(single.node) !== null) && (
                    <>
                      <dt>Boyut</dt>
                      <dd>{formatBytes(singleStats?.bytes ?? nodeSize(single.node)!)}</dd>
                    </>
                  )}
                  {singleStats && (
                    <>
                      <dt>İçerik</dt>
                      <dd>
                        {singleStats.files} dosya, {singleStats.folders} klasör
                      </dd>
                    </>
                  )}
                  <dt>{single.node.trashed ? "Silinme tarihi" : "Değiştirme tarihi"}</dt>
                  <dd>{formatDate(itemDate(single.node))}</dd>
                  <dt>{single.node.trashed ? "Özgün konum" : "Konum"}</dt>
                  <dd>{(single.node.trashed?.from ?? single.path).join("\\") || THIS_PC}</dd>
                </dl>
              </>
            ) : (
              <>
                <h4>{targets.length > 1 ? `${targets.length} öğe seçildi` : title}</h4>
                <p className="ex-detail-hint">
                  {targets.length > 1
                    ? hasFiles && `Toplam boyut: ${formatBytes(selectedBytes)}`
                    : `${items.length} öğe. Ayrıntılarını görmek için bir öğe seçin.`}
                </p>
              </>
            )}
          </aside>
        )}
      </div>

      <footer className="ex-status">
        <span>{items.length} öğe</span>
        {targets.length > 0 && (
          <span>
            {targets.length} öğe seçildi{hasFiles && ` ${formatBytes(selectedBytes)}`}
          </span>
        )}
        <span className="ex-status-spacer" />
        <button
          type="button"
          className={`ex-status-view${view === "details" ? " on" : ""}`}
          title="Her öğe hakkında bilgi görüntüler"
          aria-label="Ayrıntılar görünümü"
          aria-pressed={view === "details"}
          onClick={() => setView("details")}
        >
          <ViewDetails size={16} />
        </button>
        <button
          type="button"
          className={`ex-status-view${view === "large" ? " on" : ""}`}
          title="Öğeleri büyük küçük resimlerle görüntüler"
          aria-label="Büyük simgeler görünümü"
          aria-pressed={view === "large"}
          onClick={() => setView("large")}
        >
          <ViewGrid size={16} />
        </button>
      </footer>

      {menu && isActive && (
        <PopupMenu
          key={`${menu.kind}-${menu.x}-${menu.y}`}
          x={menu.x}
          y={menu.y}
          anchor={menu.anchor}
          strip={menu.kind === "items" && !inBin ? strip : undefined}
          {...menuContent(menu.kind)}
          onClose={closeMenu}
        />
      )}
    </div>
  );
};
