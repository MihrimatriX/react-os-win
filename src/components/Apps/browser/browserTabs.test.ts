import { describe, expect, it } from "vitest";
import {
  closeTab,
  HOME_URL,
  makeTab,
  navigateTab,
  normalizeUrl,
  stepHistory,
  titleForUrl,
} from "./browserTabs";

describe("normalizeUrl", () => {
  it("keeps addresses and searches everything else", () => {
    expect(normalizeUrl("")).toBe(HOME_URL);
    expect(normalizeUrl("google.com")).toBe(HOME_URL);
    expect(normalizeUrl("HTTPS://tr.wikipedia.org/wiki/Ankara")).toBe(
      "https://tr.wikipedia.org/wiki/Ankara",
    );
    expect(normalizeUrl("localhost:3000")).toBe("http://localhost:3000/");
    expect(normalizeUrl("hava durumu")).toBe("https://www.google.com/search?q=hava%20durumu");
    expect(normalizeUrl("javascript:alert(document.cookie)")).toMatch(/\/search\?q=javascript/);
  });
});

describe("titleForUrl", () => {
  it("names pages after the bookmark, search or site", () => {
    expect(titleForUrl(HOME_URL)).toBe("Yeni Sekme");
    expect(titleForUrl("https://mihrimatrix.github.io/react-shop/")).toBe("React Shop");
    expect(titleForUrl("https://www.google.com/search?q=kedi")).toBe("kedi - Google'da Ara");
    expect(titleForUrl("https://github.com/MihrimatriX/react-os-win")).toBe(
      "MihrimatriX/react-os-win",
    );
    expect(titleForUrl("https://www.youtube.com/")).toBe("YouTube");
    expect(titleForUrl("https://www.youtube.com/watch?v=jNQXAC9IVRw")).toBe(
      "Me at the zoo - YouTube",
    );
    expect(titleForUrl("https://ornek.com/a")).toBe("ornek.com");
  });
});

describe("tab history", () => {
  it("reloads instead of adding the same address twice", () => {
    const tab = navigateTab(makeTab(""), "https://www.google.com");
    expect(tab).toMatchObject({ history: [HOME_URL], historyIndex: 0, reloadKey: 1 });
  });

  it("drops the forward entries when a new page opens", () => {
    let tab = navigateTab(navigateTab(makeTab(""), "a.com"), "b.com");
    tab = stepHistory(stepHistory(tab, -1), -1);
    expect(tab.url).toBe(HOME_URL);
    expect(stepHistory(tab, -1)).toBe(tab);
    tab = navigateTab(tab, "c.com");
    expect(tab.history).toEqual([HOME_URL, "https://c.com/"]);
    expect(stepHistory(tab, 1)).toBe(tab);
  });
});

describe("closeTab", () => {
  it("activates a neighbour and reports the last tab", () => {
    const [a, b] = [makeTab("a.com"), makeTab("b.com")];
    const state = { tabs: [a, b], activeTabId: b.id };
    expect(closeTab(state, b.id)).toEqual({ tabs: [a], activeTabId: a.id });
    expect(closeTab(state, a.id)?.activeTabId).toBe(b.id);
    expect(closeTab({ tabs: [a], activeTabId: a.id }, a.id)).toBeNull();
  });
});
