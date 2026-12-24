import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  desktopInnerHeight,
  nextFreeSlot,
  arrangeNewDesktop,
} from "../components/Desktop/desktopGrid";
import {
  faviconUrl,
  migrateLegacyUrl,
  readBrowserBookmarks,
  saveBrowserBookmarks,
  unseenDefaultBookmarks,
  webShortcutName,
  type BrowserBookmark,
} from "../browserBookmarks";
import { OS_USER, userPath } from "../osUser";
import {
  RECYCLE_BIN,
  RECYCLE_BIN_APP_ID,
  cloneTree,
  createNodeInTree,
  ensureRecycleBin,
  getParentNode,
  nameProblem,
  protectionProblem,
  removeNodeInTree,
  renameNodeInTree,
  restoreNodeInTree,
  transferProblem,
  trashNodeInTree,
  uniqueNodeName,
} from "../vfs/vfsOps";
import { VFS_VERSION, migrateVfs } from "../vfs/vfsMigrations";
import { BUNDLED_PHOTOS } from "../wallpapers";

const DESKTOP_PATH = userPath("Desktop");
const VERSION_KEY = "win11_vfs_version";

export type NodeType = "file" | "dir" | "app" | "shortcut";

export interface VFSNode {
  name: string;
  type: NodeType;
  content?: string; // Text content for files
  appId?: string; // App key (e.g. 'notepad', 'edge') for shortcuts
  url?: string; // Target URL for browser shortcuts
  iconUrl?: string; // Optional favicon for browser shortcuts
  target?: string[]; // Folder a (non-web) shortcut opens
  trashed?: { name: string; from: string[]; at: string }; // Set while in the recycle bin
  children?: { [name: string]: VFSNode }; // Subnodes for directories
  x?: number; // Custom desktop X coordinate (if located on Desktop)
  y?: number; // Custom desktop Y coordinate (if located on Desktop)
  updatedAt: string;
}

export interface FSContextType {
  fs: VFSNode;
  createFile: (
    path: string[],
    name: string,
    content?: string,
    appId?: string,
  ) => void;
  createDirectory: (path: string[], name: string) => void;
  createUniqueFile: (
    path: string[],
    name: string,
    content?: string,
    appId?: string,
  ) => string;
  createUniqueDirectory: (path: string[], name: string) => string;
  upsertWebShortcut: (name: string, url: string, iconUrl?: string) => void;
  /** Returns why the item cannot be renamed, or null once it has been. */
  renameNode: (path: string[], oldName: string, newName: string) => string | null;
  transferNode: (
    sourcePath: string[],
    name: string,
    destinationPath: string[],
    action: "copy" | "move",
  ) => string | null;
  /**
   * Moves an item to the recycle bin, or deletes it for good when asked to (or
   * when it is in the bin already). Returns why it cannot, or null on success.
   */
  deleteNode: (path: string[], name: string, permanent?: boolean) => string | null;
  restoreFromRecycleBin: (name: string) => void;
  emptyRecycleBin: () => void;
  updateFileContent: (path: string[], name: string, content: string) => void;
  updateNodePosition: (name: string, x: number, y: number) => void;
  updateNodePositions: (positions: Record<string, { x: number; y: number }>) => void;
  getDesktopNodes: () => VFSNode[];
  getNodeByPath: (path: string[]) => VFSNode | null;
}

const FSContext = createContext<FSContextType | undefined>(undefined);

const pathsEqual = (left: string[], right: string[]) =>
  left.length === right.length &&
  left.every((segment, index) => segment === right[index]);

