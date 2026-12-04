import React, { useEffect, useRef, useState } from "react";
import { useFS } from "../../../context/FSContext";
import type { VFSNode } from "../../../context/FSContext";
import { useWindow } from "../../../context/WindowContext";
import { isThisPCNode, openNode } from "../../Desktop/openNode";
import { userPath } from "../../../osUser";
import {
  Add,
  ArrowLeft,
  ArrowRight,
  ArrowSort,
  ArrowUp,
  Checkmark,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Cut,
  Delete,
  FilePlus,
  FolderPlus,
  Home,
  Info,
  MoreHorizontal,
  Pin,
  Refresh,
  Rename,
  Search,
  SelectAll,
  Share,
  ViewDetails,
  ViewGrid,
  ViewList,
} from "../../Common/FluentIcons";
import { ComputerIcon, FolderIcon, HardDriveIcon } from "../../Common/Win11Icons";
import { NodeIcon } from "./NodeIcon";
import {
  HOME,
  THIS_PC,
  displayName,
  formatBytes,
  formatDate,
  formatSize,
  locationTitle,
  nodeSize,
  recentFiles,
  sortNodes,
  typeLabel,
  type SortKey,
  type SortState,
  type ViewMode,
} from "./explorerModel";

export interface ClipboardState {
  name: string;
  sourcePath: string[];
  action: "cut" | "copy";
}

interface Props {
  initialPath: string[];
  isActive: boolean;
  clipboard: ClipboardState | null;
  setClipboard: (value: ClipboardState | null) => void;
  view: ViewMode;
  setView: (view: ViewMode) => void;
  sort: SortState;
  setSort: (sort: SortState) => void;
  detailsPane: boolean;
  toggleDetailsPane: () => void;
  onLocationChange: (path: string[]) => void;
  onOpenInNewTab: (path: string[]) => void;
}

const QUICK_ACCESS = [
  { name: "Masaüstü", path: userPath("Desktop") },
  { name: "İndirilenler", path: userPath("Downloads") },
  { name: "Belgeler", path: userPath("Documents") },
  { name: "Resimler", path: userPath("Pictures") },
];

const VIEW_OPTIONS: { mode: ViewMode; label: string; icon: React.ReactNode }[] = [
  { mode: "large", label: "Büyük simgeler", icon: <ViewGrid size={16} /> },
  { mode: "medium", label: "Orta boyutlu simgeler", icon: <ViewGrid size={16} /> },
  { mode: "list", label: "Liste", icon: <ViewList size={16} /> },
  { mode: "details", label: "Ayrıntılar", icon: <ViewDetails size={16} /> },
];

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Ad" },
  { key: "date", label: "Değiştirme tarihi" },
  { key: "type", label: "Tür" },
  { key: "size", label: "Boyut" },
];

const samePath = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b);

type Flyout = "new" | "sort" | "view" | "more" | null;

