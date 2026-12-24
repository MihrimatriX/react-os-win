import type { VFSNode } from "../../context/FSContext";
import { foldForSearch } from "../../turkish";

/** What the user typed, looked up in the file system. */
export interface ResolvedPath {
  /** Full path; the parts that exist carry their real spelling. */
  path: string[];
  /** null when nothing is there. */
  node: VFSNode | null;
}

/** `C:` alone needs its backslash; `C:\Users` does not. */
export const formatPath = (path: string[]) =>
  path.length === 1 ? `${path[0]}\\` : path.join("\\");

export const parseCommand = (line: string) => {
  const [, name, rest] = /^\s*(\S*)\s*(.*?)\s*$/s.exec(line)!;
  // `cd..` and `cd\` need no space in cmd.
  const glued = /^(cd|dir)([.\\/].*)$/i.exec(name);
  if (glued) return { name: glued[1].toLowerCase(), rest: `${glued[2]} ${rest}`.trim() };
  return { name: name.toLowerCase(), rest };
};

/** Takes `/s`, `-rf`, `/a:h`… off the argument; what is left is the path. */
export const splitFlags = (argument: string) => {
  const flags: string[] = [];
  let target = argument.trim();
  for (;;) {
    const match =
      /^([/-][a-z]{1,3}(?::\S*)?)(?:\s+|$)/i.exec(target) ??
      /(?:\s+)([/-][a-z]{1,3}(?::\S*)?)$/i.exec(target);
    if (!match) return { flags, target };
    flags.push(match[1].toLowerCase());
    target = target.replace(match[0], "").trim();
  }
};

const findChild = (folder: VFSNode, name: string): VFSNode | null => {
  const children = folder.children ?? {};
  if (Object.hasOwn(children, name)) return children[name];
  const wanted = foldForSearch(name);
  return Object.values(children).find((child) => foldForSearch(child.name) === wanted) ?? null;
};

/**
 * Resolves a path as cmd does: any letter case, quotes optional, `\` or `/`,
 * relative to `cwd` or absolute (`C:\…`, `\…`), plus `~` for the home folder.
 */
export const resolvePath = (
  root: VFSNode,
  cwd: string[],
  input: string,
  home: string[],
): ResolvedPath => {
  const text = input.replace(/"/g, "").trim().replace(/\//g, "\\");
  const parts = text.split("\\").filter(Boolean);

  let path: string[];
  if (/^[a-z]:/i.test(text)) {
    // `C:Users` (no backslash) is relative to the drive in cmd; treat it as the root.
    path = [parts[0].slice(0, 2).toUpperCase()];
    parts[0] = parts[0].slice(2);
  } else if (text.startsWith("\\")) {
    path = cwd.slice(0, 1);
  } else if (parts[0] === "~") {
    path = [...home];
    parts.shift();
  } else {
    path = [...cwd];
  }

  const lookUp = (segments: string[]) =>
    segments.reduce<VFSNode | null>(
      (node, segment) => (node?.children && Object.hasOwn(node.children, segment) ? node.children[segment] : null),
      root,
    );

  let node = lookUp(path);
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (path.length > 1) path = path.slice(0, -1);
      node = lookUp(path);
      continue;
    }
    node = node && findChild(node, part);
    path = [...path, node?.name ?? part];
  }
  return { path, node };
};
