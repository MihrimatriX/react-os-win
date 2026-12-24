import React from "react";
import { DEFAULT_BROWSER_BOOKMARKS, siteKey } from "../../../browserBookmarks";
import { OS_USER } from "../../../osUser";
import {
  collectProjectCards,
  hostLabel,
  PROJECT_PREVIEW_BY_SITE,
  type ProjectCard,
} from "../../../projectsCatalog";
import { matchesSearch } from "../../../turkish";
import { ExternalLink, Search, WifiOff } from "../../Common/FluentIcons";
import { HOME_URL, openInRealBrowser, titleForUrl, type BrowserTab } from "./browserTabs";
import { Favicon } from "./Favicon";
import { YT_VIDEOS } from "./youtubeVideos";

type Navigate = (url: string) => void;

interface Shortcut {
  name: string;
  url: string;
  /** Page whose logo stands for the shortcut, when it is not `url` itself */
  logoOf?: string;
}

const SHORTCUTS: Shortcut[] = [
  { name: "YouTube", url: "https://www.youtube.com/" },
  { name: "GitHub", url: "https://github.com/" },
  { name: "Vikipedi", url: "https://tr.wikipedia.org/" },
  { name: "Gmail", url: "https://mail.google.com/" },
  { name: "Drive", url: "https://drive.google.com/" },
  {
    name: "react-os-win",
    url: "https://github.com/MihrimatriX/react-os-win",
    logoOf: "https://mihrimatrix.github.io/react-os-win/",
  },
];

/** Sites that forbid being framed (X-Frame-Options or frame-ancestors). */
const UNFRAMEABLE_DOMAINS = [
  "google.com",
  "youtube.com",
  "youtu.be",
  "github.com",
  "discord.com",
  "spotify.com",
  "steampowered.com",
  "ecrinsuaritma.com",
];

const GITHUB_OWNER = "MihrimatriX";

const REPOS = collectProjectCards(DEFAULT_BROWSER_BOOKMARKS, []).filter(
  (project): project is ProjectCard & { githubUrl: string } => Boolean(project.githubUrl),
);

const repoName = (githubUrl: string) => githubUrl.split("/").pop() ?? "";

const RealBrowserButton: React.FC<{ url: string; label?: string }> = ({
  url,
  label = "Gerçek tarayıcıda aç",
}) => (
  <button type="button" className="chrome-real-btn" onClick={() => openInRealBrowser(url)}>
    <ExternalLink size={14} /> {label}
  </button>
);

/** Runs `onSearch` with the trimmed text of the form's "q" field, if any. */
const submitSearch =
  (onSearch: (query: string) => void) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const query = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    if (query) onSearch(query);
  };

const GoogleLogo: React.FC = () => (
  <>
    <span style={{ color: "#4285F4" }}>G</span>
    <span style={{ color: "#EA4335" }}>o</span>
    <span style={{ color: "#FBBC05" }}>o</span>
    <span style={{ color: "#4285F4" }}>g</span>
    <span style={{ color: "#34A853" }}>l</span>
    <span style={{ color: "#EA4335" }}>e</span>
  </>
);

const NewTabPage: React.FC<{ navigate: Navigate }> = ({ navigate }) => (
  <div className="chrome-page chrome-ntp">
    <div className="chrome-ntp-logo" aria-hidden="true">
      <GoogleLogo />
    </div>
    <form className="chrome-ntp-search" role="search" onSubmit={submitSearch(navigate)}>
      <Search size={18} className="chrome-ntp-search-icon" />
      <input
        name="q"
        placeholder="Google'da arama yapın veya URL yazın"
        aria-label="Google'da arama yapın veya URL yazın"
        autoComplete="off"
        autoFocus
      />
    </form>
    <div className="chrome-shortcuts">
      {SHORTCUTS.map((s) => (
        <button
          key={s.url}
          type="button"
          className="chrome-shortcut"
          onClick={() => navigate(s.url)}
          title={s.url}
        >
          <span className="chrome-shortcut-icon">
            <Favicon url={s.logoOf ?? s.url} size={24} fallback={s.name.charAt(0)} />
          </span>
          <span className="chrome-shortcut-name">{s.name}</span>
        </button>
      ))}
    </div>
  </div>
);

