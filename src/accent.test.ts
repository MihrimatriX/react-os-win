import { describe, expect, it } from "vitest";
import { ACCENT_SWATCHES, DEFAULT_ACCENT, accentPalette, applyAccent, isHexColor } from "./accent";

const lightness = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (Math.max(...c) + Math.min(...c)) / 2 / 255;
};

describe("accent palette", () => {
  it("offers Windows' 48 swatches including the default blue", () => {
    expect(ACCENT_SWATCHES).toHaveLength(48);
    expect(ACCENT_SWATCHES.every(isHexColor)).toBe(true);
    expect(ACCENT_SWATCHES).toContain(DEFAULT_ACCENT);
  });

  it("orders the shade ramp from dark to light", () => {
    for (const swatch of ["#0078d4", "#ffb900", "#107c10", "#767676"]) {
      const p = accentPalette(swatch);
      const ramp = [p.dark3, p.dark2, p.dark1, p.base, p.light1, p.light2, p.light3].map(lightness);
      for (let i = 1; i < ramp.length; i++) expect(ramp[i]).toBeGreaterThanOrEqual(ramp[i - 1] - 0.01);
    }
  });

  it("is close to Windows' own ramp for the default blue", () => {
    const p = accentPalette("#0078D4");
    expect(p.base).toBe("#0078d4");
    expect(Math.abs(lightness(p.light2) - lightness("#60cdff"))).toBeLessThan(0.06);
    expect(Math.abs(lightness(p.dark1) - lightness("#005fb8"))).toBeLessThan(0.06);
  });

  it("falls back to the default for bad input", () => {
    expect(accentPalette("blue").base).toBe(DEFAULT_ACCENT);
  });

  it("writes theme-specific variables", () => {
    const style = new Map<string, string>();
    const root = { style: { setProperty: (k: string, v: string) => style.set(k, v) } } as unknown as HTMLElement;
    applyAccent(root, "#0078d4", "dark");
    expect(style.get("--accent-color")).toBe(accentPalette("#0078d4").light2);
    applyAccent(root, "#0078d4", "light");
    expect(style.get("--accent-color")).toBe(accentPalette("#0078d4").dark1);
    expect(style.get("--accent-base")).toBe("#0078d4");
  });
});
