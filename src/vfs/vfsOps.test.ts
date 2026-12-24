import { describe, expect, it } from "vitest";
import {
  RECYCLE_BIN,
  createNodeInTree,
  getParentNode,
  makeEmptyRoot,
  nameProblem,
  protectionProblem,
  renameNodeInTree,
  restoreNodeInTree,
  transferProblem,
  trashNodeInTree,
  uniqueNodeName,
} from "./vfsOps";
import { userPath } from "../osUser";

describe("vfsOps", () => {
  it("creates a file under Desktop", () => {
    const root = makeEmptyRoot();
    const next = createNodeInTree(root, ["Desktop"], {
      name: "not.txt",
      type: "file",
      content: "hello",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(next.children?.Desktop.children?.["not.txt"]?.content).toBe("hello");
    expect(root.children?.Desktop.children?.["not.txt"]).toBeUndefined();
  });

  it("never overwrites an existing node (e.g. `mkdir Desktop`)", () => {
    const root = createNodeInTree(makeEmptyRoot(), ["Desktop"], {
      name: "a.txt",
      type: "file",
      content: "keep",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const same = createNodeInTree(root, [], {
      name: "Desktop",
      type: "dir",
      children: {},
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(same).toBe(root);
    expect(same.children?.Desktop.children?.["a.txt"]?.content).toBe("keep");
  });

  it("renames a node without colliding", () => {
    let root = makeEmptyRoot();
    root = createNodeInTree(root, ["Desktop"], {
      name: "eski.txt",
      type: "file",
      content: "x",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const renamed = renameNodeInTree(root, ["Desktop"], "eski.txt", "yeni.txt");
    expect(renamed.children?.Desktop.children?.["yeni.txt"]?.name).toBe(
      "yeni.txt",
    );
    expect(renamed.children?.Desktop.children?.["eski.txt"]).toBeUndefined();
  });

  it("restores a deleted file to its folder, even if that is gone", () => {
    const at = "2026-01-01T00:00:00.000Z";
    let root = createNodeInTree(makeEmptyRoot(), [], { name: "A", type: "dir", children: {}, updatedAt: at });
    root = createNodeInTree(root, ["A"], { name: "x.txt", type: "file", content: "1", updatedAt: at });
    root = trashNodeInTree(root, ["A"], "x.txt");
    root = trashNodeInTree(root, [], "A");
    expect(root.children?.A).toBeUndefined();
    expect(Object.keys(root.children![RECYCLE_BIN].children!)).toEqual(["x.txt", "A"]);
    root = restoreNodeInTree(root, "x.txt");
    expect(getParentNode(root, ["A", "x.txt"])).toMatchObject({ content: "1", name: "x.txt" });
    expect(getParentNode(root, ["A", "x.txt"])?.trashed).toBeUndefined();
  });

  it("protects system folders and rejects impossible names and moves", () => {
    const root = makeEmptyRoot();
    expect(protectionProblem(root, userPath(), "Desktop", "delete")).toMatch(/sistem klasörü/);
    expect(protectionProblem(root, ["C:"], "Users", "move")).toMatch(/taşınamaz/);
    expect(protectionProblem(root, [], "Desktop", "delete")).toBeNull();
    expect(nameProblem(root, [], "a/b")).toMatch(/karakter/);
    expect(nameProblem(root, [], "Desktop")).toMatch(/zaten var/);
    expect(nameProblem(root, [], "Desktop", "Desktop")).toBeNull();
    expect(transferProblem(root, [], "Desktop", ["Desktop"], "copy")).toMatch(/alt klasör/);
  });

  it("generates unique names for collisions", () => {
    const children = {
      "rapor.txt": {
        name: "rapor.txt",
        type: "file" as const,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    };
    expect(uniqueNodeName(children, "rapor.txt")).toBe("rapor (2).txt");
  });
});
