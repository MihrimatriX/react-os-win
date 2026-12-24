import type { VFSNode } from "../context/FSContext";
import { userPath } from "../osUser";
import { locationTitle } from "./places";

/** Root-level folder that holds deleted items; also its name in Explorer. */
export const RECYCLE_BIN = "Geri Dönüşüm Kutusu";
/** Desktop icon that opens it. Told apart by id, so renaming it is safe. */
export const RECYCLE_BIN_APP_ID = "recyclebin";

const pathKey = (path: string[]) => JSON.stringify(path);

const SYSTEM_FOLDERS = new Set(
  [
    ["C:"],
    ["C:", "Users"],
    userPath(),
    userPath("Desktop"),
    userPath("Documents"),
    userPath("Downloads"),
    userPath("Pictures"),
    [RECYCLE_BIN],
  ].map(pathKey),
);

/** Folders the simulated Windows needs; they cannot be deleted, moved or renamed. */
export const isSystemFolder = (path: string[]) => SYSTEM_FOLDERS.has(pathKey(path));

// ponytail: plain JSON tree only; swap if VFS ever holds non-cloneable refs
export const cloneTree = (node: VFSNode): VFSNode => structuredClone(node);

export const uniqueNodeName = (
  children: Record<string, VFSNode> | undefined,
  requestedName: string,
) => {
  if (!children?.[requestedName]) return requestedName;
  const dotIndex = requestedName.lastIndexOf(".");
  const hasExtension = dotIndex > 0;
  const stem = hasExtension ? requestedName.slice(0, dotIndex) : requestedName;
  const extension = hasExtension ? requestedName.slice(dotIndex) : "";
  let index = 2;
  let candidate = `${stem} (${index})${extension}`;
  while (children[candidate]) {
    index += 1;
    candidate = `${stem} (${index})${extension}`;
  }
  return candidate;
};

export const getParentNode = (root: VFSNode, path: string[]): VFSNode | null => {
  let current = root;
  for (const segment of path) {
    if (!current.children?.[segment]) return null;
    current = current.children[segment];
  }
  return current;
};

/** Pure create — returns the same reference if the parent is missing or the
 * name is taken (never overwrites; use updateFileContent for that). */
export const createNodeInTree = (
  root: VFSNode,
  path: string[],
  node: VFSNode,
): VFSNode => {
  const target = getParentNode(root, path);
  if (target?.type !== "dir" || target.children?.[node.name]) return root;
  const next = cloneTree(root);
  const parent = getParentNode(next, path)!;
  if (!parent.children) parent.children = {};
  parent.children[node.name] = node;
  return next;
};

/** Why an item cannot be deleted, moved or renamed; null when it can. */
export const protectionProblem = (
  root: VFSNode,
  path: string[],
  name: string,
  action: "delete" | "move" | "rename",
): string | null => {
  const verb = { delete: "silinemez", move: "taşınamaz", rename: "yeniden adlandırılamaz" }[action];
  if (isSystemFolder([...path, name])) {
    return `"${locationTitle([...path, name])}" bir Windows sistem klasörü olduğu için ${verb}.`;
  }
  const node = getParentNode(root, path)?.children?.[name];
  if (!node) return `"${name}" artık bu konumda değil.`;
  if (node.appId === RECYCLE_BIN_APP_ID && action !== "rename") {
    return `"${name}" masaüstünün bir parçası olduğu için ${verb}.`;
  }
  return null;
};

