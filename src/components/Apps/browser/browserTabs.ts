import { DEFAULT_BROWSER_BOOKMARKS } from "../../../browserBookmarks";
import { YT_VIDEOS } from "./youtubeVideos";

/** The new-tab page; Chrome shows it for Google's home page too. */
export const HOME_URL = "https://www.google.com/";

export interface BrowserTab {
  id: string;
  url: string;
  /** Text in the address bar, which may be half typed */
  inputUrl: string;
  history: string[];
  historyIndex: number;
  /** Bumped to load the same address again */
  reloadKey: number;
}

export interface BrowserTabs {
  tabs: BrowserTab[];
  activeTabId: string;
}

const googleSearchUrl = (query: string) => `${HOME_URL}search?q=${encodeURIComponent(query)}`;

const canonicalUrl = (url: string): string | null => {
  try {
    const { href } = new URL(url);
    return /^https?:\/\/(www\.)?google\.com\/$/.test(href) ? HOME_URL : href;
  } catch {
    return null;
  }
};

/** Turns address bar text into a loadable http(s) address; anything else is searched. */
export const normalizeUrl = (raw: string): string => {
  const text = raw.trim();
  if (!text) return HOME_URL;
  let url: string | null = null;
  if (/^https?:\/\//i.test(text)) url = canonicalUrl(text);
  else if (/^(localhost|127\.0\.0\.1)(:\d+)?([/?#]|$)/i.test(text)) url = canonicalUrl(`http://${text}`);
  else if (text.includes(".") && !/\s/.test(text)) url = canonicalUrl(`https://${text}`);
  return url ?? googleSearchUrl(text);
};

const omniboxText = (url: string) => (url === HOME_URL ? "" : url);

export const titleForUrl = (url: string): string => {
  if (url === HOME_URL) return "Yeni Sekme";
  const bookmark = DEFAULT_BROWSER_BOOKMARKS.find((b) => canonicalUrl(b.url) === url);
  if (bookmark) return bookmark.name;
  const { hostname, pathname, searchParams } = new URL(url);
  const host = hostname.replace(/^www\./, "");
  if (host === "google.com" && pathname === "/search") {
    return `${searchParams.get("q") ?? ""} - Google'da Ara`;
  }
  if (host === "youtube.com" && pathname === "/watch") {
    const video = YT_VIDEOS.find((v) => v.id === searchParams.get("v"));
    if (video) return `${video.title} - YouTube`;
  }
  if (host === "github.com") {
    const repo = pathname.split("/").filter(Boolean).slice(0, 2);
    return repo.length === 2 ? repo.join("/") : "GitHub";
  }
  const known: Record<string, string> = {
    "youtube.com": "YouTube",
    "tr.wikipedia.org": "Vikipedi",
    "wikipedia.org": "Wikipedia",
    "mail.google.com": "Gmail",
    "drive.google.com": "Google Drive",
  };
  return known[host] ?? host;
};

export const openInRealBrowser = (url: string) =>
  window.open(url, "_blank", "noopener,noreferrer");

let nextTabNumber = 1;

export const makeTab = (rawUrl: string): BrowserTab => {
  const url = normalizeUrl(rawUrl);
  return {
    id: `tab_${nextTabNumber++}`,
    url,
    inputUrl: omniboxText(url),
    history: [url],
    historyIndex: 0,
    reloadKey: 0,
  };
};

export const reloadTab = (tab: BrowserTab): BrowserTab => ({
  ...tab,
  inputUrl: omniboxText(tab.url),
  reloadKey: tab.reloadKey + 1,
});

/** Going to the address already shown reloads it instead of adding history. */
export const navigateTab = (tab: BrowserTab, rawUrl: string): BrowserTab => {
  const url = normalizeUrl(rawUrl);
  if (url === tab.url) return reloadTab(tab);
  const history = [...tab.history.slice(0, tab.historyIndex + 1), url];
  return {
    ...tab,
    url,
    inputUrl: omniboxText(url),
    history,
    historyIndex: history.length - 1,
  };
};

export const stepHistory = (tab: BrowserTab, step: 1 | -1): BrowserTab => {
  const historyIndex = tab.historyIndex + step;
  const url = tab.history[historyIndex];
  if (url === undefined) return tab;
  return { ...tab, url, inputUrl: omniboxText(url), historyIndex };
};

/** Null once no tab is left: the window closes, as in Chrome. */
export const closeTab = (state: BrowserTabs, id: string): BrowserTabs | null => {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  if (tabs.length === 0) return null;
  return {
    tabs,
    activeTabId:
      state.activeTabId === id ? tabs[Math.max(0, index - 1)].id : state.activeTabId,
  };
};
