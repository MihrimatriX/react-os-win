/**
 * Windows 11 accent colours: the 48 swatches from Settings › Personalisation ›
 * Colours, and the shade ramp Windows derives from the chosen one. Light
 * theme draws accent fills with AccentDark1; dark theme with AccentLight2.
 */
export const DEFAULT_ACCENT = "#0078d4";

export const ACCENT_SWATCHES: readonly string[] = [
  "#ffb900", "#ff8c00", "#f7630c", "#ca5010", "#da3b01", "#ef6950", "#d13438", "#ff4343",
  "#e74856", "#e81123", "#ea005e", "#c30052", "#e3008c", "#bf0077", "#c239b3", "#9a0089",
  "#0078d4", "#0063b1", "#8e8cd8", "#6b69d6", "#8764b8", "#744da9", "#b146c2", "#881798",
  "#0099bc", "#2d7d9a", "#00b7c3", "#038387", "#00b294", "#018574", "#00cc6a", "#10893e",
  "#7a7574", "#5d5a58", "#68768a", "#515c6b", "#567c73", "#486860", "#498205", "#107c10",
  "#767676", "#4c4a48", "#69797e", "#4a5459", "#647c64", "#525e54", "#847545", "#7e735f",
];

export const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

type Hsl = { h: number; s: number; l: number };

const hexToHsl = (hex: string): Hsl => {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
};

const hslToHex = ({ h, s, l }: Hsl): string => {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (
    "#" +
    [f(0), f(8), f(4)]
      .map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0"))
      .join("")
  );
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface AccentPalette {
  base: string;
  light1: string;
  light2: string;
  light3: string;
  dark1: string;
  dark2: string;
  dark3: string;
}

export const accentPalette = (hex: string): AccentPalette => {
  const base = isHexColor(hex) ? hex.toLowerCase() : DEFAULT_ACCENT;
  const hsl = hexToHsl(base);
  const at = (l: number) => hslToHex({ ...hsl, l: clamp(l, 0.06, 0.9) });
  return {
    base,
    light1: at(Math.max(hsl.l + 0.12, 0.5)),
    light2: at(Math.max(hsl.l + 0.27, 0.66)),
    light3: at(Math.max(hsl.l + 0.38, 0.8)),
    dark1: at(hsl.l * 0.87),
    dark2: at(hsl.l * 0.6),
    dark3: at(hsl.l * 0.35),
  };
};

/** Writes the accent CSS variables for the current theme onto `root`. */
export const applyAccent = (root: HTMLElement, hex: string, theme: "light" | "dark") => {
  const p = accentPalette(hex);
  const fill = theme === "dark" ? p.light2 : p.dark1;
  root.style.setProperty("--accent-base", p.base);
  root.style.setProperty("--accent-color", fill);
  root.style.setProperty("--accent-light", theme === "dark" ? p.light3 : p.light1);
  root.style.setProperty("--accent-dark", theme === "dark" ? p.base : p.dark2);
  root.style.setProperty(
    "--selection",
    theme === "dark" ? `${p.light2}33` : `${p.base}38`,
  );
};
