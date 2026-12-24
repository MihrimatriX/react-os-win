import { describe, expect, it } from "vitest";
import type { VFSNode } from "../../context/FSContext";
import { formatPath, parseCommand, resolvePath, splitFlags } from "./terminalPath";

const dir = (name: string, ...children: VFSNode[]): VFSNode => ({
  name,
  type: "dir",
  updatedAt: "",
  children: Object.fromEntries(children.map((child) => [child.name, child])),
});
const file = (name: string): VFSNode => ({ name, type: "file", content: "", updatedAt: "" });

const root = dir(
  "root",
  dir(
    "C:",
    dir(
      "Users",
      dir("Ahmet", dir("Desktop", dir("Yeni klasör", file("a b.txt")), dir("İşler")), file("not.txt")),
    ),
  ),
);
const home = ["C:", "Users", "Ahmet"];
const resolve = (input: string, cwd = home) => {
  const { path, node } = resolvePath(root, cwd, input, home);
  return [formatPath(path), node?.type ?? null];
};

describe("resolvePath", () => {
  it("ignores letter case and returns the real spelling", () => {
    expect(resolve("desktop")).toEqual(["C:\\Users\\Ahmet\\Desktop", "dir"]);
    expect(resolve("DESKTOP\\işler")).toEqual(["C:\\Users\\Ahmet\\Desktop\\İşler", "dir"]);
  });

  it("accepts quotes, spaces and both slashes", () => {
    const folder = "C:\\Users\\Ahmet\\Desktop\\Yeni klasör";
    expect(resolve('"Desktop\\Yeni klasör"')).toEqual([folder, "dir"]);
    expect(resolve("desktop/yeni klasör/a b.txt")).toEqual([`${folder}\\a b.txt`, "file"]);
  });

  it("accepts absolute paths", () => {
    expect(resolve('"C:\\Users\\Ahmet\\Desktop"', ["C:"])).toEqual(["C:\\Users\\Ahmet\\Desktop", "dir"]);
    expect(resolve("c:\\users")).toEqual(["C:\\Users", "dir"]);
    expect(resolve("\\")).toEqual(["C:\\", "dir"]);
    expect(resolve("c:")).toEqual(["C:\\", "dir"]);
    expect(resolve("~\\Desktop", ["C:"])).toEqual(["C:\\Users\\Ahmet\\Desktop", "dir"]);
  });

  it("walks up, but not above the drive", () => {
    expect(resolve("..")).toEqual(["C:\\Users", "dir"]);
    expect(resolve("..\\..\\..\\..")).toEqual(["C:\\", "dir"]);
    expect(resolve("Desktop\\..\\not.txt")).toEqual(["C:\\Users\\Ahmet\\not.txt", "file"]);
  });

  it("reports what does not exist, keeping the typed name", () => {
    expect(resolve("Yok\\Alt")).toEqual(["C:\\Users\\Ahmet\\Yok\\Alt", null]);
    expect(resolve("not.txt\\Alt")).toEqual(["C:\\Users\\Ahmet\\not.txt\\Alt", null]);
    expect(resolve("D:\\")).toEqual(["D:\\", null]);
    expect(resolve("constructor")).toEqual(["C:\\Users\\Ahmet\\constructor", null]);
  });

  it("knows when the current folder is gone", () => {
    expect(resolve("alt", ["C:", "Silinen"])).toEqual(["C:\\Silinen\\alt", null]);
    expect(resolve("..", ["C:", "Silinen"])).toEqual(["C:\\", "dir"]);
  });
});

describe("parseCommand", () => {
  it("splits the name from the rest and keeps inner spacing", () => {
    expect(parseCommand("  ECHO  a   b ")).toEqual({ name: "echo", rest: "a   b" });
    expect(parseCommand("cd..")).toEqual({ name: "cd", rest: ".." });
    expect(parseCommand("cd\\Users")).toEqual({ name: "cd", rest: "\\Users" });
    expect(parseCommand("")).toEqual({ name: "", rest: "" });
  });
});

describe("splitFlags", () => {
  it("separates switches from the path", () => {
    expect(splitFlags("/s /q Eski klasör")).toEqual({ flags: ["/s", "/q"], target: "Eski klasör" });
    expect(splitFlags("Eski -r")).toEqual({ flags: ["-r"], target: "Eski" });
    expect(splitFlags("/Users/Ahmet")).toEqual({ flags: [], target: "/Users/Ahmet" });
    expect(splitFlags("")).toEqual({ flags: [], target: "" });
  });
});
