import type { VFSNode } from "../../../context/FSContext";

export type ViewMode = "large" | "medium" | "list" | "details";
export type SortKey = "name" | "date" | "type" | "size";
export interface SortState {
  key: SortKey;
  ascending: boolean;
}

export const HOME = "Giriş";
export const THIS_PC = "Bu Bilgisayar";

const IMAGE_RE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
const CODE_RE = /\.(html?|css|js|ts|tsx|json|md)$/i;

/** File-type column text, as Explorer's Details view shows it. */
export const typeLabel = (node: VFSNode): string => {
  if (node.type === "dir") return "Dosya klasörü";
  if (node.type === "shortcut") return "İnternet Kısayolu";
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
export const nodeSize = (node: VFSNode): number | null =>
  node.type === "file" ? new TextEncoder().encode(node.content ?? "").length : null;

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
  return `${(bytes / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} KB`;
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

/** Folders first (like Explorer), then by the chosen column. */
export const sortNodes = (nodes: VFSNode[], sort: SortState): VFSNode[] => {
  const dir = sort.ascending ? 1 : -1;
  const compare = (a: VFSNode, b: VFSNode) => {
    switch (sort.key) {
      case "date":
        return (Date.parse(a.updatedAt) || 0) - (Date.parse(b.updatedAt) || 0);
      case "type":
        return collator.compare(typeLabel(a), typeLabel(b));
      case "size":
        return (nodeSize(a) ?? -1) - (nodeSize(b) ?? -1);
      default:
        return collator.compare(a.name, b.name);
    }
  };
  return [...nodes].sort((a, b) => {
    const folderA = a.type === "dir" ? 0 : 1;
    const folderB = b.type === "dir" ? 0 : 1;
    if (folderA !== folderB) return folderA - folderB;
    return compare(a, b) * dir || collator.compare(a.name, b.name);
  });
};

const KNOWN_FOLDERS: Record<string, string> = {
  Desktop: "Masaüstü",
  Documents: "Belgeler",
  Downloads: "İndirilenler",
  Pictures: "Resimler",
  Music: "Müzik",
  Videos: "Videolar",
  "C:": "Yerel Disk (C:)",
};

/** Explorer shows known folders and drives by their localized names. */
export const displayName = (segment: string): string => KNOWN_FOLDERS[segment] ?? segment;

/** Tab / window title for a location. */
export const locationTitle = (path: string[]): string => {
  if (path.length === 0) return HOME;
  return displayName(path[path.length - 1]);
};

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