const SearchPage: React.FC<{ query: string; url: string; navigate: Navigate }> = ({
  query,
  url,
  navigate,
}) => {
  const encoded = encodeURIComponent(query);
  const projects = query
    ? DEFAULT_BROWSER_BOOKMARKS.filter((b) => matchesSearch(query, b.name)).slice(0, 5)
    : [];
  const results = [
    ...projects.map((b) => ({
      title: b.name,
      url: b.url,
      snippet: `${OS_USER.displayName} tarafından geliştirilen proje.`,
    })),
    {
      title: `${query} - Vikipedi`,
      url: `https://tr.wikipedia.org/w/index.php?search=${encoded}`,
      snippet: `Vikipedi, özgür ansiklopedide “${query}” araması.`,
    },
    {
      title: `${query} - YouTube`,
      url: `https://www.youtube.com/results?search_query=${encoded}`,
      snippet: `YouTube'da “${query}” ile ilgili videolar.`,
    },
    {
      title: `${query} · GitHub`,
      url: `https://github.com/search?q=${encoded}`,
      snippet: `GitHub'da “${query}” ile eşleşen depolar.`,
    },
  ];
  return (
    <div className="chrome-page chrome-serp">
      <header className="chrome-serp-header">
        <button
          type="button"
          className="chrome-serp-logo"
          aria-label="Google ana sayfası"
          onClick={() => navigate(HOME_URL)}
        >
          <GoogleLogo />
        </button>
        <form
          className="chrome-serp-form"
          role="search"
          onSubmit={submitSearch((q) => navigate(`${HOME_URL}search?q=${encodeURIComponent(q)}`))}
        >
          <Search size={16} />
          <input name="q" defaultValue={query} aria-label="Google'da ara" autoComplete="off" />
        </form>
      </header>
      <div className="chrome-serp-results">
        {results.map((r) => (
          <article key={r.url} className="chrome-serp-item">
            <a
              href={r.url}
              onClick={(e) => {
                e.preventDefault();
                navigate(r.url);
              }}
            >
              <cite>{hostLabel(r.url)}</cite>
              <h3>{r.title}</h3>
            </a>
            <p>{r.snippet}</p>
          </article>
        ))}
        <RealBrowserButton url={url} label="Tüm sonuçları gerçek Google'da aç" />
      </div>
    </div>
  );
};

const YouTubeWatchPage: React.FC<{ videoId: string; navigate: Navigate }> = ({
  videoId,
  navigate,
}) => {
  const video = YT_VIDEOS.find((v) => v.id === videoId);
  return (
    <div className="chrome-page chrome-yt">
      <YouTubeBar query="" navigate={navigate} />
      <div className="chrome-yt-player">
        <iframe
          src={`https://www.youtube.com/embed/${encodeURIComponent(videoId)}`}
          title={video?.title ?? "YouTube videosu"}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          // The player refuses to start without a referrer.
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      {video && (
        <div className="chrome-yt-watch-meta">
          <h2>{video.title}</h2>
          <p>{video.channel}</p>
        </div>
      )}
    </div>
  );
};

