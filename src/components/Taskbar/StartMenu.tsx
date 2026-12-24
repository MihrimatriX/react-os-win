import React, { useEffect, useMemo, useRef, useState } from "react";
import { APP_CATALOG, type AppDefinition } from "../../appCatalog";
import { useFS } from "../../context/FSContext";
import { searchApps, searchSettings } from "../../startSearch";
import { matchesSearch } from "../../turkish";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import { OS_USER, userPath } from "../../osUser";
import { NodeIcon } from "../Apps/explorer/NodeIcon";
import { locationTitle } from "../../vfs/places";
import { formatDate, recentFiles } from "../Apps/explorer/explorerModel";
import { AppWindowIcon } from "../Common/Win11Icons";
import {
  ChevronDown,
  Check,
  LockKeyhole,
  Power,
  RotateCw,
  Search,
} from "../Common/FluentIcons";
import { openNode } from "../Desktop/openNode";
import "./startmenu.css";

/** Folders whose files are recommended and searched. */
const DOCUMENT_FOLDERS = ["Desktop", "Documents", "Downloads", "Pictures"].map((name) =>
  userPath(name),
);

interface SearchHit {
  key: string;
  title: string;
  kind: string;
  icon: (size: number) => React.ReactNode;
  open: () => void;
}

const PINNED_APP_IDS = [
  "explorer",
  "edge",
  "notepad",
  "calculator",
  "cmd",
  "settings",
  "paint",
  "vscode",
  "minesweeper",
  "camera",
  "imageviewer",
  "store",
  "projects",
];

/** Pinned rows shown before "Tümünü göster" (new Win11 Start). */
const PINNED_COLLAPSED_COUNT = 16;

/**
 * Win11 "All" category view. A category needs 3+ apps to get its own tile;
 * the rest fall into "Diğer", like the real Start menu.
 */
const APP_CATEGORY: Record<string, string> = {
  notepad: "Üretkenlik",
  vscode: "Üretkenlik",
  explorer: "Üretkenlik",
  projects: "Üretkenlik",
  copilot: "Üretkenlik",
  paint: "Yaratıcılık",
  camera: "Yaratıcılık",
  imageviewer: "Yaratıcılık",
  calculator: "Yardımcı programlar ve araçlar",
  cmd: "Yardımcı programlar ve araçlar",
  settings: "Yardımcı programlar ve araçlar",
  taskmgr: "Yardımcı programlar ve araçlar",
  bios: "Yardımcı programlar ve araçlar",
  fdm: "İnternet",
  torrent: "İnternet",
  edge: "İnternet",
  minesweeper: "Oyunlar",
};

type AllView = "category" | "grid" | "list";
const ALL_VIEW_LABEL: Record<AllView, string> = {
  category: "Kategori",
  grid: "Izgara",
  list: "Liste",
};
const ALL_VIEW_KEY = "win11_start_all_view";

const readAllView = (): AllView => {
  try {
    const v = localStorage.getItem(ALL_VIEW_KEY);
    return v === "grid" || v === "list" || v === "category" ? v : "category";
  } catch {
    return "category";
  }
};

const firstLetter = (title: string) =>
  title.charAt(0).toLocaleUpperCase("tr-TR");

