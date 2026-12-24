import type { VFSNode } from "../../../context/FSContext";
import { SYSTEM_INFO } from "../../../systemInfo";
import { foldForSearch, matchesSearch } from "../../../turkish";
import { HOME, QUICK_ACCESS, THIS_PC, locationTitle } from "../../../vfs/places";
import { RECYCLE_BIN } from "../../../vfs/vfsOps";
import { BUNDLED_PHOTOS } from "../../../wallpapers";

export type ViewMode = "large" | "medium" | "list" | "details";
export type SortKey = "name" | "date" | "type" | "size";
export interface SortState {
  key: SortKey;
  ascending: boolean;
}

/** Anything Explorer lists: the node, the folder it is in and its shown name. */
export interface ExplorerItem {
  key: string;
  node: VFSNode;
  path: string[];
  label: string;
}

const IMAGE_RE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
const CODE_RE = /\.(html?|css|js|ts|tsx|json|md)$/i;

/** File-type column text, as Explorer's Details view shows it. */
export const typeLabel = (node: VFSNode): string => {
  if (node.type === "dir") return "Dosya klasörü";
  if (node.type === "shortcut") return node.target ? "Kısayol" : "İnternet Kısayolu";
  if (node.type === "app") return "Kısayol";
  if (/\.txt$/i.test(node.name)) return "Metin Belgesi";
  if (IMAGE_RE.test(node.name)) return "Resim dosyası";
  if (CODE_RE.test(node.name)) {
    return `${node.name.split(".").pop()!.toUpperCase()} Dosyası`;
  }
  const ext = node.name.includes(".") ? node.name.split(".").pop()! : "";
  return ext ? `${ext.toUpperCase()} Dosyası` : "Dosya";
};

/** Size in bytes (UTF-8) for files; null for everything else. */
export const nodeSize = (node: VFSNode): number | null => {
  if (node.type !== "file") return null;
  const content = node.content ?? "";
  const photo = BUNDLED_PHOTOS.find(({ url }) => url === content);
  if (photo) return photo.bytes;
  // Pictures are kept as base64 text, a third longer than the file itself.
  const data = /^data:[^,]*;base64,/.exec(content);
  if (data) return Math.floor(((content.length - data[0].length) * 3) / 4);
  return new TextEncoder().encode(content).length;
};

/** Explorer rounds up to whole KB in the Details view. */
export const formatSize = (bytes: number | null): string => {
  if (bytes === null) return "";
  if (bytes === 0) return "0 KB";
  const kb = Math.ceil(bytes / 1024);
  if (kb < 1024 * 10) return `${kb.toLocaleString("tr-TR")} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`;
};

