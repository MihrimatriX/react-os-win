import { describe, expect, it } from "vitest";
import { searchApps, searchSettings } from "./startSearch";
import { matchesSearch } from "./turkish";

describe("Start search", () => {
  it("finds apps whatever the keyboard or caps", () => {
    expect(searchApps("bios")[0]?.id).toBe("bios");
    expect(searchApps("MSI")[0]?.id).toBe("bios");
    expect(searchApps("HESAP")[0]?.id).toBe("calculator");
    expect(searchApps("İNTERNET")[0]?.id).toBe("edge");
    expect(searchApps("zzz")).toEqual([]);
  });

  it("puts titles before keyword matches", () => {
    expect(searchApps("not")[0]?.id).toBe("notepad");
    expect(searchSettings("ses")[0]?.tab).toBe("sound");
  });

  it("matches every word in any order", () => {
    expect(matchesSearch("internet ağ", "Ağ ve İnternet")).toBe(true);
    expect(matchesSearch("ağ yok", "Ağ ve İnternet")).toBe(false);
  });
});
