import type { VFSNode } from "../../context/FSContext";
import type { WindowParams } from "../../context/WindowContext";
import { RECYCLE_BIN, RECYCLE_BIN_APP_ID } from "../../vfs/vfsOps";

type OpenApp = (appId: string, params?: WindowParams) => void;

/** Which app opens a file, by extension. */
export const fileAppId = (name: string) =>
  /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name)
    ? "imageviewer"
    : /\.(html|css|jsx?|tsx?|json)$/i.test(name)
      ? "vscode"
      : "notepad";

export const isThisPCNode = (node: VFSNode) => node.type === "app" && node.appId === "explorer";

export const isRecycleBinNode = (node: VFSNode) =>
  node.type === "app" && node.appId === RECYCLE_BIN_APP_ID;

/** False for the icon of an app that has been uninstalled in the Store. */
export const isNodeInstalled = (node: VFSNode, installedAppIds: string[]) =>
  node.type !== "app" ||
  node.appId === "store" ||
  node.appId === RECYCLE_BIN_APP_ID ||
  installedAppIds.includes(node.appId ?? "");

/** Where Explorer goes for items that are places; null for everything else. */
export const nodeLocation = (node: VFSNode, path: string[]): string[] | null => {
  if (node.type === "dir") return [...path, node.name];
  if (node.type === "shortcut" && node.target) return node.target;
  if (isThisPCNode(node)) return ["Bu Bilgisayar"];
  if (isRecycleBinNode(node)) return [RECYCLE_BIN];
  return null;
};

/** Double-click / "Aç" for an item that lives at `path`. */
export const openNode = (node: VFSNode, path: string[], openApp: OpenApp) => {
  const location = nodeLocation(node, path);
  if (location) {
    openApp("explorer", { initialPath: location });
  } else if (node.type === "shortcut") {
    openApp("edge", { url: node.url || "https://www.google.com" });
  } else if (node.type === "app") {
    openApp(node.appId || "explorer");
  } else if (node.type === "file") {
    openApp(fileAppId(node.name), {
      fileName: node.name,
      content: node.content || "",
      filePath: path,
    });
  }
};