/** "rapor.txt" pasted next to itself becomes "rapor - Kopya.txt". */
const copyName = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)} - Kopya${name.slice(dot)}` : `${name} - Kopya`;
};

const normalizeShortcutUrl = (value: string) => {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.href;
  } catch {
    return "";
  }
};

const ensureBrowserShortcuts = (
  root: VFSNode,
  bookmarks: BrowserBookmark[],
) => {
  const desktop = getParentNode(root, DESKTOP_PATH);
  if (desktop?.type !== "dir") return;
  if (!desktop.children) desktop.children = {};

  for (const node of Object.values(desktop.children)) {
    if (node.type !== "shortcut" || !node.url) continue;
    node.url = migrateLegacyUrl(node.url);
    // Icons are derived from the address, so saved desktops get new logos too.
    node.iconUrl = faviconUrl(node.url) || node.iconUrl;
  }

  for (const bookmark of bookmarks) {
    const url = normalizeShortcutUrl(bookmark.url);
    if (!url) continue;
    const existing = Object.values(desktop.children).find(
      (node) =>
        node.type === "shortcut" &&
        normalizeShortcutUrl(node.url || "") === url,
    );
    if (existing) continue;

    const requestedName = webShortcutName(bookmark.name, url);
    const finalName = uniqueNodeName(desktop.children, requestedName);
    const coords = nextFreeSlot(
      Object.values(desktop.children),
      desktopInnerHeight(),
    );
    desktop.children[finalName] = {
      name: finalName,
      type: "shortcut",
      appId: "edge",
      url,
      iconUrl: faviconUrl(url),
      ...coords,
      updatedAt: new Date().toISOString(),
    };
  }
};

// Default initial virtual file system structure
const initialFS: VFSNode = {
  name: "root",
  type: "dir",
  updatedAt: new Date().toISOString(),
  children: {
    "C:": {
      name: "C:",
      type: "dir",
      updatedAt: new Date().toISOString(),
      children: {
        Users: {
          name: "Users",
          type: "dir",
          updatedAt: new Date().toISOString(),
          children: {
            [OS_USER.folderName]: {
              name: OS_USER.folderName,
              type: "dir",
              updatedAt: new Date().toISOString(),
              children: {
                Desktop: {
                  name: "Desktop",
                  type: "dir",
                  updatedAt: new Date().toISOString(),
                  children: {
                    "Bu Bilgisayar": {
                      name: "Bu Bilgisayar",
                      type: "app",
                      appId: "explorer",
                      x: 20,
                      y: 20,
                      updatedAt: new Date().toISOString(),
                    },
                    Projelerim: {
                      name: "Projelerim",
                      type: "app",
                      appId: "projects",
                      x: 320,
                      y: 20,
                      updatedAt: new Date().toISOString(),
                    },
                    "Google Chrome": {
                      name: "Google Chrome",
                      type: "app",
                      appId: "edge",
                      x: 20,
                      y: 130,
                      updatedAt: new Date().toISOString(),
                    },
                    "Not Defteri": {
                      name: "Not Defteri",
                      type: "app",
                      appId: "notepad",
                      x: 20,
                      y: 240,
                      updatedAt: new Date().toISOString(),
                    },
                    "Hesap Makinesi": {
                      name: "Hesap Makinesi",
                      type: "app",
                      appId: "calculator",
                      x: 20,
                      y: 350,
                      updatedAt: new Date().toISOString(),
                    },
                    Terminal: {
                      name: "Terminal",
                      type: "app",
                      appId: "cmd",
                      x: 120,
                      y: 20,
                      updatedAt: new Date().toISOString(),
                    },
                    Ayarlar: {
                      name: "Ayarlar",
                      type: "app",
                      appId: "settings",
                      x: 120,
                      y: 130,
                      updatedAt: new Date().toISOString(),
                    },
                    "Geri Dönüşüm Kutusu": {
                      name: "Geri Dönüşüm Kutusu",
                      type: "app",
                      appId: RECYCLE_BIN_APP_ID,
                      x: 120,
                      y: 240,
                      updatedAt: new Date().toISOString(),
                    },
                    Belgeler: {
                      name: "Belgeler",
                      type: "shortcut",
                      target: userPath("Documents"),
                      x: 220,
                      y: 20,
                      updatedAt: new Date().toISOString(),
                    },
                    İndirilenler: {
                      name: "İndirilenler",
                      type: "shortcut",
                      target: userPath("Downloads"),
                      x: 220,
                      y: 130,
                      updatedAt: new Date().toISOString(),
                    },
                    Resimler: {
                      name: "Resimler",
                      type: "shortcut",
                      target: userPath("Pictures"),
                      x: 220,
                      y: 240,
                      updatedAt: new Date().toISOString(),
                    },
                    "MS Paint": {
                      name: "MS Paint",
                      type: "app",
                      appId: "paint",
                      x: 320,
                      y: 130,
                      updatedAt: new Date().toISOString(),
                    },
                    "VS Code": {
                      name: "VS Code",
                      type: "app",
                      appId: "vscode",
                      x: 320,
                      y: 240,
                      updatedAt: new Date().toISOString(),
                    },
                    "Mayın Tarlası": {
                      name: "Mayın Tarlası",
                      type: "app",
                      appId: "minesweeper",
                      x: 320,
                      y: 350,
                      updatedAt: new Date().toISOString(),
                    },
                    Kamera: {
                      name: "Kamera",
                      type: "app",
                      appId: "camera",
                      x: 420,
                      y: 20,
                      updatedAt: new Date().toISOString(),
                    },
                    "Microsoft Store": {
                      name: "Microsoft Store",
                      type: "app",
                      appId: "store",
                      x: 420,
                      y: 130,
                      updatedAt: new Date().toISOString(),
                    },
                    "Windows Copilot": {
                      name: "Windows Copilot",
                      type: "app",
                      appId: "copilot",
                      x: 420,
                      y: 240,
                      updatedAt: new Date().toISOString(),
                    },
                    "Görev Yöneticisi": {
                      name: "Görev Yöneticisi",
                      type: "app",
                      appId: "taskmgr",
                      x: 420,
                      y: 350,
                      updatedAt: new Date().toISOString(),
                    },
                    "Hava Durumu": {
                      name: "Hava Durumu",
                      type: "app",
                      appId: "weather",
                      x: 520,
                      y: 20,
                      updatedAt: new Date().toISOString(),
                    },
                    "MSI BIOS": {
                      name: "MSI BIOS",
                      type: "app",
                      appId: "bios",
                      x: 520,
                      y: 130,
                      updatedAt: new Date().toISOString(),
                    },
                    "Free Download Manager": {
                      name: "Free Download Manager",
                      type: "app",
                      appId: "fdm",
                      x: 520,
                      y: 240,
                      updatedAt: new Date().toISOString(),
                    },
                    "Torrent İstemcisi": {
                      name: "Torrent İstemcisi",
                      type: "app",
                      appId: "torrent",
                      x: 520,
                      y: 350,
                      updatedAt: new Date().toISOString(),
                    },
                  },
                },
                Documents: {
                  name: "Documents",
                  type: "dir",
                  updatedAt: new Date().toISOString(),
                  children: {
                    "notlar.txt": {
                      name: "notlar.txt",
                      type: "file",
                      content:
                        "Geliştirilecekler:\n- Pencere yönetimi geliştirilecek [x]\n- LocalStorage entegrasyonu [x]\n- MSI Boot sekansı [x]",
                      updatedAt: new Date().toISOString(),
                    },
                  },
                },
                Downloads: {
                  name: "Downloads",
                  type: "dir",
                  updatedAt: new Date().toISOString(),
                  children: {},
                },
                Pictures: {
                  name: "Pictures",
                  type: "dir",
                  updatedAt: new Date().toISOString(),
                  children: Object.fromEntries(
                    BUNDLED_PHOTOS.map(({ name, url }) => [
                      `${name}.webp`,
                      {
                        name: `${name}.webp`,
                        type: "file" as const,
                        content: url,
                        updatedAt: new Date().toISOString(),
                      },
                    ]),
                  ),
                },
              },
            },
          },
        },
      },
    },
  },
};

export const FSProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [fs, setFs] = useState<VFSNode>(() => {
    const saved = localStorage.getItem("win11_vfs");
    if (saved) {
      try {
        const parsed: VFSNode = JSON.parse(saved);
        migrateVfs(parsed, Number(localStorage.getItem(VERSION_KEY)) || 0);
        ensureRecycleBin(parsed);
        // Only never-offered defaults: a shortcut the user deleted stays deleted.
        ensureBrowserShortcuts(parsed, unseenDefaultBookmarks());
        return parsed;
      } catch (e) {
        console.error(
          "Error parsing VFS from localStorage, using initial layout",
          e,
        );
      }
    }
    const fresh = cloneTree(initialFS);
    ensureRecycleBin(fresh);
    ensureBrowserShortcuts(fresh, readBrowserBookmarks());
    arrangeNewDesktop(
      Object.values(getParentNode(fresh, DESKTOP_PATH)?.children ?? {}),
      window.innerWidth,
      desktopInnerHeight(),
    );
    return fresh;
  });
  // Readers get the current tree both while rendering and in commands that go
  // on after a question was answered, so this cannot wait for an effect.
  const fsRef = useRef(fs);
  // eslint-disable-next-line react-hooks/refs
  fsRef.current = fs;

  // Defaults now have their bookmark + desktop shortcut; mark them offered so
  // the user's removals stick on later loads.
  useEffect(() => {
    try {
      saveBrowserBookmarks(readBrowserBookmarks());
    } catch {
      /* storage unavailable: defaults are simply offered again next time */
    }
  }, []);

  // Save VFS change to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("win11_vfs", JSON.stringify(fs));
      // After the tree, so a failed save is migrated again next time.
      localStorage.setItem(VERSION_KEY, String(VFS_VERSION));
    } catch (error) {
      console.error("VFS kaydedilemedi; depolama alanı dolmuş olabilir", error);
      window.dispatchEvent(new CustomEvent("vfs-storage-error"));
    }
  }, [fs]);

  // Find a specific node by path
  const getNodeByPath = useCallback(
    (path: string[]): VFSNode | null => getParentNode(fsRef.current, path),
    [],
  );

  const addChild = (path: string[], node: VFSNode) => {
    setFs((prevFs) => {
      const parent = getParentNode(prevFs, path);
      if (!parent || parent.type !== "dir") return prevFs;
      const coords =
        pathsEqual(path, DESKTOP_PATH)
          ? nextFreeSlot(
              Object.values(parent.children || {}),
              desktopInnerHeight(),
            )
          : {};
      return createNodeInTree(prevFs, path, { ...node, ...coords });
    });
  };

  const createFile = (
    path: string[],
    name: string,
    content = "",
    appId?: string,
  ) => {
    addChild(path, {
      name,
      type: appId ? "app" : "file",
      content,
      appId,
      updatedAt: new Date().toISOString(),
    });
  };

  const createDirectory = (path: string[], name: string) => {
    addChild(path, {
      name,
      type: "dir",
      children: {},
      updatedAt: new Date().toISOString(),
    });
  };

  const createUniqueFile = (
    path: string[],
    name: string,
    content = "",
    appId?: string,
  ) => {
    const parent = getParentNode(fs, path);
    const finalName = uniqueNodeName(parent?.children, name);
    createFile(path, finalName, content, appId);
    return finalName;
  };

  const createUniqueDirectory = (path: string[], name: string) => {
    const parent = getParentNode(fs, path);
    const finalName = uniqueNodeName(parent?.children, name);
    createDirectory(path, finalName);
    return finalName;
  };

  const upsertWebShortcut = useCallback(
    (name: string, rawUrl: string, requestedIconUrl?: string) => {
      const url = normalizeShortcutUrl(rawUrl);
      if (!url) return;

      setFs((prevFs) => {
        const desktop = getParentNode(prevFs, DESKTOP_PATH);
        if (desktop?.type !== "dir") return prevFs;
        const existing = Object.values(desktop.children || {}).find(
          (node) =>
            node.type === "shortcut" &&
            normalizeShortcutUrl(node.url || "") === url,
        );
        const iconUrl = requestedIconUrl || faviconUrl(url);

        if (existing) {
          if (existing.iconUrl === iconUrl && existing.appId === "edge") {
            return prevFs;
          }
          const newFs = cloneTree(prevFs);
          const nextDesktop = getParentNode(newFs, DESKTOP_PATH);
          const nextExisting = Object.values(nextDesktop?.children || {}).find(
            (node) =>
              node.type === "shortcut" &&
              normalizeShortcutUrl(node.url || "") === url,
          );
          if (!nextExisting) return prevFs;
          nextExisting.iconUrl = iconUrl;
          nextExisting.appId = "edge";
          nextExisting.updatedAt = new Date().toISOString();
          return newFs;
        }

        const newFs = cloneTree(prevFs);
        const nextDesktop = getParentNode(newFs, DESKTOP_PATH);
        if (nextDesktop?.type !== "dir") return prevFs;
        if (!nextDesktop.children) nextDesktop.children = {};
        const finalName = uniqueNodeName(
          nextDesktop.children,
          webShortcutName(name, url),
        );
        const coords = nextFreeSlot(
          Object.values(nextDesktop.children),
          desktopInnerHeight(),
        );
        nextDesktop.children[finalName] = {
          name: finalName,
          type: "shortcut",
          appId: "edge",
          url,
          iconUrl,
          ...coords,
          updatedAt: new Date().toISOString(),
        };
        return newFs;
      });
    },
    [],
  );

  const renameNode = (path: string[], oldName: string, newName: string) => {
    const problem =
      protectionProblem(fsRef.current, path, oldName, "rename") ??
      nameProblem(fsRef.current, path, newName, oldName);
    if (!problem) setFs((prevFs) => renameNodeInTree(prevFs, path, oldName, newName));
    return problem;
  };

  const transferNode = (
    sourcePath: string[],
    name: string,
    destinationPath: string[],
    action: "copy" | "move",
  ) => {
    if (action === "move" && pathsEqual(sourcePath, destinationPath)) return null;
    const problem = transferProblem(fsRef.current, sourcePath, name, destinationPath, action);
    if (problem) return problem;
    setFs((prevFs) => {
      if (transferProblem(prevFs, sourcePath, name, destinationPath, action)) return prevFs;
      const newFs = cloneTree(prevFs);
      const sourceParent = getParentNode(newFs, sourcePath);
      const destination = getParentNode(newFs, destinationPath);
      const source = sourceParent?.children?.[name];
      if (!sourceParent?.children || !source || !destination) return prevFs;

      if (!destination.children) destination.children = {};
      const finalName = uniqueNodeName(
        destination.children,
        pathsEqual(sourcePath, destinationPath) ? copyName(source.trashed?.name ?? name) : (source.trashed?.name ?? name),
      );
      const transferred = cloneTree(source);
      transferred.name = finalName;
      delete transferred.trashed;
      if (action === "copy") transferred.updatedAt = new Date().toISOString();

      if (pathsEqual(destinationPath, DESKTOP_PATH)) {
        const coords = nextFreeSlot(
          Object.values(destination.children),
          desktopInnerHeight(),
        );
        transferred.x = coords.x;
        transferred.y = coords.y;
      } else {
        delete transferred.x;
        delete transferred.y;
      }

      destination.children[finalName] = transferred;
      if (action === "move") delete sourceParent.children[name];
      return newFs;
    });
    return null;
  };

  // Delete folder or file
  const deleteNode = (path: string[], name: string, permanent = false) => {
    const problem = protectionProblem(fsRef.current, path, name, "delete");
    if (problem) return problem;
    const forGood = permanent || path[0] === RECYCLE_BIN;
    setFs((prevFs) => (forGood ? removeNodeInTree : trashNodeInTree)(prevFs, path, name));
    return null;
  };

  const restoreFromRecycleBin = (name: string) => {
    setFs((prevFs) => {
      const from = prevFs.children?.[RECYCLE_BIN]?.children?.[name]?.trashed?.from;
      const next = restoreNodeInTree(prevFs, name);
      if (!from || !pathsEqual(from, DESKTOP_PATH)) return next;
      // Its old cell may be taken by now.
      const icons = Object.values(getParentNode(next, DESKTOP_PATH)?.children ?? {});
      const restored = icons.find((node) => node.x === undefined && node.y === undefined);
      if (restored) Object.assign(restored, nextFreeSlot(icons, desktopInnerHeight()));
      return next;
    });
  };

  const emptyRecycleBin = () => {
    setFs((prevFs) => {
      if (!Object.keys(prevFs.children?.[RECYCLE_BIN]?.children ?? {}).length) return prevFs;
      const next = cloneTree(prevFs);
      next.children![RECYCLE_BIN].children = {};
      return next;
    });
  };

  // Update file content
  const updateFileContent = (path: string[], name: string, content: string) => {
    setFs((prevFs) => {
      const newFs = cloneTree(prevFs);
      const parent = getParentNode(newFs, path);
      if (parent && parent.children && parent.children[name]) {
        parent.children[name].content = content;
        parent.children[name].updatedAt = new Date().toISOString();
      }
      return newFs;
    });
  };

  // Update desktop icon position (drag-drop)
  const updateNodePosition = (name: string, x: number, y: number) => {
    updateNodePositions({ [name]: { x, y } });
  };

  const updateNodePositions = (
    positions: Record<string, { x: number; y: number }>,
  ) => {
    setFs((prevFs) => {
      const desktop = getParentNode(prevFs, DESKTOP_PATH);
      if (!desktop?.children) return prevFs;

      let changed = false;
      for (const name of Object.keys(positions)) {
        const node = desktop.children[name];
        const next = positions[name];
        if (node && (node.x !== next.x || node.y !== next.y)) {
          changed = true;
          break;
        }
      }
      if (!changed) return prevFs;

      const newFs = cloneTree(prevFs);
      const nextDesktop = getParentNode(newFs, DESKTOP_PATH);
      if (!nextDesktop?.children) return prevFs;
      for (const name of Object.keys(positions)) {
        const node = nextDesktop.children[name];
        const next = positions[name];
        if (node) {
          node.x = next.x;
          node.y = next.y;
        }
      }
      return newFs;
    });
  };

  const getDesktopNodes = useCallback((): VFSNode[] => {
    const desktop = getParentNode(fsRef.current, DESKTOP_PATH);
    if (desktop && desktop.children) {
      return Object.values(desktop.children);
    }
    return [];
  }, []);

  return (
    <FSContext.Provider
      value={{
        fs,
        createFile,
        createDirectory,
        createUniqueFile,
        createUniqueDirectory,
        upsertWebShortcut,
        renameNode,
        transferNode,
        deleteNode,
        restoreFromRecycleBin,
        emptyRecycleBin,
        updateFileContent,
        updateNodePosition,
        updateNodePositions,
        getDesktopNodes,
        getNodeByPath,
      }}
    >
      {children}
    </FSContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useFS = () => {
  const context = useContext(FSContext);
  if (!context) throw new Error("useFS must be used within a FSProvider");
  return context;
};