export const StartMenu: React.FC = () => {
  const {
    isStartOpen,
    setStartOpen,
    restartSystem,
    shutdownSystem,
    lockSystem,
    installedAppIds,
  } = useSystem();
  const { openApp } = useWindow();
  const { getNodeByPath } = useFS();
  const [searchQuery, setSearchQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const [powerMenuOpen, setPowerMenuOpen] = useState(false);
  const [pinnedExpanded, setPinnedExpanded] = useState(false);
  const [allView, setAllViewState] = useState<AllView>(readAllView);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const powerRef = useRef<HTMLDivElement>(null);

  const setAllView = (view: AllView) => {
    setAllViewState(view);
    setViewMenuOpen(false);
    setOpenCategory(null);
    try {
      localStorage.setItem(ALL_VIEW_KEY, view);
    } catch {
      /* storage unavailable */
    }
  };

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (powerRef.current && !powerRef.current.contains(event.target as Node)) {
        setPowerMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (isStartOpen) return;
    const timer = window.setTimeout(() => {
      setSearchQuery("");
      setPowerMenuOpen(false);
      setPinnedExpanded(false);
      setViewMenuOpen(false);
      setOpenCategory(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isStartOpen]);

  const availableApps = useMemo(
    () =>
      APP_CATALOG.filter(
        (app) => app.id === "store" || installedAppIds.includes(app.id),
      ).sort((a, b) => a.title.localeCompare(b.title, "tr-TR")),
    [installedAppIds],
  );

  const pinnedApps = useMemo(
    () =>
      PINNED_APP_IDS.map((id) => availableApps.find((a) => a.id === id)).filter(
        (a): a is AppDefinition => Boolean(a),
      ),
    [availableApps],
  );

  const categories = useMemo(() => {
    const groups = new Map<string, AppDefinition[]>();
    for (const app of availableApps) {
      const name = APP_CATEGORY[app.id] ?? "Diğer";
      groups.set(name, [...(groups.get(name) ?? []), app]);
    }
    const other = [...(groups.get("Diğer") ?? [])];
    const result: { name: string; apps: AppDefinition[] }[] = [];
    for (const [name, apps] of groups) {
      if (name === "Diğer") continue;
      if (apps.length >= 3) result.push({ name, apps });
      else other.push(...apps);
    }
    if (other.length) result.push({ name: "Diğer", apps: other });
    return result;
  }, [availableApps]);

  const documents = (limit: number) =>
    recentFiles(
      DOCUMENT_FOLDERS.map((path) => ({ path, node: getNodeByPath(path) })),
      limit,
    );
  const recommended = isStartOpen ? documents(6) : [];

  const handleAppClick = (appId: string) => {
    openApp(appId);
    setStartOpen(false);
  };

  const query = searchQuery.trim();
  const appHits: SearchHit[] = query
    ? searchApps(query, availableApps).map((app) => ({
        key: `app-${app.id}`,
        title: app.title,
        kind: "Uygulama",
        icon: (size) => <AppWindowIcon appId={app.id} size={size} />,
        open: () => handleAppClick(app.id),
      }))
    : [];
  const settingHits: SearchHit[] = query
    ? searchSettings(query)
        .slice(0, 5)
        .map((entry) => ({
          key: `setting-${entry.tab}`,
          title: entry.title,
          kind: "Sistem ayarı",
          icon: (size) => <AppWindowIcon appId="settings" size={size} />,
          open: () => {
            openApp("settings", { tab: entry.tab });
            setStartOpen(false);
          },
        }))
    : [];
  const fileHits: SearchHit[] = query
    ? documents(200)
        .filter(({ node }) => matchesSearch(query, node.name))
        .slice(0, 6)
        .map(({ node, path }) => ({
          key: `file-${path.join("/")}/${node.name}`,
          title: node.name,
          kind: locationTitle(path),
          icon: (size) => <NodeIcon node={node} size={size} />,
          open: () => {
            openNode(node, path, openApp);
            setStartOpen(false);
          },
        }))
    : [];
  const hits = [...appHits, ...settingHits, ...fileHits];
  const bestMatch = hits[0];
  const hitSections = [
    { title: "Uygulamalar", items: appHits },
    { title: "Ayarlar", items: settingHits },
    { title: "Belgeler", items: fileHits },
  ]
    .map((section) => ({ ...section, items: section.items.filter((hit) => hit !== bestMatch) }))
    .filter((section) => section.items.length > 0);
  // Rows in the order they are drawn, for the arrow keys.
  const drawnHits = bestMatch ? [bestMatch, ...hitSections.flatMap((section) => section.items)] : [];

  const handleSearchKeyDown = (event: React.KeyboardEvent) => {
    if (drawnHits.length === 0) return;
    if (event.key === "Enter") {
      event.preventDefault();
      drawnHits[Math.min(highlighted, drawnHits.length - 1)].open();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlighted((index) => (index + step + drawnHits.length) % drawnHits.length);
    }
  };

  const renderHit = (hit: SearchHit) => (
    <button
      type="button"
      key={hit.key}
      className={`list-app-item${drawnHits[highlighted] === hit ? " highlighted" : ""}`}
      onClick={hit.open}
    >
      {hit.icon(hit === bestMatch ? 32 : 24)}
      <span className="search-hit-text">
        <span>{hit.title}</span>
        <small>{hit.kind}</small>
      </span>
    </button>
  );

  const renderTile = (app: AppDefinition) => (
    <button
      type="button"
      key={app.id}
      className="grid-app-item"
      onClick={() => handleAppClick(app.id)}
      title={app.title}
    >
      <span className="grid-app-icon">
        <AppWindowIcon appId={app.id} size={32} />
      </span>
      <span className="grid-app-name">{app.title}</span>
    </button>
  );

  const renderListRow = (app: AppDefinition) => (
    <button
      type="button"
      key={app.id}
      className="list-app-item"
      onClick={() => handleAppClick(app.id)}
    >
      <AppWindowIcon appId={app.id} size={24} />
      <span>{app.title}</span>
    </button>
  );

  const renderAll = () => {
    if (openCategory) {
      const cat = categories.find((c) => c.name === openCategory);
      return (
        <>
          <button
            type="button"
            className="start-link-btn category-back"
            onClick={() => setOpenCategory(null)}
          >
            ‹ {openCategory}
          </button>
          <div className="apps-grid">{cat?.apps.map(renderTile)}</div>
        </>
      );
    }
    if (allView === "grid") {
      return <div className="apps-grid">{availableApps.map(renderTile)}</div>;
    }
    if (allView === "list") {
      const groups = new Map<string, AppDefinition[]>();
      for (const app of availableApps) {
        const letter = firstLetter(app.title);
        groups.set(letter, [...(groups.get(letter) ?? []), app]);
      }
      return (
        <div className="apps-list">
          {[...groups].map(([letter, apps]) => (
            <div key={letter} className="apps-list-group">
              <div className="apps-list-letter">{letter}</div>
              {apps.map(renderListRow)}
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="category-grid">
        {categories.map((cat) => {
          const big = cat.apps.length > 4 ? cat.apps.slice(0, 3) : cat.apps;
          const rest = cat.apps.length > 4 ? cat.apps.slice(3, 7) : [];
          return (
            <div key={cat.name} className="category-cell">
              <div
                className="category-tile"
                onClick={() => setOpenCategory(cat.name)}
                role="group"
                aria-label={cat.name}
              >
                {big.map((app) => (
                  <button
                    type="button"
                    key={app.id}
                    className="category-app"
                    title={app.title}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAppClick(app.id);
                    }}
                  >
                    <AppWindowIcon appId={app.id} size={32} />
                  </button>
                ))}
                {rest.length > 0 && (
                  <button
                    type="button"
                    className="category-app category-more"
                    title={`${cat.name}: tümü`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenCategory(cat.name);
                    }}
                  >
                    {rest.map((app) => (
                      <AppWindowIcon key={app.id} appId={app.id} size={14} />
                    ))}
                  </button>
                )}
              </div>
              <span className="category-name">{cat.name}</span>
            </div>
          );
        })}
      </div>
    );
  };

  if (!isStartOpen) return null;

  return (
    <section
      className="start-menu-container glass"
      role="dialog"
      aria-label="Başlat menüsü"
      onClick={(event) => {
        event.stopPropagation();
        setViewMenuOpen(false);
      }}
    >
      <label className="start-search-bar">
        <Search size={16} className="start-search-icon" aria-hidden="true" />
        <input
          type="search"
          placeholder="Uygulama, ayar ve belge arayın"
          value={searchQuery}
          onChange={(event) => {
            setSearchQuery(event.target.value);
            setHighlighted(0);
          }}
          onKeyDown={handleSearchKeyDown}
          aria-label="Başlat menüsünde ara"
          autoFocus
        />
      </label>

      <div className="start-scroll">
        {query ? (
          <section className="start-section">
            {bestMatch ? (
              <>
                <div className="section-header">
                  <span>En iyi eşleşme</span>
                </div>
                <div className="best-match">{renderHit(bestMatch)}</div>
                {hitSections.map((section) => (
                  <div key={section.title} className="search-hit-section">
                    <div className="section-header">
                      <span>{section.title}</span>
                    </div>
                    {section.items.map(renderHit)}
                  </div>
                ))}
              </>
            ) : (
              <div className="no-results" role="status">
                “{searchQuery}” için sonuç bulunamadı
              </div>
            )}
          </section>
        ) : (
          <>
            <section className="start-section">
              <div className="section-header">
                <span>Sabitlenenler</span>
                {pinnedApps.length > PINNED_COLLAPSED_COUNT && (
                  <button
                    type="button"
                    className="start-link-btn"
                    onClick={() => setPinnedExpanded((v) => !v)}
                  >
                    {pinnedExpanded ? "Daha az göster" : "Tümünü göster"}
                  </button>
                )}
              </div>
              <div className="apps-grid">
                {(pinnedExpanded
                  ? pinnedApps
                  : pinnedApps.slice(0, PINNED_COLLAPSED_COUNT)
                ).map(renderTile)}
              </div>
            </section>

            <section className="start-section">
              <div className="section-header">
                <span>Önerilenler</span>
              </div>
              <div className="recent-files-list">
                {recommended.length > 0 ? (
                  recommended.map(({ node, path }) => (
                    <button
                      type="button"
                      key={[...path, node.name].join("/")}
                      className="recent-file-item"
                      title={`${locationTitle(path)}\\${node.name}\n${formatDate(node.updatedAt)}`}
                      onClick={() => {
                        openNode(node, path, openApp);
                        setStartOpen(false);
                      }}
                    >
                      <NodeIcon node={node} size={32} />
                      <span className="recent-file-details">
                        <span className="recent-file-name">{node.name}</span>
                        <span className="recent-file-time">
                          {locationTitle(path)}
                        </span>
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="no-recent">
                    Dosyalarınızı ve yeni uygulamalarınızı burada göreceksiniz.
                  </div>
                )}
              </div>
            </section>

            <section className="start-section">
              <div className="section-header">
                <span>Tümü</span>
                <div className="view-picker">
                  <button
                    type="button"
                    className="start-link-btn"
                    aria-haspopup="menu"
                    aria-expanded={viewMenuOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      setViewMenuOpen((v) => !v);
                    }}
                  >
                    Görünüm: {ALL_VIEW_LABEL[allView]}
                    <ChevronDown size={12} />
                  </button>
                  {viewMenuOpen && (
                    <div className="context-menu glass view-picker-menu" role="menu">
                      {(Object.keys(ALL_VIEW_LABEL) as AllView[]).map((view) => (
                        <div
                          key={view}
                          role="menuitemradio"
                          tabIndex={0}
                          aria-checked={allView === view}
                          className={`context-menu-item ${allView === view ? "is-checked" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setAllView(view);
                          }}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter" && e.key !== " ") return;
                            e.preventDefault();
                            setAllView(view);
                          }}
                        >
                          <span>{ALL_VIEW_LABEL[view]}</span>
                          {allView === view && <Check size={14} className="context-menu-chevron" />}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {renderAll()}
            </section>
          </>
        )}
      </div>

      <footer className="start-menu-footer">
        <button
          type="button"
          className="footer-user"
          onClick={() => {
            openApp("settings", { tab: "accounts" });
            setStartOpen(false);
          }}
          title="Hesap ayarlarını aç"
        >
          <img
            src={OS_USER.avatarUrl}
            alt=""
            className="footer-user-avatar"
          />
          <span className="footer-user-name">{OS_USER.displayName}</span>
        </button>

        <div ref={powerRef} className="power-menu-anchor">
          <button
            type="button"
            className="footer-power-btn"
            onClick={() => setPowerMenuOpen((value) => !value)}
            title="Güç seçenekleri"
            aria-label="Güç seçenekleri"
            aria-haspopup="menu"
            aria-expanded={powerMenuOpen}
          >
            <Power size={16} />
          </button>

          {powerMenuOpen && (
            <div className="power-menu-dropdown glass" role="menu">
              <button type="button" className="power-item" onClick={lockSystem}>
                <LockKeyhole size={14} />
                <span>Kilitle</span>
              </button>
              <button
                type="button"
                className="power-item"
                onClick={restartSystem}
              >
                <RotateCw size={14} />
                <span>Yeniden başlat</span>
              </button>
              <button
                type="button"
                className="power-item"
                onClick={shutdownSystem}
              >
                <Power size={14} />
                <span>Kapat</span>
              </button>
            </div>
          )}
        </div>
      </footer>
    </section>
  );
};

export default StartMenu;
