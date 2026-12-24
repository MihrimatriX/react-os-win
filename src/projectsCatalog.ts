import {
  faviconUrl,
  githubRepoKey,
  siteKey,
  type BrowserBookmark,
} from "./browserBookmarks";

export interface ProjectCard {
  id: string;
  name: string;
  url: string;
  icon: string;
  source: "bookmark" | "desktop";
  /** Public GitHub repository URL when known. */
  githubUrl?: string;
  /** Screenshot of the site (shot-*.webp) under public/. */
  preview?: string;
  /** Special visual treatment (e.g. Photon Engine rainbow + fireworks). */
  specialEffect?: "photon";
}

export interface DesktopProjectNode {
  name: string;
  type: string;
  url?: string;
  iconUrl?: string;
}

/** https://mihrimatrix.github.io/<repo>/ -> https://github.com/MihrimatriX/<repo> */
const githubFromPages = (pageUrl: string): string | undefined => {
  try {
    const u = new URL(pageUrl);
    if (u.hostname !== "mihrimatrix.github.io") return undefined;
    const repo = u.pathname.split("/").filter(Boolean)[0];
    return repo ? `https://github.com/MihrimatriX/${repo}` : undefined;
  } catch {
    return undefined;
  }
};

/** GitHub-primary projects (no live demo). Key: owner/repo lowercase. */
export const PROJECT_GITHUB_PRIMARY: Record<
  string,
  {
    githubUrl: string;
    preview: string;
    specialEffect?: "photon";
  }
> = {
  "mihrimatrix/photon-engine": {
    githubUrl: "https://github.com/MihrimatriX/photon-engine",
    preview: `${import.meta.env.BASE_URL}icons/projects/shot-photon-engine.webp`,
    specialEffect: "photon",
  },
  "mihrimatrix/online-tas-kagit-makas": {
    githubUrl: "https://github.com/MihrimatriX/online-tas-kagit-makas",
    preview: `${import.meta.env.BASE_URL}icons/projects/shot-tkm.webp`,
  },
};

/** Real Playwright screenshots of live sites (preferred card previews). Key: siteKey. */
export const PROJECT_PREVIEW_BY_SITE: Record<string, string> = {
  "mihrimatrix.github.io/react-shop": `${import.meta.env.BASE_URL}icons/projects/shot-react-shop.webp`,
  "mihrimatrix.github.io/awesome-web-components":
    `${import.meta.env.BASE_URL}icons/projects/shot-aw-component.webp`,
  "mihrimatrix.github.io/easy-pomodoro":
    `${import.meta.env.BASE_URL}icons/projects/shot-easy-pomodoro.webp`,
  "mihrimatrix.github.io/video-compression-analyzer":
    `${import.meta.env.BASE_URL}icons/projects/shot-vid-report.webp`,
  "muratyelol.com": `${import.meta.env.BASE_URL}icons/projects/shot-muratyelol.webp`,
  "ecrinsuaritma.com": `${import.meta.env.BASE_URL}icons/projects/shot-ecrinsuaritma.webp`,
  "mihrimatrix.github.io/react-os-win":
    `${import.meta.env.BASE_URL}icons/projects/shot-react-os-win.webp`,
  "mihrimatrix.github.io/element-api":
    `${import.meta.env.BASE_URL}icons/projects/shot-element-api.webp`,
  "mihrimatrix.github.io/react-spider-solitaire":
    `${import.meta.env.BASE_URL}icons/projects/shot-spider-solitaire.webp`,
  "mihrimatrix.github.io/react-rick-and-morty":
    `${import.meta.env.BASE_URL}icons/projects/shot-rick-morty.webp`,
  "mihrimatrix.github.io/film-review-movie":
    `${import.meta.env.BASE_URL}icons/projects/shot-filmrev-movie.webp`,
  ...Object.fromEntries(
    [
      "xp-clone-react",
      "macos-clone-react",
      "ubuntu-react",
      "win8-metro",
      "android-react",
      "iphone-clone-react",
      "ps5-showcase",
      "afu-coming-soon",
      "iptv-react",
      "temp-shop",
      "bookmark-editor-save",
      "fluxer-download-manager",
      "nuvora-media-player",
      "glance-image-viewer",
      "inlay-disc-studio",
      "backend-dotnet",
      "backend-spring",
      "demo-social-media-api",
      "arr-stack",
      "projects",
    ].map((repo) => [
      `mihrimatrix.github.io/${repo}`,
      `${import.meta.env.BASE_URL}icons/projects/shot-${repo}.webp`,
    ]),
  ),
};

/** Host plus path, so github.io projects are told apart on cards. */
const hostLabel = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname}`.replace(/\/$/, "");
  } catch {
    return url;
  }
};

const enrich = (
  card: Omit<
    ProjectCard,
    "githubUrl" | "preview" | "specialEffect"
  >,
): ProjectCard => {
  const site = siteKey(card.url);
  const repo = githubRepoKey(card.url);
  const primary = repo ? PROJECT_GITHUB_PRIMARY[repo] : undefined;
  return {
    ...card,
    githubUrl: githubFromPages(card.url) ?? primary?.githubUrl,
    preview: PROJECT_PREVIEW_BY_SITE[site] ?? primary?.preview,
    specialEffect: primary?.specialEffect,
  };
};

/** Merge browser bookmarks + desktop web shortcuts (dedupe by URL). */
export const collectProjectCards = (
  bookmarks: BrowserBookmark[],
  desktopNodes: DesktopProjectNode[],
): ProjectCard[] => {
  const byUrl = new Map<string, ProjectCard>();

  for (const bookmark of bookmarks) {
    const url = bookmark.url.trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const key = url.replace(/\/$/, "").toLowerCase();
    byUrl.set(
      key,
      enrich({
        id: `bm-${key}`,
        name: bookmark.name.trim() || hostLabel(url),
        url,
        icon: faviconUrl(url),
        source: "bookmark",
      }),
    );
  }

  for (const node of desktopNodes) {
    if (node.type !== "shortcut" || !node.url) continue;
    const url = node.url.trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const key = url.replace(/\/$/, "").toLowerCase();
    if (byUrl.has(key)) continue;
    byUrl.set(
      key,
      enrich({
        id: `desk-${key}`,
        name: node.name,
        url,
        icon: node.iconUrl || faviconUrl(url),
        source: "desktop",
      }),
    );
  }

  return Array.from(byUrl.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "tr-TR"),
  );
};

export { hostLabel };
