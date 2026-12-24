import { describe, expect, it } from "vitest";
import { RECYCLE_BIN } from "../../vfs/vfsOps";
import { fileAppId, isThisPCNode, nodeLocation } from "./openNode";

describe("openNode", () => {
  it("picks one app per extension everywhere", () => {
    expect(fileAppId("Doğa.PNG")).toBe("imageviewer");
    expect(fileAppId("index.html")).toBe("vscode");
    expect(fileAppId("data.json")).toBe("vscode");
    expect(fileAppId("notlar.txt")).toBe("notepad");
    expect(fileAppId("README")).toBe("notepad");
  });

  it("tells This PC apart from the recycle bin", () => {
    const at = "2026-01-01T00:00:00.000Z";
    expect(isThisPCNode({ name: "Bu Bilgisayar", type: "app", appId: "explorer", updatedAt: at })).toBe(true);
    // The bin is recognised by id, so a renamed one still opens as the bin.
    const bin = { name: "Çöp", type: "app" as const, appId: "recyclebin", updatedAt: at };
    expect(isThisPCNode(bin)).toBe(false);
    expect(nodeLocation(bin, [])).toEqual([RECYCLE_BIN]);
    expect(nodeLocation({ name: "Belgeler", type: "shortcut", target: ["C:", "D"], updatedAt: at }, [])).toEqual(["C:", "D"]);
    expect(nodeLocation({ name: "Site", type: "shortcut", url: "https://a.b", updatedAt: at }, [])).toBeNull();
    expect(isThisPCNode({ name: "Belgeler", type: "dir", updatedAt: at })).toBe(false);
  });
});
