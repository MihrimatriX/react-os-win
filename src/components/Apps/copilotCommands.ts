import type { Theme } from "../../context/SystemContext";
import { foldForSearch } from "../../turkish";

export type CopilotCommand =
  | { type: "open"; appId: string }
  | { type: "theme"; theme: Theme | "toggle" }
  | { type: "wallpaper" }
  | { type: "minimize" }
  | { type: "help" };

/** First match wins. */
const APP_PHRASES: [appId: string, phrases: string[]][] = [
  ["calculator", ["hesap makine", "hesap makina", "calculator"]],
  ["cmd", ["terminal", "cmd", "komut satırı", "komut istemi"]],
  ["notepad", ["not defteri", "notepad"]],
  ["paint", ["paint", "çizim"]],
  ["settings", ["ayarlar", "settings"]],
  ["edge", ["tarayıcı", "chrome", "edge"]],
  ["weather", ["hava durumu", "weather"]],
  ["taskmgr", ["görev yöneticisi", "task manager", "taskmgr"]],
  ["store", ["mağaza", "store"]],
];

/** A random item that is not the current one. */
export const pickOther = <T>(items: readonly T[], current: T): T => {
  const others = items.filter((item) => item !== current);
  return others[Math.floor(Math.random() * others.length)];
};

const DARK = ["karanlık", "koyu", "dark"];
const LIGHT = ["açık", "aydınlık", "light"];
const THEME_WORD = /(^|[^\p{L}])(tema|theme|mod(u|a|unu|una|e)?(?![\p{L}]))/u;

/** What the user asked for, in Turkish or English and in any letter case. */
export const parseCommand = (text: string): CopilotCommand => {
  const query = foldForSearch(text);
  const lastOf = (words: string[]) =>
    Math.max(...words.map((word) => query.lastIndexOf(foldForSearch(word))));
  const has = (...words: string[]) => lastOf(words) >= 0;

  const app = APP_PHRASES.find(([, phrases]) => has(...phrases));
  if (app) return { type: "open", appId: app[0] };

  if (THEME_WORD.test(query)) {
    // "karanlıktan açık temaya geç": the later word is the wish.
    const dark = lastOf(DARK);
    const light = lastOf(LIGHT);
    if (dark === light) return { type: "theme", theme: "toggle" };
    // "karanlık modu kapat" asks for the opposite.
    const wantsDark = dark > light !== has("kapat", "turn off");
    return { type: "theme", theme: wantsDark ? "dark" : "light" };
  }

  if (has("duvar kağıdı", "duvar kâğıdı", "arka plan", "wallpaper")) return { type: "wallpaper" };
  if (has("küçült", "pencereleri", "minimize")) return { type: "minimize" };
  return { type: "help" };
};