/** One File Explorer tab: its own location, history, selection and search. */
export const ExplorerPane: React.FC<Props> = ({
  initialPath,
  isActive,
  clipboard,
  setClipboard,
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
    createUniqueFile,
    createUniqueDirectory,
    renameNode,
    transferNode,
    deleteNode,
    getNodeByPath,
  } = useFS();
  const { openApp } = useWindow();

  const [history, setHistory] = useState<string[][]>([initialPath]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentPath = history[historyIndex];
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [searchVal, setSearchVal] = useState("");
  const [flyout, setFlyout] = useState<Flyout>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const commandBarRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const isHome = currentPath.length === 0;
  const isThisPC = samePath(currentPath, [THIS_PC]);
  const isVirtual = isHome || isThisPC;
  const cwdNode = isVirtual ? null : getNodeByPath(currentPath);
  const title = locationTitle(currentPath);

  useEffect(() => {
    if (isActive) onLocationChange(currentPath);
  }, [isActive, currentPath, onLocationChange]);

  useEffect(() => {
    if (!flyout) return;
    const onDown = (event: PointerEvent) => {
      if (!commandBarRef.current?.contains(event.target as Node)) setFlyout(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [flyout]);

  const navigateTo = (path: string[]) => {
    if (samePath(path, currentPath)) return;
    setSelectedName(null);
    setRenaming(null);
    setSearchVal("");
    const next = [...history.slice(0, historyIndex + 1), path];
    setHistory(next);
    setHistoryIndex(next.length - 1);
  };

  const go = (step: 1 | -1) => {
    const index = historyIndex + step;
    if (index < 0 || index >= history.length) return;
    setHistoryIndex(index);
    setSelectedName(null);
    setRenaming(null);
    setSearchVal("");
  };

  const goUp = () => {
    if (isHome) return;
    if (isThisPC || currentPath.length === 1) navigateTo(isThisPC ? [] : [THIS_PC]);
    else navigateTo(currentPath.slice(0, -1));
  };

  // ── Commands ─────────────────────────────────────────────────────────────
  const canEdit = !isVirtual && Boolean(cwdNode);
  const hasSelection = canEdit && selectedName !== null;

  const createAndRename = (kind: "folder" | "text") => {
    setFlyout(null);
    if (!canEdit) return;
    const name =
      kind === "folder"
        ? createUniqueDirectory(currentPath, "Yeni klasör")
        : createUniqueFile(currentPath, "Yeni Metin Belgesi.txt", "");
    setSelectedName(name);
    setRenaming(name);
  };

  const commitRename = (from: string, raw: string) => {
    setRenaming(null);
    const to = raw.trim();
    if (!to || to === from) return;
    if (cwdNode?.children?.[to]) {
      window.alert(`"${to}" adında bir öğe zaten var.`);
      return;
    }
    renameNode(currentPath, from, to);
    setSelectedName(to);
  };

  const remove = () => {
    if (!hasSelection) return;
    if (window.confirm(`"${selectedName}" kalıcı olarak silinsin mi?`)) {
      deleteNode(currentPath, selectedName!);
      setSelectedName(null);
    }
  };

  const toClipboard = (action: "cut" | "copy") => {
    if (hasSelection) setClipboard({ name: selectedName!, sourcePath: currentPath, action });
  };

  const paste = () => {
    if (!clipboard || !canEdit) return;
    transferNode(
      clipboard.sourcePath,
      clipboard.name,
      currentPath,
      clipboard.action === "cut" ? "move" : "copy",
    );
    if (clipboard.action === "cut") setClipboard(null);
  };

  const share = async () => {
    if (!hasSelection) return;
    const node = cwdNode?.children?.[selectedName!];
    const text = node?.url ?? [...currentPath, selectedName!].join("\\");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard blocked */
    }
  };

  const openItem = (node: VFSNode, path: string[] = currentPath) => {
    if (node.type === "dir") navigateTo([...path, node.name]);
    else if (isThisPCNode(node)) navigateTo([THIS_PC]);
    else openNode(node, path, openApp);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.matches("input, textarea")) return;
    const ctrl = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    const run = (fn: () => void) => {
      event.preventDefault();
      fn();
    };
    if (event.key === "Delete") return run(remove);
    if (event.key === "F2" && hasSelection) return run(() => setRenaming(selectedName));
    if (event.key === "F5") return run(() => setRefreshTick((n) => n + 1));
    if (event.key === "Backspace" || (event.altKey && event.key === "ArrowLeft")) return run(() => go(-1));
    if (event.altKey && event.key === "ArrowRight") return run(() => go(1));
    if (event.altKey && event.key === "ArrowUp") return run(goUp);
    if (event.key === "Enter" && hasSelection) {
      const node = cwdNode?.children?.[selectedName!];
      if (node) return run(() => openItem(node));
    }
    if (ctrl && key === "c") return run(() => toClipboard("copy"));
    if (ctrl && key === "x") return run(() => toClipboard("cut"));
    if (ctrl && key === "v") return run(paste);
    if (ctrl && event.shiftKey && key === "n") return run(() => createAndRename("folder"));
  };

  // ── Data ─────────────────────────────────────────────────────────────────
  const query = searchVal.trim().toLocaleLowerCase("tr-TR");
  const children = sortNodes(
    Object.values(cwdNode?.children ?? {}).filter(
      (child) => !query || child.name.toLocaleLowerCase("tr-TR").includes(query),
    ),
    sort,
  );
  const selectedNode = selectedName ? cwdNode?.children?.[selectedName] ?? null : null;
  const recent = isHome
    ? recentFiles(
        QUICK_ACCESS.map((qa) => ({ path: qa.path, node: getNodeByPath(qa.path) })),
      )
    : [];
  const itemCount = isHome
    ? QUICK_ACCESS.length + recent.length
    : isThisPC
      ? QUICK_ACCESS.length + 1
      : children.length;

  // ── Pieces ───────────────────────────────────────────────────────────────
  const commandButton = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    disabled = false,
  ) => (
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

  const label = (node: VFSNode) =>
    renaming === node.name ? (
      <input
        className="ex-rename"
        defaultValue={node.name}
        autoFocus
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onFocus={(event) => {
          // Like Explorer: select the name without its extension.
          const dot = node.type === "dir" ? -1 : node.name.lastIndexOf(".");
          event.currentTarget.setSelectionRange(0, dot > 0 ? dot : node.name.length);
        }}
        onBlur={(event) => commitRename(node.name, event.currentTarget.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setRenaming(null);
        }}
        aria-label="Yeni ad"
      />
    ) : (
      <span className="ex-item-name">{node.name}</span>
    );

  const itemProps = (node: VFSNode) => ({
    className: `ex-item${selectedName === node.name ? " selected" : ""}${
      clipboard?.action === "cut" &&
      clipboard.name === node.name &&
      samePath(clipboard.sourcePath, currentPath)
        ? " cut"
        : ""
    }`,
    onClick: (event: React.MouseEvent) => {
      event.stopPropagation();
      setSelectedName(node.name);
    },
    onDoubleClick: () => openItem(node),
    onAuxClick: (event: React.MouseEvent) => {
      if (event.button === 1 && node.type === "dir") onOpenInNewTab([...currentPath, node.name]);
    },
    title: `${node.name}\nTür: ${typeLabel(node)}${
      nodeSize(node) !== null ? `\nBoyut: ${formatSize(nodeSize(node))}` : ""
    }\nDeğiştirme tarihi: ${formatDate(node.updatedAt)}`,
  });

  const iconSize = view === "large" ? 64 : view === "medium" ? 40 : 16;

  const renderFolder = () => {
    if (!cwdNode) {
      return <div className="ex-empty">Konum bulunamadı.</div>;
    }
    if (children.length === 0) {
      return (
        <div className="ex-empty">
          {query ? "Arama ölçütlerinizle eşleşen öğe yok." : "Bu klasör boş."}
        </div>
      );
    }
    if (view === "details") {
      const header = (key: SortKey, text: string) => (
        <button
          type="button"
          className={`ex-th${sort.key === key ? " sorted" : ""}`}
          onClick={() =>
            setSort({ key, ascending: sort.key === key ? !sort.ascending : true })
          }
        >
          {text}
          {sort.key === key && (
            <ChevronDown size={12} className={sort.ascending ? "flip" : undefined} />
          )}
        </button>
      );
      return (
        <div className="ex-details" role="grid">
          <div className="ex-details-head" role="row">
            {header("name", "Ad")}
            {header("date", "Değiştirme tarihi")}
            {header("type", "Tür")}
            {header("size", "Boyut")}
          </div>
          {children.map((node) => (
            <div key={node.name} role="row" {...itemProps(node)}>
              <span className="ex-td ex-td-name">
                <NodeIcon node={node} size={16} />
                {label(node)}
              </span>
              <span className="ex-td">{formatDate(node.updatedAt)}</span>
              <span className="ex-td">{typeLabel(node)}</span>
              <span className="ex-td ex-td-size">{formatSize(nodeSize(node))}</span>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className={`ex-grid ex-grid-${view}`}>
        {children.map((node) => (
          <div key={node.name} {...itemProps(node)}>
            <span className="ex-item-icon">
              <NodeIcon node={node} size={iconSize} />
            </span>
            {label(node)}
          </div>
        ))}
      </div>
    );
  };

  const folderTile = (name: string, path: string[], subtitle: string) => (
    <div
      key={name}
      className={`ex-tile${selectedName === name ? " selected" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        setSelectedName(name);
      }}
      onDoubleClick={() => navigateTo(path)}
    >
      <FolderIcon size={40} />
      <span>
        <strong>{name}</strong>
        <small>{subtitle}</small>
      </span>
    </div>
  );

  const renderHome = () => (
    <div className="ex-home">
      <h3 className="ex-section-title">
        <ChevronDown size={12} /> Hızlı erişim
      </h3>
      <div className="ex-tiles">
        {QUICK_ACCESS.map((qa) => folderTile(qa.name, qa.path, "Bu bilgisayarda depolanıyor"))}
      </div>
      <h3 className="ex-section-title">
        <ChevronDown size={12} /> Son kullanılan
      </h3>
      {recent.length === 0 ? (
        <div className="ex-empty small">Son kullanılan dosya yok.</div>
      ) : (
        <div className="ex-details">
          <div className="ex-details-head">
            <span className="ex-th">Ad</span>
            <span className="ex-th">Değiştirme tarihi</span>
            <span className="ex-th">Dosya konumu</span>
          </div>
          {recent.map(({ node, path }) => (
            <div
              key={[...path, node.name].join("/")}
              className="ex-item ex-recent-row"
              onDoubleClick={() => openItem(node, path)}
            >
              <span className="ex-td ex-td-name">
                <NodeIcon node={node} size={16} />
                <span className="ex-item-name">{node.name}</span>
              </span>
              <span className="ex-td">{formatDate(node.updatedAt)}</span>
              <span className="ex-td">{displayName(path[path.length - 1])}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderThisPC = () => (
    <div className="ex-home">
      <h3 className="ex-section-title">
        <ChevronDown size={12} /> Klasörler
      </h3>
      <div className="ex-tiles">
        {QUICK_ACCESS.map((qa) => folderTile(qa.name, qa.path, "Klasör"))}
      </div>
      <h3 className="ex-section-title">
        <ChevronDown size={12} /> Cihazlar ve sürücüler
      </h3>
      <div className="ex-tiles">
        <div
          className={`ex-tile ex-drive${selectedName === "C:" ? " selected" : ""}`}
          onClick={(event) => {
            event.stopPropagation();
            setSelectedName("C:");
          }}
          onDoubleClick={() => navigateTo(["C:"])}
        >
          <HardDriveIcon size={40} />
          <span>
            <strong>Yerel Disk (C:)</strong>
            <span className="ex-drive-bar">
              <span style={{ width: "67%" }} />
            </span>
            <small>1,24 TB boş / 1,86 TB</small>
          </span>
        </div>
      </div>
    </div>
  );

  const addressIcon = isHome ? (
    <Home size={16} />
  ) : isThisPC ? (
    <ComputerIcon size={16} />
  ) : (
    <FolderIcon size={16} />
  );
  const crumbs: { label: string; path: string[] }[] = isHome
    ? [{ label: HOME, path: [] }]
    : isThisPC
      ? [{ label: THIS_PC, path: [THIS_PC] }]
      : [
          { label: THIS_PC, path: [THIS_PC] },
          ...currentPath.map((segment, index) => ({
            label: displayName(segment),
            path: currentPath.slice(0, index + 1),
          })),
        ];

  const sidebarItem = (
    key: string,
    text: string,
    icon: React.ReactNode,
    path: string[],
    pinned = false,
  ) => (
    <button
      type="button"
      key={key}
      className={`ex-nav-item${samePath(path, currentPath) ? " active" : ""}`}
      onClick={() => navigateTo(path)}
      onAuxClick={(event) => {
        if (event.button === 1) onOpenInNewTab(path);
      }}
    >
      {icon}
      <span>{text}</span>
      {pinned && <Pin size={12} className="ex-pin" />}
    </button>
  );

  return (
    <div
      ref={rootRef}
      className="ex-pane"
      hidden={!isActive}
      onKeyDown={handleKeyDown}
      onClick={() => {
        setSelectedName(null);
        setFlyout(null);
      }}
      tabIndex={-1}
    >
      {/* Navigation row: back / forward / up / refresh, address, search */}
      <div className="ex-navbar" onClick={(event) => event.stopPropagation()}>
        <div className="ex-nav-buttons">
          {commandButton("Geri (Alt+Sol ok)", <ArrowLeft size={16} />, () => go(-1), historyIndex === 0)}
          {commandButton(
            "İleri (Alt+Sağ ok)",
            <ArrowRight size={16} />,
            () => go(1),
            historyIndex >= history.length - 1,
          )}
          {commandButton(`Yukarı: ${title}`, <ArrowUp size={16} />, goUp, isHome)}
          {commandButton("Yenile (F5)", <Refresh size={16} />, () => setRefreshTick((n) => n + 1))}
        </div>
        <div className="ex-address" key={refreshTick}>
          <span className="ex-address-icon">{addressIcon}</span>
          <ChevronRight size={12} className="ex-crumb-sep" />
          {crumbs.map((crumb, index) => (
            <React.Fragment key={crumb.path.join("/") || "home"}>
              {index > 0 && <ChevronRight size={12} className="ex-crumb-sep" />}
              <button type="button" className="ex-crumb" onClick={() => navigateTo(crumb.path)}>
                {crumb.label}
              </button>
            </React.Fragment>
          ))}
        </div>
        <label className="ex-search">
          <input
            type="text"
            placeholder={`Ara: ${title}`}
            value={searchVal}
            disabled={isVirtual}
            onChange={(event) => setSearchVal(event.target.value)}
            aria-label={`${title} içinde ara`}
          />
          <Search size={16} />
        </label>
      </div>

      {/* Command bar */}
      <div className="ex-commandbar" ref={commandBarRef} onClick={(event) => event.stopPropagation()}>
        <div className="ex-cmd-group">
          <div className="ex-flyout-root">
            <button
              type="button"
              className="ex-cmd-new"
              disabled={!canEdit}
              aria-expanded={flyout === "new"}
              onClick={() => setFlyout(flyout === "new" ? null : "new")}
            >
              <Add size={16} />
              <span>Yeni</span>
              <ChevronDown size={12} />
            </button>
            {flyout === "new" && (
              <div className="ex-flyout" role="menu">
                <button type="button" role="menuitem" onClick={() => createAndRename("folder")}>
                  <FolderPlus size={16} /> <span>Klasör</span> <kbd>Ctrl+Shift+N</kbd>
                </button>
                <div className="ex-flyout-sep" />
                <button type="button" role="menuitem" onClick={() => createAndRename("text")}>
                  <FilePlus size={16} /> <span>Metin Belgesi</span>
                </button>
              </div>
            )}
          </div>
          <span className="ex-cmd-sep" />
          {commandButton("Kes (Ctrl+X)", <Cut size={16} />, () => toClipboard("cut"), !hasSelection)}
          {commandButton("Kopyala (Ctrl+C)", <Copy size={16} />, () => toClipboard("copy"), !hasSelection)}
          {commandButton("Yapıştır (Ctrl+V)", <ClipboardPaste size={16} />, paste, !clipboard || !canEdit)}
          {commandButton("Yeniden adlandır (F2)", <Rename size={16} />, () => setRenaming(selectedName), !hasSelection)}
          {commandButton("Paylaş", <Share size={16} />, () => void share(), !hasSelection)}
          {commandButton("Sil (Delete)", <Delete size={16} />, remove, !hasSelection)}
          <span className="ex-cmd-sep" />
          <div className="ex-flyout-root">
            <button
              type="button"
              className="ex-cmd-text"
              disabled={isVirtual}
              aria-expanded={flyout === "sort"}
              onClick={() => setFlyout(flyout === "sort" ? null : "sort")}
            >
              <ArrowSort size={16} /> <span>Sırala</span> <ChevronDown size={12} />
            </button>
            {flyout === "sort" && (
              <div className="ex-flyout" role="menu">
                {SORT_OPTIONS.map((option) => (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={sort.key === option.key}
                    key={option.key}
                    onClick={() => {
                      setSort({ ...sort, key: option.key });
                      setFlyout(null);
                    }}
                  >
                    <span className="ex-check">{sort.key === option.key && <Checkmark size={14} />}</span>
                    <span>{option.label}</span>
                  </button>
                ))}
                <div className="ex-flyout-sep" />
                {[true, false].map((ascending) => (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={sort.ascending === ascending}
                    key={String(ascending)}
                    onClick={() => {
                      setSort({ ...sort, ascending });
                      setFlyout(null);
                    }}
                  >
                    <span className="ex-check">{sort.ascending === ascending && <Checkmark size={14} />}</span>
                    <span>{ascending ? "Artan" : "Azalan"}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="ex-flyout-root">
            <button
              type="button"
              className="ex-cmd-text"
              aria-expanded={flyout === "view"}
              onClick={() => setFlyout(flyout === "view" ? null : "view")}
            >
              {VIEW_OPTIONS.find((option) => option.mode === view)?.icon}
              <span>Görünüm</span>
              <ChevronDown size={12} />
            </button>
            {flyout === "view" && (
              <div className="ex-flyout" role="menu">
                {VIEW_OPTIONS.map((option) => (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={view === option.mode}
                    key={option.mode}
                    className={view === option.mode ? "current" : undefined}
                    onClick={() => {
                      setView(option.mode);
                      setFlyout(null);
                    }}
                  >
                    {option.icon} <span>{option.label}</span>
                  </button>
                ))}
                <div className="ex-flyout-sep" />
                <button type="button" role="menuitemcheckbox" aria-checked={detailsPane} onClick={toggleDetailsPane}>
                  <span className="ex-check">{detailsPane && <Checkmark size={14} />}</span>
                  <span>Ayrıntılar bölmesi</span>
                </button>
              </div>
            )}
          </div>
          <div className="ex-flyout-root">
            {commandButton("Diğer seçenekler", <MoreHorizontal size={16} />, () =>
              setFlyout(flyout === "more" ? null : "more"),
            )}
            {flyout === "more" && (
              <div className="ex-flyout" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  disabled={!canEdit || children.length === 0}
                  onClick={() => {
                    setSelectedName(children[0]?.name ?? null);
                    setFlyout(null);
                  }}
                >
                  <SelectAll size={16} /> <span>İlk öğeyi seç</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!selectedName}
                  onClick={() => {
                    setSelectedName(null);
                    setFlyout(null);
                  }}
                >
                  <span className="ex-check" /> <span>Seçimi kaldır</span>
                </button>
                <div className="ex-flyout-sep" />
                <button
                  type="button"
                  role="menuitem"
                  disabled={isVirtual}
                  onClick={() => {
                    setFlyout(null);
                    onOpenInNewTab(currentPath);
                  }}
                >
                  <Add size={16} /> <span>Yeni sekmede aç</span>
                </button>
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          className={`ex-cmd-text ex-details-toggle${detailsPane ? " on" : ""}`}
          aria-pressed={detailsPane}
          onClick={toggleDetailsPane}
        >
          <Info size={16} /> <span>Ayrıntılar</span>
        </button>
      </div>

      <div className="ex-body">
        <nav className="ex-sidebar" aria-label="Gezinti bölmesi" onClick={(event) => event.stopPropagation()}>
          {sidebarItem("home", HOME, <Home size={16} />, [])}
          <div className="ex-nav-sep" />
          {QUICK_ACCESS.map((qa) => sidebarItem(qa.name, qa.name, <FolderIcon size={16} />, qa.path, true))}
          <div className="ex-nav-sep" />
          {sidebarItem("pc", THIS_PC, <ComputerIcon size={16} />, [THIS_PC])}
          {sidebarItem("c", "Yerel Disk (C:)", <HardDriveIcon size={16} />, ["C:"])}
        </nav>

        <main className="ex-content" aria-label={title}>
          {isHome ? renderHome() : isThisPC ? renderThisPC() : renderFolder()}
        </main>

        {detailsPane && (
          <aside className="ex-detail-pane" onClick={(event) => event.stopPropagation()}>
            {selectedNode ? (
              <>
                <div className="ex-detail-preview">
                  <NodeIcon node={selectedNode} size={96} />
                </div>
                <h4>{selectedNode.name}</h4>
                <dl>
                  <dt>Tür</dt>
                  <dd>{typeLabel(selectedNode)}</dd>
                  {nodeSize(selectedNode) !== null && (
                    <>
                      <dt>Boyut</dt>
                      <dd>{formatBytes(nodeSize(selectedNode)!)}</dd>
                    </>
                  )}
                  <dt>Değiştirme tarihi</dt>
                  <dd>{formatDate(selectedNode.updatedAt)}</dd>
                  <dt>Konum</dt>
                  <dd>{currentPath.join("\\")}</dd>
                </dl>
              </>
            ) : (
              <>
                <div className="ex-detail-preview">
                  {isHome ? <Home size={64} /> : isThisPC ? <ComputerIcon size={96} /> : <FolderIcon size={96} />}
                </div>
                <h4>{title}</h4>
                <p className="ex-detail-hint">
                  {itemCount} öğe. Ayrıntılarını görmek için bir öğe seçin.
                </p>
              </>
            )}
          </aside>
        )}
      </div>

      <footer className="ex-status" onClick={(event) => event.stopPropagation()}>
        <span>{itemCount} öğe</span>
        {selectedNode && (
          <span>
            1 öğe seçildi
            {nodeSize(selectedNode) !== null && ` ${formatBytes(nodeSize(selectedNode)!)}`}
          </span>
        )}
        <span className="ex-status-spacer" />
        <button
          type="button"
          className={`ex-status-view${view === "details" ? " on" : ""}`}
          title="Her öğe hakkında bilgi görüntüler"
          aria-label="Ayrıntılar görünümü"
          onClick={() => setView("details")}
        >
          <ViewDetails size={16} />
        </button>
        <button
          type="button"
          className={`ex-status-view${view === "large" ? " on" : ""}`}
          title="Öğeleri büyük küçük resimlerle görüntüler"
          aria-label="Büyük simgeler görünümü"
          onClick={() => setView("large")}
        >
          <ViewGrid size={16} />
        </button>
      </footer>
    </div>
  );
};
