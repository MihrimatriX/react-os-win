import { describe, expect, it } from "vitest";
import type { VFSNode } from "../../../context/FSContext";
import { formatSize, locationTitle, recentFiles, sortNodes, typeLabel } from "./explorerModel";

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
    expect(sortNodes(nodes, { key: "name", ascending: true }).map((n) => n.name)).toEqual([
      "alfa",
      "Zeta",
      "b2.txt",
      "b10.txt",
    ]);
    expect(sortNodes(nodes, { key: "name", ascending: false }).map((n) => n.name)).toEqual([
      "Zeta",
      "alfa",
      "b10.txt",
      "b2.txt",
    ]);
  });

  it("sorts by size and date", () => {
    const nodes = [file("a.txt", "xxxx", "2026-03-01T00:00:00Z"), file("b.txt", "x", "2026-05-01T00:00:00Z")];
    expect(sortNodes(nodes, { key: "size", ascending: true })[0].name).toBe("b.txt");
    expect(sortNodes(nodes, { key: "date", ascending: false })[0].name).toBe("b.txt");
  });

  it("titles locations and lists recent files newest first", () => {
    expect(locationTitle([])).toBe("Giriş");
    expect(locationTitle(["C:", "Users"])).toBe("Users");
    expect(locationTitle(["C:", "Users", "u", "Desktop"])).toBe("Masaüstü");
    expect(locationTitle(["C:"])).toBe("Yerel Disk (C:)");
    const root = dir("Desktop", [
      file("old.txt", "", "2025-01-01T00:00:00Z"),
      dir("Sub", [file("new.txt", "", "2026-06-01T00:00:00Z")]),
    ]);
    const recent = recentFiles([{ path: ["Desktop"], node: root }]);
    expect(recent.map((r) => r.node.name)).toEqual(["new.txt", "old.txt"]);
    expect(recent[0].path).toEqual(["Desktop", "Sub"]);
  });
});