/** Status-bar style byte count: "1,5 KB", "312 bayt". */
export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} bayt`;
  const kb = bytes / 1024;
  const [value, unit] = kb < 1024 ? [kb, "KB"] : [kb / 1024, "MB"];
  return `${value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} ${unit}`;
};

export const formatDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.toLocaleDateString("tr-TR")} ${date.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
};

const collator = new Intl.Collator("tr-TR", { numeric: true, sensitivity: "base" });

export const makeItem = (node: VFSNode, path: string[]): ExplorerItem => ({
  key: [...path, node.name].join("\\"),
  node,
  path,
  label: node.trashed?.name ?? locationTitle([...path, node.name]),
});

/** When the item was changed, or deleted if it is in the recycle bin. */
export const itemDate = (node: VFSNode) => node.trashed?.at ?? node.updatedAt;

/** Folders first (like Explorer), then by the chosen column. */
export const sortItems = (items: ExplorerItem[], sort: SortState): ExplorerItem[] => {
  const dir = sort.ascending ? 1 : -1;
  const compare = (a: ExplorerItem, b: ExplorerItem) => {
    switch (sort.key) {
      case "date":
        return (Date.parse(itemDate(a.node)) || 0) - (Date.parse(itemDate(b.node)) || 0);
      case "type":
        return collator.compare(typeLabel(a.node), typeLabel(b.node));
      case "size":
        return (nodeSize(a.node) ?? -1) - (nodeSize(b.node) ?? -1);
      default:
        return collator.compare(a.label, b.label);
    }
  };
  return [...items].sort((a, b) => {
    const folderA = a.node.type === "dir" ? 0 : 1;
    const folderB = b.node.type === "dir" ? 0 : 1;
    if (folderA !== folderB) return folderA - folderB;
    return compare(a, b) * dir || collator.compare(a.label, b.label);
  });
};

/** Items below a folder whose name matches, subfolders included. */
export const searchItems = (root: VFSNode, path: string[], query: string): ExplorerItem[] =>
  Object.values(root.children ?? {}).flatMap((child) => {
    const item = makeItem(child, path);
    const below = child.type === "dir" ? searchItems(child, [...path, child.name], query) : [];
    return matchesSearch(query, item.label) ? [item, ...below] : below;
  });

/** What typing a location into the address bar leads to; null if nothing. */
export const resolveAddress = (root: VFSNode, text: string): string[] | null => {
  const same = (a: string, b: string) => foldForSearch(a) === foldForSearch(b);
  const address = text.trim().replace(/^"|"$/g, "");
  if (!address || same(address, HOME)) return [];
  if (same(address, THIS_PC)) return [THIS_PC];
  const place = QUICK_ACCESS.find((path) => same(locationTitle(path), address));
  if (place) return place;
  const path: string[] = [];
  let node = root;
  for (const segment of address.split(/[\\/]+/).filter(Boolean)) {
    const next = Object.values(node.children ?? {}).find(
      (child) => same(child.name, segment) || same(locationTitle([...path, child.name]), segment),
    );
    if (!next) return null;
    path.push(next.name);
    node = next;
  }
  return path;
};

/** Files, folders and bytes inside a folder, all levels deep. */
export const folderStats = (node: VFSNode): { files: number; folders: number; bytes: number } =>
  Object.values(node.children ?? {}).reduce(
    (total, child) => {
      const inner = folderStats(child);
      return {
        files: total.files + inner.files + (child.type === "dir" ? 0 : 1),
        folders: total.folders + inner.folders + (child.type === "dir" ? 1 : 0),
        bytes: total.bytes + inner.bytes + (nodeSize(child) ?? 0),
      };
    },
    { files: 0, folders: 0, bytes: 0 },
  );

/** Text of the "Özellikler" dialog for one or more items. */
export const describeItems = (items: ExplorerItem[]): string => {
  const stats = folderStats({
    name: "",
    type: "dir",
    updatedAt: "",
    children: Object.fromEntries(items.map((item) => [item.key, item.node])),
  });
  const [{ node, path }] = items;
  const lines: (string | false)[] =
    items.length === 1
      ? [
          `Tür: ${typeLabel(node)}`,
          !!node.url && `Adres: ${node.url}`,
          !!node.target && `Hedef: ${node.target.join("\\")}`,
          `Konum: ${(node.trashed?.from ?? path).join("\\") || THIS_PC}`,
          (node.type === "dir" || node.type === "file") && `Boyut: ${formatBytes(stats.bytes)}`,
          node.type === "dir" && `İçerik: ${stats.files} dosya, ${stats.folders - 1} klasör`,
          `Değiştirme tarihi: ${formatDate(node.updatedAt)}`,
          !!node.trashed && `Silinme tarihi: ${formatDate(node.trashed.at)}`,
        ]
      : [
          `İçerik: ${stats.files} dosya, ${stats.folders} klasör`,
          `Toplam boyut: ${formatBytes(stats.bytes)}`,
        ];
  return lines.filter(Boolean).join("\n");
};

const formatDisk = (gb: number) =>
  gb >= 1024
    ? `${(gb / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TB`
    : `${gb} GB`;

export const DISK_USAGE = {
  percent: Math.round((SYSTEM_INFO.diskUsedGB / SYSTEM_INFO.diskTotalGB) * 100),
  text: `${formatDisk(SYSTEM_INFO.diskTotalGB - SYSTEM_INFO.diskUsedGB)} boş, toplam ${formatDisk(SYSTEM_INFO.diskTotalGB)}`,
};

export const isRecycleBinPath = (path: string[]) => path[0] === RECYCLE_BIN;

/** Most recently changed files below the given folders (Home › Recent). */
export const recentFiles = (
  roots: { path: string[]; node: VFSNode | null }[],
  limit = 8,
): { node: VFSNode; path: string[] }[] => {
  const found: { node: VFSNode; path: string[] }[] = [];
  const walk = (node: VFSNode, path: string[], depth: number) => {
    for (const child of Object.values(node.children ?? {})) {
      if (child.type === "file") found.push({ node: child, path });
      else if (child.type === "dir" && depth < 2) walk(child, [...path, child.name], depth + 1);
    }
  };
  roots.forEach(({ path, node }) => node && walk(node, path, 0));
  return found
    .sort((a, b) => (Date.parse(b.node.updatedAt) || 0) - (Date.parse(a.node.updatedAt) || 0))
    .slice(0, limit);
};
