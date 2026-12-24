import { describe, expect, it } from "vitest";
import type { VFSNode } from "../../context/FSContext";
import { RECYCLE_BIN } from "../../vfs/vfsOps";
import { collectImages, coverCrop, imageSource } from "./imageFiles";

const file = (name: string, content = "data:image/png;base64,AA"): VFSNode => ({
  name,
  type: "file",
  content,
  updatedAt: "",
});
const dir = (name: string, ...nodes: VFSNode[]): VFSNode => ({
  name,
  type: "dir",
  children: Object.fromEntries(nodes.map((node) => [node.name, node])),
  updatedAt: "",
});

describe("collectImages", () => {
  it("finds images in every folder but the recycle bin", () => {
    const root = dir(
      "root",
      dir("C:", file("a.webp"), file("notlar.txt"), dir("Resimler", file("b.JPG"))),
      dir(RECYCLE_BIN, file("silinen.png")),
    );
    expect(collectImages(root).map(({ name, filePath }) => [name, filePath])).toEqual([
      ["a.webp", ["C:"]],
      ["b.JPG", ["C:", "Resimler"]],
    ]);
  });

  it("skips empty files", () => {
    expect(collectImages(dir("root", file("bos.png", "")))).toEqual([]);
  });
});

describe("imageSource", () => {
  it("wraps SVG markup so it is safe inside url()", () => {
    const source = imageSource("<svg fill='url(#a)'/>");
    expect(source).toMatch(/^data:image\/svg\+xml,/);
    expect(source).not.toMatch(/[()'"]/);
    expect(decodeURIComponent(source.split(",")[1])).toBe("<svg fill='url(#a)'/>");
  });

  it("leaves data URLs alone", () => {
    expect(imageSource("data:image/png;base64,AA")).toBe("data:image/png;base64,AA");
  });
});

describe("coverCrop", () => {
  it("cuts the sides of a wide source", () => {
    expect(coverCrop(1280, 720, 640, 480)).toEqual({ x: 160, y: 0, width: 960, height: 720 });
  });

  it("cuts top and bottom of a tall source", () => {
    expect(coverCrop(480, 640, 640, 480)).toEqual({ x: 0, y: 140, width: 480, height: 360 });
  });
});
