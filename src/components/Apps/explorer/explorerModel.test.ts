import { describe, expect, it } from "vitest";
import type { VFSNode } from "../../../context/FSContext";
import { userPath } from "../../../osUser";
import { locationTitle } from "../../../vfs/places";
import {
  formatSize,
  makeItem,
  recentFiles,
  resolveAddress,
  searchItems,
  sortItems,
  typeLabel,
  type SortState,
} from "./explorerModel";

const file = (name: string, content = "", updatedAt = "2026-01-01T00:00:00Z"): VFSNode => ({
  name,
  type: "file",
  content,
  updatedAt,
});
const dir = (name: string, children: VFSNode[] = []): VFSNode => ({
  name,
  type: "dir",
  updatedAt: "2026-01-01T00:00:00Z",
  children: Object.fromEntries(children.map((c) => [c.name, c])),
});

const sorted = (nodes: VFSNode[], sort: SortState) =>
  sortItems(
    nodes.map((node) => makeItem(node, [])),
    sort,
  ).map((item) => item.node.name);

describe("explorer model", () => {
  it("labels types like Explorer", () => {
    expect(typeLabel(dir("A"))).toBe("Dosya klasörü");
    expect(typeLabel(file("not.txt"))).toBe("Metin Belgesi");
    expect(typeLabel(file("foto.PNG"))).toBe("Resim dosyası");
    expect(typeLabel(file("app.json"))).toBe("JSON Dosyası");
  });

  it("rounds sizes up to KB", () => {
    expect(formatSize(null)).toBe("");
    expect(formatSize(0)).toBe("0 KB");
    expect(formatSize(1)).toBe("1 KB");
    expect(formatSize(1025)).toBe("2 KB");
  });

  it("keeps folders first and sorts naturally", () => {
    const nodes = [file("b10.txt"), dir("Zeta"), file("b2.txt"), dir("alfa")];
    expect(sorted(nodes, { key: "name", ascending: true })).toEqual([
      "alfa",
      "Zeta",
      "b2.txt",
      "b10.txt",
    ]);
    expect(sorted(nodes, { key: "name", ascending: false })).toEqual([
      "Zeta",
      "alfa",
      "b10.txt",
      "b2.txt",
    ]);
  });

  it("sorts by size and date", () => {
    const nodes = [file("a.txt", "xxxx", "2026-03-01T00:00:00Z"), file("b.txt", "x", "2026-05-01T00:00:00Z")];
    expect(sorted(nodes, { key: "size", ascending: true })[0]).toBe("b.txt");
    expect(sorted(nodes, { key: "date", ascending: false })[0]).toBe("b.txt");
  });

  it("titles locations and lists recent files newest first", () => {
    expect(locationTitle([])).toBe("Giriş");
    expect(locationTitle(["C:", "Users"])).toBe("Kullanıcılar");
    expect(locationTitle(userPath("Desktop"))).toBe("Masaüstü");
    // Only the real known folder is renamed, not any folder called Desktop.
    expect(locationTitle(["C:", "Yedek", "Desktop"])).toBe("Desktop");
    expect(locationTitle(["C:"])).toBe("Yerel Disk (C:)");
    const root = dir("Desktop", [
      file("old.txt", "", "2025-01-01T00:00:00Z"),
      dir("Sub", [file("new.txt", "", "2026-06-01T00:00:00Z")]),
    ]);
    const recent = recentFiles([{ path: ["Desktop"], node: root }]);
    expect(recent.map((r) => r.node.name)).toEqual(["new.txt", "old.txt"]);
    expect(recent[0].path).toEqual(["Desktop", "Sub"]);
  });

  it("searches subfolders and ignores Turkish letter case", () => {
    const root = dir("", [dir("İŞ", [file("IŞIK raporu.txt")]), file("not.txt")]);
    expect(searchItems(root, ["C:"], "ışık").map((item) => item.path)).toEqual([["C:", "İŞ"]]);
    expect(searchItems(root, ["C:"], "iş").map((item) => item.node.name)).toEqual([
      "İŞ",
      "IŞIK raporu.txt",
    ]);
  });

  it("resolves typed addresses", () => {
    const root = dir("", [dir("C:", [dir("Users", [dir("Ortak", [file("a.txt")])])])]);
    expect(resolveAddress(root, "c:\\users\\ORTAK\\")).toEqual(["C:", "Users", "Ortak"]);
    expect(resolveAddress(root, "C:/Kullanıcılar")).toEqual(["C:", "Users"]);
    expect(resolveAddress(root, "belgeler")).toEqual(userPath("Documents"));
    expect(resolveAddress(root, "bu bilgisayar")).toEqual(["Bu Bilgisayar"]);
    expect(resolveAddress(root, "C:\\yok")).toBeNull();
  });
});