/** Why `newName` cannot be given to an item in `path`; null when it can. */
export const nameProblem = (
  root: VFSNode,
  path: string[],
  newName: string,
  oldName?: string,
): string | null => {
  const name = newName.trim();
  if (!name) return "Bir dosya adı yazmalısınız.";
  if (/[\\/:*?"<>|]/.test(name)) {
    return 'Dosya adı şu karakterleri içeremez: \\ / : * ? " < > |';
  }
  if (/^\.+$/.test(name)) return "Bu ad kullanılamaz.";
  if (name !== oldName && getParentNode(root, path)?.children?.[name]) {
    return `"${name}" adında bir öğe zaten var.`;
  }
  return null;
};

/** Why an item cannot be pasted into `destination`; null when it can. */
export const transferProblem = (
  root: VFSNode,
  sourcePath: string[],
  name: string,
  destination: string[],
  action: "copy" | "move",
): string | null => {
  const source = getParentNode(root, sourcePath)?.children?.[name];
  if (!source) return `"${name}" bulunamadı. Taşınmış veya silinmiş olabilir.`;
  if (getParentNode(root, destination)?.type !== "dir") return "Hedef klasör artık yok.";
  const self = [...sourcePath, name];
  if (
    source.type === "dir" &&
    destination.length >= self.length &&
    self.every((segment, index) => segment === destination[index])
  ) {
    return "Hedef klasör, kaynak klasörün bir alt klasörü.";
  }
  return action === "move" ? protectionProblem(root, sourcePath, name, "move") : null;
};

/** Pure delete — returns the same reference if there is nothing to delete. */
export const removeNodeInTree = (root: VFSNode, path: string[], name: string): VFSNode => {
  if (!getParentNode(root, path)?.children?.[name]) return root;
  const next = cloneTree(root);
  delete getParentNode(next, path)!.children![name];
  return next;
};

export const ensureRecycleBin = (root: VFSNode) => {
  root.children ??= {};
  root.children[RECYCLE_BIN] ??= {
    name: RECYCLE_BIN,
    type: "dir",
    children: {},
    updatedAt: new Date().toISOString(),
  };
  return (root.children[RECYCLE_BIN].children ??= {});
};

/** Pure move to the recycle bin; the item remembers where it came from. */
export const trashNodeInTree = (root: VFSNode, path: string[], name: string): VFSNode => {
  const node = getParentNode(root, path)?.children?.[name];
  if (!node) return root;
  const next = removeNodeInTree(root, path, name);
  const bin = ensureRecycleBin(next);
  const trashed = cloneTree(node);
  delete trashed.x;
  delete trashed.y;
  trashed.trashed = { name, from: path, at: new Date().toISOString() };
  trashed.name = uniqueNodeName(bin, name);
  bin[trashed.name] = trashed;
  return next;
};

/** Pure restore; recreates the original folder when it is gone. */
export const restoreNodeInTree = (root: VFSNode, binName: string): VFSNode => {
  const node = root.children?.[RECYCLE_BIN]?.children?.[binName];
  if (!node?.trashed) return root;
  const next = removeNodeInTree(root, [RECYCLE_BIN], binName);
  let folder = next;
  for (const segment of node.trashed.from) {
    folder.children ??= {};
    folder.children[segment] ??= {
      name: segment,
      type: "dir",
      children: {},
      updatedAt: new Date().toISOString(),
    };
    folder = folder.children[segment];
  }
  folder.children ??= {};
  const restored = cloneTree(node);
  restored.name = uniqueNodeName(folder.children, node.trashed.name);
  delete restored.trashed;
  folder.children[restored.name] = restored;
  return next;
};

/** Pure rename — no-op if missing, empty name, or collision. */
export const renameNodeInTree = (
  root: VFSNode,
  path: string[],
  oldName: string,
  newName: string,
): VFSNode => {
  const trimmed = newName.trim();
  if (!trimmed || trimmed === oldName) return root;
  const next = cloneTree(root);
  const parent = getParentNode(next, path);
  const source = parent?.children?.[oldName];
  if (!parent?.children || !source || parent.children[trimmed]) return root;
  const renamed = cloneTree(source);
  renamed.name = trimmed;
  renamed.updatedAt = new Date().toISOString();
  parent.children[trimmed] = renamed;
  delete parent.children[oldName];
  return next;
};

export const makeEmptyRoot = (): VFSNode => ({
  name: "root",
  type: "dir",
  updatedAt: new Date().toISOString(),
  children: {
    Desktop: {
      name: "Desktop",
      type: "dir",
      children: {},
      updatedAt: new Date().toISOString(),
    },
  },
});