const YouTubeBar: React.FC<{ query: string; navigate: Navigate }> = ({ query, navigate }) => (
  <header className="chrome-yt-bar">
    <button
      type="button"
      className="chrome-yt-brand"
      onClick={() => navigate("https://www.youtube.com/")}
    >
      <Favicon url="https://www.youtube.com/" size={26} /> YouTube
    </button>
    <form
      className="chrome-yt-search"
      role="search"
      onSubmit={submitSearch((q) =>
        navigate(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`),
      )}
    >
      <input
        name="q"
        placeholder="Ara"
        aria-label="YouTube'da ara"
        defaultValue={query}
        autoComplete="off"
      />
      <button type="submit" aria-label="Ara" title="Ara">
        <Search size={16} />
      </button>
    </form>
  </header>
);

const YouTubePage: React.FC<{ query: string; url: string; navigate: Navigate }> = ({
  query,
  url,
  navigate,
}) => {
  const videos = YT_VIDEOS.filter((v) => matchesSearch(query, v.title, v.channel));
  return (
    <div className="chrome-page chrome-yt">
      <YouTubeBar query={query} navigate={navigate} />
      {videos.length > 0 ? (
        <div className="chrome-yt-grid">
          {videos.map((v) => (
            <button
              key={v.id}
              type="button"
              className="chrome-yt-card"
              onClick={() => navigate(`https://www.youtube.com/watch?v=${v.id}`)}
            >
              <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" />
              <span className="chrome-yt-title">{v.title}</span>
              <span className="chrome-yt-channel">{v.channel}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="chrome-yt-empty" role="status">
          “{query}” için burada video yok.
        </p>
      )}
      <div className="chrome-yt-more">
        <RealBrowserButton url={url} label="YouTube'u gerçek tarayıcıda aç" />
      </div>
    </div>
  );
};

const GitHubRepoList: React.FC<{ query: string; navigate: Navigate }> = ({ query, navigate }) => {
  const repos = REPOS.filter((r) => matchesSearch(query, r.name, repoName(r.githubUrl)));
  if (repos.length === 0) {
    return (
      <p className="chrome-gh-desc" role="status">
        “{query}” ile eşleşen depo yok.
      </p>
    );
  }
  return (
    <div className="chrome-gh-repos">
      {repos.map((repo) => (
        <button
          key={repo.id}
          type="button"
          className="chrome-gh-repo-card"
          onClick={() => navigate(repo.githubUrl)}
        >
          <strong>{repoName(repo.githubUrl)}</strong>
          <span>{repo.name}</span>
        </button>
      ))}
    </div>
  );
};

const GitHubRepo: React.FC<{ name: string; url: string; navigate: Navigate }> = ({
  name,
  url,
  navigate,
}) => {
  const isThisProject = name.toLowerCase() === "react-os-win";
  const project = REPOS.find((r) => repoName(r.githubUrl).toLowerCase() === name.toLowerCase());
  const site = project && project.url !== project.githubUrl ? project.url : null;
  return (
    <>
      <h1>
        {GITHUB_OWNER} / <strong>{name}</strong>
      </h1>
      <p className="chrome-gh-desc">
        {isThisProject
          ? "Tarayıcıda çalışan Windows 11 masaüstü simülasyonu: React, Vite, Fluent UI."
          : project?.name}
      </p>
      <div className="chrome-gh-actions">
        <RealBrowserButton url={url} label="GitHub'da aç" />
        {site && !isThisProject && (
          <button type="button" className="chrome-real-btn" onClick={() => navigate(site)}>
            Siteyi aç
          </button>
        )}
      </div>
      {isThisProject ? (
        <pre className="chrome-gh-code">{`src/
  components/Apps/Edge.tsx
  context/FSContext.tsx
  osUser.ts            # ${OS_USER.displayName}
public/
  og-image.png
Dockerfile`}</pre>
      ) : (
        project?.preview && (
          <img className="chrome-gh-preview" src={project.preview} alt={`${project.name} ekran görüntüsü`} />
        )
      )}
    </>
  );
};

