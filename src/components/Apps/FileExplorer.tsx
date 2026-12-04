import React, { useCallback, useEffect, useState } from "react";
import { useWindow } from "../../context/WindowContext";
import CaptionTabs from "../Common/CaptionTabs";
import { Home } from "../Common/FluentIcons";
import { ComputerIcon, FolderIcon } from "../Common/Win11Icons";
import { ExplorerPane, type ClipboardState } from "./explorer/ExplorerPane";
import {
  HOME,
  THIS_PC,
  locationTitle,
  type SortState,
  type ViewMode,
} from "./explorer/explorerModel";
import "./fileexplorer.css";

interface FileExplorerProps {
  winId: string;
  params?: {
    initialPath?: string[];
  };
}

interface ExplorerTab {
  id: string;
  initialPath: string[];
  path: string[];
}

let tabSeq = 0;
const makeTab = (path: string[]): ExplorerTab => ({
  id: `ex-tab-${Date.now().toString(36)}-${tabSeq++}`,
  initialPath: path,
  path,
});

const VIEW_KEY = "win11_explorer_view";
const readView = (): ViewMode => {
  try {
    const saved = localStorage.getItem(VIEW_KEY);
    if (saved === "large" || saved === "medium" || saved === "list" || saved === "details") {
      return saved;
    }
  } catch {
    /* storage unavailable */
  }
  return "large";
};

const tabIcon = (path: string[]) => {
  if (path.length === 0) return <Home size={16} />;
  if (path.length === 1 && path[0] === THIS_PC) return <ComputerIcon size={16} />;
  return <FolderIcon size={16} />;
};

/**
 * Windows 11 File Explorer: caption tabs, each an independent pane with its
 * own history; clipboard, view and sort are shared across tabs.
 */
export const FileExplorerApp: React.FC<FileExplorerProps> = ({ winId, params }) => {
  const { updateWindowMeta, closeWindow } = useWindow();
  const [tabs, setTabs] = useState<ExplorerTab[]>(() => [makeTab(params?.initialPath ?? [])]);
  const [activeId, setActiveId] = useState(() => tabs[0].id);
  const [lastParams, setLastParams] = useState(params);
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);
  const [view, setViewState] = useState<ViewMode>(readView);
  const [sort, setSort] = useState<SortState>({ key: "name", ascending: true });
  const [detailsPane, setDetailsPane] = useState(false);

  // Opening a folder while Explorer is already open adds a tab for it.
  if (params !== lastParams) {
    setLastParams(params);
    if (params?.initialPath) {
      const tab = makeTab(params.initialPath);
      setTabs((prev) => [...prev, tab]);
      setActiveId(tab.id);
    }
  }

  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const title = locationTitle(active.path);

  useEffect(() => {
    updateWindowMeta(winId, { title: title === HOME ? "Giriş - Dosya Gezgini" : title });
  }, [winId, title, updateWindowMeta]);

  const setView = (next: ViewMode) => {
    setViewState(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* storage unavailable */
    }
  };

  const openTab = useCallback((path: string[]) => {
    const tab = makeTab(path);
    setTabs((prev) => [...prev, tab]);
    setActiveId(tab.id);
  }, []);

  const closeTab = (id: string) => {
    const rest = tabs.filter((tab) => tab.id !== id);
    if (rest.length === 0) {
      closeWindow(winId);
      return;
    }
    if (id === activeId) {
      const index = tabs.findIndex((tab) => tab.id === id);
      setActiveId(rest[Math.min(index, rest.length - 1)].id);
    }
    setTabs(rest);
  };

  const onLocationChange = useCallback(
    (path: string[]) =>
      setTabs((prev) => {
        const current = prev.find((tab) => tab.id === activeId);
        if (!current || JSON.stringify(current.path) === JSON.stringify(path)) return prev;
        return prev.map((tab) => (tab.id === activeId ? { ...tab, path } : tab));
      }),
    [activeId],
  );

  return (
    <div
      className="explorer-container"
      role="application"
      aria-label="Dosya Gezgini"
      onKeyDown={(event) => {
        const ctrl = event.ctrlKey || event.metaKey;
        if (!ctrl) return;
        const key = event.key.toLowerCase();
        if (key === "t") {
          event.preventDefault();
          openTab([]);
        } else if (key === "w") {
          event.preventDefault();
          closeTab(active.id);
        } else if (key === "tab") {
          event.preventDefault();
          const index = tabs.findIndex((tab) => tab.id === active.id);
          const step = event.shiftKey ? -1 : 1;
          setActiveId(tabs[(index + step + tabs.length) % tabs.length].id);
        }
      }}
    >
      <CaptionTabs
        tabs={tabs.map((tab) => ({
          id: tab.id,
          title: locationTitle(tab.path),
          icon: tabIcon(tab.path),
        }))}
        activeId={active.id}
        onSelect={setActiveId}
        onClose={closeTab}
        onNew={() => openTab([])}
        newLabel="Yeni sekme ekle"
      />
      {tabs.map((tab) => (
        <ExplorerPane
          key={tab.id}
          initialPath={tab.initialPath}
          isActive={tab.id === active.id}
          clipboard={clipboard}
          setClipboard={setClipboard}
          view={view}
          setView={setView}
          sort={sort}
          setSort={setSort}
          detailsPane={detailsPane}
          toggleDetailsPane={() => setDetailsPane((value) => !value)}
          onLocationChange={onLocationChange}
          onOpenInNewTab={openTab}
        />
      ))}
    </div>
  );
};

export default FileExplorerApp;
