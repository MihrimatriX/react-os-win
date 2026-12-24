import { describe, expect, it } from "vitest";
import type { VFSNode } from "../context/FSContext";
import { OS_USER, userPath } from "../osUser";
import { migrateVfs } from "./vfsMigrations";
import { getParentNode } from "./vfsOps";

const at = "2026-01-01T00:00:00.000Z";
const dir = (name: string, ...children: VFSNode[]): VFSNode => ({
  name,
  type: "dir",
  updatedAt: at,
  children: Object.fromEntries(children.map((child) => [child.name, child])),
});
const file = (name: string, content: string): VFSNode => ({ name, type: "file", content, updatedAt: at });

const savedTree = (...desktop: VFSNode[]) =>
  dir(
    "root",
    dir(
      "C:",
      dir(
        "Users",
        dir(
          OS_USER.folderName,
          dir("Desktop", ...desktop),
          dir("Documents", file("notlar.txt", "a")),
          dir("Downloads"),
          dir("Pictures", file("Doğa.png", "url")),
        ),
      ),
    ),
  );
const folder = (root: VFSNode, name: string) => getParentNode(root, userPath(name))!.children!;

describe("migrateVfs", () => {
  it("keeps files the user made on the desktop", () => {
    const root = migrateVfs(savedTree(file("Beni Oku.txt", "önemli")), 0);
    expect(folder(root, "Desktop")["Beni Oku.txt"].content).toBe("önemli");
  });

  it("moves desktop folder contents into the real folders without losing any", () => {
    const root = migrateVfs(
      savedTree(
        dir("Belgeler", file("notlar.txt", "farklı"), file("yeni.txt", "b")),
        dir("Resimler", file("Doğa.png", "url")),
      ),
      1,
    );
    expect(folder(root, "Desktop").Belgeler).toMatchObject({
      type: "shortcut",
      target: userPath("Documents"),
    });
    expect(Object.values(folder(root, "Documents")).map((node) => node.content)).toEqual(["a", "farklı", "b"]);
    expect(Object.keys(folder(root, "Pictures"))).toEqual(["Doğa.png"]);
  });

  it("points the old sample photo at the shipped copy and leaves text alone", () => {
    const url = "https://images.unsplash.com/photo-1604871000636-074fa5117945?w=1920&q=80";
    const root = migrateVfs(savedTree(file("Doğa.png", url), file("bağlantı.txt", `bkz. ${url}`)), 2);
    expect(folder(root, "Desktop")["Doğa.png"].content).toBe("/wallpapers/mermer.webp");
    expect(folder(root, "Desktop")["bağlantı.txt"].content).toBe(`bkz. ${url}`);
  });

  it("does not bring back icons once migrated", () => {
    const root = migrateVfs(savedTree(), 2);
    expect(folder(root, "Desktop")).toEqual({});
  });

  it("turns the old recycle bin icon into the bin", () => {
    const old: VFSNode = { name: "Geri Dönüşüm Kutusu", type: "app", appId: "explorer", updatedAt: at };
    const icons = folder(migrateVfs(savedTree(old), 1), "Desktop");
    expect(icons["Geri Dönüşüm Kutusu"].appId).toBe("recyclebin");
  });
});