/** The owner's profile, repositories and repository search. */
const GitHubPage: React.FC<{ page: URL; navigate: Navigate }> = ({ page, navigate }) => {
  const [, repo] = page.pathname.split("/").filter(Boolean);
  const isSearch = page.pathname === "/search";
  const query = isSearch ? (page.searchParams.get("q") ?? "") : "";
  return (
    <div className="chrome-page chrome-gh">
      <header className="chrome-gh-bar">
        <button type="button" onClick={() => navigate("https://github.com/")}>
          <Favicon url="https://github.com/" size={22} /> GitHub
        </button>
        <form
          role="search"
          onSubmit={submitSearch((q) =>
            navigate(`https://github.com/search?q=${encodeURIComponent(q)}`),
          )}
        >
          <input
            name="q"
            placeholder="Depo ara"
            aria-label="GitHub depolarında ara"
            defaultValue={query}
            autoComplete="off"
          />
        </form>
      </header>
      <div className="chrome-gh-body">
        {repo ? (
          <GitHubRepo name={repo} url={page.href} navigate={navigate} />
        ) : (
          <>
            {isSearch ? (
              <div className="chrome-gh-search-head">
                <h1>“{query}” için depolar</h1>
                <RealBrowserButton url={page.href} label="GitHub'da ara" />
              </div>
            ) : (
              <div className="chrome-gh-profile">
                <img src={OS_USER.avatarUrl} alt="" />
                <div>
                  <h1>{OS_USER.displayName}</h1>
                  <p>{GITHUB_OWNER}</p>
                  <p className="chrome-gh-desc">Full-stack .NET ve React geliştiricisi.</p>
                  <RealBrowserButton
                    url={`https://github.com/${GITHUB_OWNER}`}
                    label="GitHub'da aç"
                  />
                </div>
              </div>
            )}
            <GitHubRepoList query={query} navigate={navigate} />
          </>
        )}
      </div>
    </div>
  );
};

const OfflinePage: React.FC = () => (
  <div className="chrome-page chrome-error">
    <WifiOff size={48} />
    <h1>İnternet yok</h1>
    <div>
      <p>Şunları deneyin:</p>
      <ul>
        <li>Ağ kablolarını, modemi ve yönlendiriciyi kontrol etme</li>
        <li>Kablosuz bağlantıya yeniden bağlanma</li>
      </ul>
    </div>
    <code>ERR_INTERNET_DISCONNECTED</code>
  </div>
);

const UnframeablePage: React.FC<{ url: string }> = ({ url }) => {
  const preview = PROJECT_PREVIEW_BY_SITE[siteKey(url)];
  return (
    <div className="chrome-page chrome-error">
      {preview ? (
        <img className="chrome-error-preview" src={preview} alt="" />
      ) : (
        <Favicon url={url} size={48} />
      )}
      <h1>{titleForUrl(url)} burada açılamıyor</h1>
      <p>
        {new URL(url).hostname}, başka bir sayfanın içinde gösterilmeye izin vermiyor.
      </p>
      <RealBrowserButton url={url} />
    </div>
  );
};

/** One tab's content: simulated Google, YouTube and GitHub pages, or the real site framed. */
export const BrowserPage: React.FC<{
  tab: BrowserTab;
  isOnline: boolean;
  navigate: Navigate;
}> = ({ tab, isOnline, navigate }) => {
  const { url } = tab;
  if (url === HOME_URL) return <NewTabPage navigate={navigate} />;
  if (!isOnline) return <OfflinePage />;

  const page = new URL(url);
  const host = page.hostname.replace(/^(www|m)\./, "");

  if (host === "google.com" && page.pathname === "/search") {
    return <SearchPage query={page.searchParams.get("q") ?? ""} url={url} navigate={navigate} />;
  }
  if (host === "youtube.com") {
    const videoId = page.pathname === "/watch" ? page.searchParams.get("v") : null;
    if (videoId) return <YouTubeWatchPage videoId={videoId} navigate={navigate} />;
    if (page.pathname === "/" || page.pathname === "/results") {
      const query = page.searchParams.get("search_query") ?? "";
      return <YouTubePage query={query} url={url} navigate={navigate} />;
    }
  }
  if (host === "github.com") {
    const [owner, , ...rest] = page.pathname.split("/").filter(Boolean);
    const isOwner = !owner || owner.toLowerCase() === GITHUB_OWNER.toLowerCase();
    if (page.pathname === "/search" || (isOwner && rest.length === 0)) {
      return <GitHubPage page={page} navigate={navigate} />;
    }
  }
  if (UNFRAMEABLE_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
    return <UnframeablePage url={url} />;
  }

  return (
    <div className="chrome-page chrome-iframe-wrap">
      <iframe
        src={url}
        title={titleForUrl(url)}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
      />
      <div className="chrome-iframe-hint">
        <span>Sayfa boş görünüyorsa site başka bir sayfada gösterilmeye izin vermiyordur.</span>
        <RealBrowserButton url={url} />
      </div>
    </div>
  );
};
