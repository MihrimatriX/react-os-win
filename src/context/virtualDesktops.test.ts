import { describe, expect, it } from "vitest";
import {
  DEFAULT_DESKTOP_ID,
  createEmptyWindowState,
  normalizeDesktops,
  windowReducer,
  type WindowAction,
  type WindowState,
} from "./WindowContext";

const AREA = { width: 1200, height: 752 };

const run = (state: WindowState, ...actions: WindowAction[]) =>
  actions.reduce(windowReducer, state);

const open = (appId: string, id: string): WindowAction => ({
  type: "open",
  appId,
  id,
  area: AREA,
});

describe("virtual desktops", () => {
  it("opens new windows on the current desktop", () => {
    const state = run(
      createEmptyWindowState(),
      open("notepad", "n1"),
      { type: "desktop-add", id: "d2", switchTo: true },
      open("calculator", "c1"),
    );
    expect(state.currentDesktopId).toBe("d2");
    expect(state.desktops.map((d) => d.name)).toEqual(["Masaüstü 1", "Masaüstü 2"]);
    expect(state.windows.find((w) => w.id === "n1")?.desktopId).toBe(DEFAULT_DESKTOP_ID);
    expect(state.windows.find((w) => w.id === "c1")?.desktopId).toBe("d2");
    expect(state.activeWindowId).toBe("c1");
  });

  it("switching desktops activates that desktop's top window", () => {
    const state = run(
      createEmptyWindowState(),
      open("notepad", "n1"),
      { type: "desktop-add", id: "d2", switchTo: true },
      open("calculator", "c1"),
      { type: "desktop-step", step: -1 },
    );
    expect(state.currentDesktopId).toBe(DEFAULT_DESKTOP_ID);
    expect(state.activeWindowId).toBe("n1");
    // No desktop to the left of the first one.
    expect(run(state, { type: "desktop-step", step: -1 })).toBe(state);
  });

  it("focusing a window on another desktop switches to it", () => {
    const state = run(
      createEmptyWindowState(),
      open("notepad", "n1"),
      { type: "desktop-add", id: "d2", switchTo: true },
      { type: "focus", id: "n1" },
    );
    expect(state.currentDesktopId).toBe(DEFAULT_DESKTOP_ID);
    expect(state.activeWindowId).toBe("n1");
  });

  it("removing a desktop moves its windows to the one on the left", () => {
    const state = run(
      createEmptyWindowState(),
      { type: "desktop-add", id: "d2", switchTo: true },
      open("calculator", "c1"),
      { type: "desktop-remove", id: "d2" },
    );
    expect(state.desktops).toHaveLength(1);
    expect(state.currentDesktopId).toBe(DEFAULT_DESKTOP_ID);
    expect(state.windows[0].desktopId).toBe(DEFAULT_DESKTOP_ID);
    expect(state.activeWindowId).toBe("c1");
    // The last desktop can't be removed.
    expect(run(state, { type: "desktop-remove", id: DEFAULT_DESKTOP_ID })).toBe(state);
  });

  it("moves a window to another desktop and hands focus on", () => {
    const state = run(
      createEmptyWindowState(),
      open("notepad", "n1"),
      open("calculator", "c1"),
      { type: "desktop-add", id: "d2", switchTo: false },
      { type: "desktop-move-window", windowId: "c1", desktopId: "d2" },
    );
    expect(state.windows.find((w) => w.id === "c1")?.desktopId).toBe("d2");
    expect(state.activeWindowId).toBe("n1");
  });

  it("show desktop and cycling only touch the current desktop", () => {
    const base = run(
      createEmptyWindowState(),
      open("notepad", "n1"),
      { type: "desktop-add", id: "d2", switchTo: true },
      open("calculator", "c1"),
      open("settings", "s1"),
    );
    const shown = run(base, { type: "toggle-desktop" });
    expect(shown.windows.find((w) => w.id === "n1")?.isMinimized).toBe(false);
    expect(shown.windows.find((w) => w.id === "c1")?.isMinimized).toBe(true);

    const cycled = run(base, { type: "cycle", direction: 1 });
    expect(cycled.activeWindowId).toBe("c1");
    const again = run(cycled, { type: "cycle", direction: 1 });
    expect(["c1", "s1"]).toContain(again.activeWindowId);
  });

  it("renames a desktop but ignores blank names", () => {
    const state = run(createEmptyWindowState(), {
      type: "desktop-rename",
      id: DEFAULT_DESKTOP_ID,
      name: "  İş  ",
    });
    expect(state.desktops[0].name).toBe("İş");
    expect(run(state, { type: "desktop-rename", id: DEFAULT_DESKTOP_ID, name: " " })).toBe(state);
  });

  it("restores saved desktops and falls back on bad data", () => {
    expect(normalizeDesktops(null).desktops).toHaveLength(1);
    expect(normalizeDesktops({ desktops: [] }).currentDesktopId).toBe(DEFAULT_DESKTOP_ID);
    const saved = normalizeDesktops({
      desktops: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
        { bogus: true },
      ],
      currentDesktopId: "missing",
    });
    expect(saved.desktops.map((d) => d.id)).toEqual(["a", "b"]);
    expect(saved.currentDesktopId).toBe("a");
  });
});
