import type { VFSNode } from "../context/FSContext";
import { desktopInnerHeight, nextFreeSlot } from "../components/Desktop/desktopGrid";
import { OS_USER, userPath } from "../osUser";
import { toBundledPhoto } from "../wallpapers";
import {
  RECYCLE_BIN,
  RECYCLE_BIN_APP_ID,
  cloneTree,
  getParentNode,
  uniqueNodeName,
} from "./vfsOps";

/** Bump when a step is added below. */
export const VFS_VERSION = 3;

const now = () => new Date().toISOString();

/** Desktop icons for the known folders, which live next to the Desktop folder. */
export const KNOWN_FOLDER_SHORTCUTS = [
  { name: "Belgeler", folder: "Documents" },
  { name: "İndirilenler", folder: "Downloads" },
  { name: "Resimler", folder: "Pictures" },
];

const LATER_DEFAULT_APPS = [
  { name: "Google Chrome", appId: "edge" },
  { name: "MSI BIOS", appId: "bios" },
  { name: "Görev Yöneticisi", appId: "taskmgr" },
  { name: "Free Download Manager", appId: "fdm" },
  { name: "Torrent İstemcisi", appId: "torrent" },
  { name: "Projelerim", appId: "projects" },
];

const addToDesktop = (icons: Record<string, VFSNode>, node: Omit<VFSNode, "updatedAt">) => {
  icons[node.name] = {
    ...node,
    ...nextFreeSlot(Object.values(icons), desktopInnerHeight()),
    updatedAt: now(),
  };
};

/** v1: folder of an earlier user name, renamed browser, apps added since. */
const migrateLegacyInstall = (root: VFSNode) => {
  const users = getParentNode(root, ["C:", "Users"])?.children;
  if (users) {
    for (const legacy of ["Mirus", "User", "JohnDoe"]) {
      if (legacy === OS_USER.folderName || !users[legacy] || users[OS_USER.folderName]) continue;
      users[OS_USER.folderName] = { ...users[legacy], name: OS_USER.folderName };
      delete users[legacy];
    }
  }
  const icons = getParentNode(root, userPath("Desktop"))?.children;
  if (!icons) return;
  if (icons["Edge Tarayıcı"] && !icons["Google Chrome"]) {
    icons["Google Chrome"] = { ...icons["Edge Tarayıcı"], name: "Google Chrome" };
    delete icons["Edge Tarayıcı"];
  }
  for (const { name, appId } of LATER_DEFAULT_APPS) {
    const present = Object.values(icons).some((node) => node.type === "app" && node.appId === appId);
    if (!present && !icons[name]) addToDesktop(icons, { name, type: "app", appId });
  }
};

/** v2: a real recycle bin, and desktop folders that are the Explorer ones. */
const migrateDesktopFolders = (root: VFSNode) => {
  const icons = getParentNode(root, userPath("Desktop"))?.children;
  if (!icons) return;

  const bin = Object.values(icons).find(
    (node) => node.type === "app" && node.appId === "explorer" && /geri/i.test(node.name),
  );
  if (bin) bin.appId = RECYCLE_BIN_APP_ID;
  else if (!Object.values(icons).some((node) => node.appId === RECYCLE_BIN_APP_ID)) {
    const name = uniqueNodeName(icons, RECYCLE_BIN);
    addToDesktop(icons, { name, type: "app", appId: RECYCLE_BIN_APP_ID });
  }

  for (const { name, folder } of KNOWN_FOLDER_SHORTCUTS) {
    const old = icons[name];
    const target = getParentNode(root, userPath(folder));
    if (old?.type !== "dir" || target?.type !== "dir") continue;
    target.children ??= {};
    for (const child of Object.values(old.children ?? {})) {
      const twin = target.children[child.name];
      if (twin && twin.type === child.type && twin.type === "file" && twin.content === child.content) continue;
      const moved = cloneTree(child);
      moved.name = uniqueNodeName(target.children, child.name);
      target.children[moved.name] = moved;
    }
    icons[name] = {
      name,
      type: "shortcut",
      target: userPath(folder),
      x: old.x,
      y: old.y,
      updatedAt: now(),
    };
  }
};

/** v3: the sample photo no longer comes from another site. */
const migrateSamplePhotos = (node: VFSNode) => {
  if (node.type === "file" && node.content) node.content = toBundledPhoto(node.content);
  Object.values(node.children ?? {}).forEach(migrateSamplePhotos);
};

/** Brings a saved tree up to date in place. Each step runs once per install. */
export const migrateVfs = (root: VFSNode, fromVersion: number) => {
  if (fromVersion < 1) migrateLegacyInstall(root);
  if (fromVersion < 2) migrateDesktopFolders(root);
  if (fromVersion < 3) migrateSamplePhotos(root);
  return root;
};
