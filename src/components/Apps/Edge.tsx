import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Checkmark,
  ExternalLink,
  FolderGlyph,
  Globe,
  Home,
  Lock,
  MoreVertical,
  Plus,
  RotateCw,
  Search,
  Star,
  User,
  X,
} from "../Common/FluentIcons";
import {
  CaptionCloseGlyph,
  CaptionMaximizeGlyph,
  CaptionMinimizeGlyph,
  CaptionRestoreGlyph,
} from "../Common/Win11Icons";
import { useWindow } from "../../context/WindowContext";
import { useFS } from "../../context/FSContext";
import { useSystem } from "../../context/SystemContext";
import {
  faviconUrl,
  readBrowserBookmarks,
  saveBrowserBookmarks,
  type BrowserBookmark,
} from "../../browserBookmarks";
import { OS_USER } from "../../osUser";
import { BrowserPage } from "./browser/BrowserPage";
import {
  closeTab,
  HOME_URL,
  makeTab,
  navigateTab,
  normalizeUrl,
  openInRealBrowser,
  reloadTab,
  stepHistory,
  titleForUrl,
  type BrowserTab,
  type BrowserTabs,
} from "./browser/browserTabs";
import { Favicon } from "./browser/Favicon";
import "./edge.css";

interface BrowserProps {
  winId: string;
  params?: { url?: string };
}

type Popup = "menu" | "profile" | "bookmarks";

const BOOKMARKS_BAR_KEY = "win11_chrome_bookmarks_bar";

const readBookmarksBar = () => {
  try {
    return localStorage.getItem(BOOKMARKS_BAR_KEY) !== "false";
  } catch {
    return true;
  }
};

export const ChromeBrowser: React.FC<BrowserProps> = ({ winId, params }) => {
  const { allWindows, openApp, minimizeWindow, maximizeWindow, closeWindow } = useWindow();
  const { upsertWebShortcut } = useFS();
  const { isOnline } = useSystem();
  const isMaximized = Boolean(allWindows.find((w) => w.id === winId)?.isMaximized);

  const [browser, setBrowser] = useState<BrowserTabs>(() => {
    const first = makeTab(params?.url ?? "");
    return { tabs: [first], activeTabId: first.id };
  });
  const { tabs, activeTabId } = browser;
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const [bookmarks, setBookmarks] = useState(readBrowserBookmarks);
  const [showBookmarksBar, setShowBookmarksBar] = useState(readBookmarksBar);
  const [toast, setToast] = useState<{ text: string } | null>(null);
  const [popup, setPopup] = useState<Popup | null>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);

  // Only persist here; desktop shortcuts are created when a bookmark is added,
  // so a shortcut the user deleted is not resurrected on every mount.
  useEffect(() => {
    try {
      saveBrowserBookmarks(bookmarks);
    } catch (error) {
      console.error("Chrome yer işaretleri kaydedilemedi", error);
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_BAR_KEY, String(showBookmarksBar));
    } catch (error) {
      console.error("Yer işareti çubuğu ayarı kaydedilemedi", error);
    }
  }, [showBookmarksBar]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!popup) return;
    const close = () => setPopup(null);
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.(".chrome-popup-wrap")) close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    // A click inside a framed site only shows up here as lost focus.
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", close);
    };
  }, [popup]);

  useEffect(() => {
    tabStripRef.current
      ?.querySelector(".chrome-tab.active")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeTabId]);

  const updateTab = (id: string, update: (tab: BrowserTab) => BrowserTab) =>
    setBrowser((prev) => ({
      ...prev,
      tabs: prev.tabs.map((tab) => (tab.id === id ? update(tab) : tab)),
    }));
  const updateActive = (update: (tab: BrowserTab) => BrowserTab) =>
    updateTab(activeTab.id, update);
  const navigate = (url: string) => updateActive((tab) => navigateTab(tab, url));
  const selectTab = (id: string) => setBrowser((prev) => ({ ...prev, activeTabId: id }));

  const newTab = () => {
    const tab = makeTab("");
    setBrowser((prev) => ({ tabs: [...prev.tabs, tab], activeTabId: tab.id }));
  };

  const handleCloseTab = (id: string) => {
    if (closeTab(browser, id) === null) closeWindow(winId);
    else setBrowser((prev) => closeTab(prev, id) ?? prev);
  };

  const onTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, index: number) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Delete") {
      handleCloseTab(tabs[index].id);
      return;
    }
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = (index + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[next].id);
    tabStripRef.current?.querySelectorAll<HTMLElement>(".chrome-tab")[next]?.focus();
  };

  const isActivePage = (b: BrowserBookmark) => normalizeUrl(b.url) === activeTab.url;
  const isBookmarked = bookmarks.some(isActivePage);

  const toggleBookmark = () => {
    const { url } = activeTab;
    // Re-read storage: another Chrome window may have changed it since mount.
    const current = readBrowserBookmarks();
    if (current.some(isActivePage)) {
      setBookmarks(current.filter((b) => !isActivePage(b)));
      setToast({ text: "Yer işareti kaldırıldı · Masaüstü kısayolu duruyor" });
      return;
    }
    const name = titleForUrl(url);
    setBookmarks([...current, { name, url }]);
    upsertWebShortcut(name, url, faviconUrl(url));
    setToast({ text: "Yer işaretlerine ve masaüstüne eklendi" });
  };

  const onOmniboxSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    navigate(activeTab.inputUrl);
  };

  const starLabel = isBookmarked
    ? "Yer işaretini kaldır"
    : "Yer işareti ekle ve masaüstüne kısayol koy";
  const OmniboxIcon =
    activeTab.url === HOME_URL ? Search : activeTab.url.startsWith("https:") ? Lock : Globe;

  const renderPopup = (
    id: Popup,
    label: string,
    trigger: { className?: string; content: React.ReactNode },
    content: React.ReactNode,
  ) => (
    <div className="chrome-popup-wrap">
      <button
        type="button"
        className={trigger.className}
        title={label}
        aria-label={label}
        aria-expanded={popup === id}
        onClick={() => setPopup((open) => (open === id ? null : id))}
      >
        {trigger.content}
      </button>
      {popup === id && (
        <div className={`chrome-popup ${id}`} role="group" aria-label={label}>
          {content}
        </div>
      )}
    </div>
  );

  /** Runs a popup command and closes the popup. */
  const command = (run: () => void) => () => {
    setPopup(null);
    run();
  };

  return (
    <div className="chrome-browser">
      {/* Caption = pill tabs + drag area + window buttons (like real Chrome) */}
      <div className="chrome-tabstrip chrome-caption-drag">
        <div className="chrome-tabs" ref={tabStripRef}>
          <div className="chrome-tablist" role="tablist" aria-label="Sekmeler">
            {tabs.map((tab, index) => {
              const active = tab.id === activeTab.id;
              const title = titleForUrl(tab.url);
              return (
                <div
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  className={`chrome-tab ${active ? "active" : ""}`}
                  onClick={() => selectTab(tab.id)}
                  onAuxClick={(e) => {
                    if (e.button === 1) handleCloseTab(tab.id);
                  }}
                  onKeyDown={(e) => onTabKeyDown(e, index)}
                  title={title}
                >
                  <Favicon url={tab.url} size={14} />
                  <span className="chrome-tab-title">{title}</span>
                  <button
                    type="button"
                    className="chrome-tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCloseTab(tab.id);
                    }}
                    title="Sekmeyi kapat"
                    aria-label={`${title} sekmesini kapat`}
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="chrome-new-tab"
            onClick={newTab}
            title="Yeni sekme"
            aria-label="Yeni sekme"
          >
            <Plus size={15} />
          </button>
        </div>

        <div
          className="chrome-window-controls"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="chrome-win-btn"
            title="Küçült"
            onClick={() => minimizeWindow(winId)}
          >
            <CaptionMinimizeGlyph />
          </button>
          <button
            type="button"
            className="chrome-win-btn"
            title={isMaximized ? "Önceki Boyut" : "Ekranı Kapla"}
            onClick={() => maximizeWindow(winId)}
          >
            {isMaximized ? <CaptionRestoreGlyph /> : <CaptionMaximizeGlyph />}
          </button>
          <button
            type="button"
            className="chrome-win-btn chrome-win-btn--close"
            title="Kapat"
            onClick={() => closeWindow(winId)}
          >
            <CaptionCloseGlyph />
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="chrome-toolbar">
        <div className="chrome-nav">
          <button
            type="button"
            disabled={activeTab.historyIndex === 0}
            onClick={() => updateActive((tab) => stepHistory(tab, -1))}
            title="Geri"
            aria-label="Geri"
          >
            <ArrowLeft size={16} />
          </button>
          <button
            type="button"
            disabled={activeTab.historyIndex === activeTab.history.length - 1}
            onClick={() => updateActive((tab) => stepHistory(tab, 1))}
            title="İleri"
            aria-label="İleri"
          >
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            onClick={() => updateActive(reloadTab)}
            title="Bu sayfayı yeniden yükle"
            aria-label="Bu sayfayı yeniden yükle"
          >
            <RotateCw size={14} />
          </button>
          <button
            type="button"
            onClick={() => navigate(HOME_URL)}
            title="Ana sayfayı aç"
            aria-label="Ana sayfayı aç"
          >
            <Home size={15} />
          </button>
        </div>

        <form className="chrome-omnibox" onSubmit={onOmniboxSubmit}>
          <OmniboxIcon size={12} className="chrome-omnibox-icon" />
          <input
            value={activeTab.inputUrl}
            onChange={(e) => {
              const inputUrl = e.target.value;
              updateActive((tab) => ({ ...tab, inputUrl }));
            }}
            onFocus={(e) => e.target.select()}
            placeholder="Google'da arayın veya URL yazın"
            aria-label="Adres ve arama çubuğu"
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className={`chrome-star ${isBookmarked ? "on" : ""}`}
            onClick={toggleBookmark}
            title={starLabel}
            aria-label={starLabel}
          >
            <Star size={14} fill={isBookmarked ? "currentColor" : "none"} />
          </button>
        </form>

        <div className="chrome-actions">
          {renderPopup(
            "profile",
            `Profil: ${OS_USER.displayName}`,
            { className: "chrome-profile", content: <User size={14} /> },
            <>
              <img className="chrome-profile-avatar" src={OS_USER.avatarUrl} alt="" />
              <strong>{OS_USER.displayName}</strong>
              <span>{OS_USER.accountHint}</span>
              <button
                type="button"
                className="chrome-profile-settings"
                onClick={command(() => openApp("settings", { tab: "accounts" }))}
              >
                Hesap ayarları
              </button>
            </>,
          )}
          {renderPopup(
            "menu",
            "Google Chrome'u özelleştirin ve denetleyin",
            { content: <MoreVertical size={16} /> },
            <>
              <button type="button" onClick={command(newTab)}>
                Yeni sekme
              </button>
              <button type="button" onClick={command(() => openApp("edge"))}>
                Yeni pencere
              </button>
              <hr />
              <button
                type="button"
                role="switch"
                aria-checked={showBookmarksBar}
                onClick={command(() => setShowBookmarksBar((shown) => !shown))}
              >
                Yer işareti çubuğunu göster
                {showBookmarksBar && <Checkmark size={14} />}
              </button>
              <button type="button" onClick={command(() => openInRealBrowser(activeTab.url))}>
                Sayfayı gerçek tarayıcıda aç
                <ExternalLink size={14} />
              </button>
              <hr />
              <button type="button" onClick={command(() => closeWindow(winId))}>
                Çıkış
              </button>
            </>,
          )}
        </div>
      </div>

      {/* Bookmarks */}
      {showBookmarksBar && bookmarks.length > 0 && (
        <div className="chrome-bookmarks" role="group" aria-label="Yer işareti çubuğu">
          <div className="chrome-bookmarks-strip">
            {bookmarks.map((b) => (
              <button
                key={b.url}
                type="button"
                className="chrome-bookmark"
                title={b.url}
                onClick={() => navigate(b.url)}
              >
                <Favicon url={b.url} size={14} />
                {b.name}
              </button>
            ))}
          </div>
          {renderPopup(
            "bookmarks",
            "Tüm yer işaretleri",
            {
              className: "chrome-bookmark",
              content: (
                <>
                  <FolderGlyph size={14} />
                  <span className="chrome-bookmarks-all">Tüm yer işaretleri</span>
                </>
              ),
            },
            bookmarks.map((b) => (
              <button key={b.url} type="button" onClick={command(() => navigate(b.url))}>
                <Favicon url={b.url} size={14} />
                <span className="chrome-bookmark-name">{b.name}</span>
              </button>
            )),
          )}
        </div>
      )}

      {/* Every tab stays mounted, so videos, scroll positions and forms survive a switch. */}
      <div className="chrome-viewports">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            role="tabpanel"
            aria-label={titleForUrl(tab.url)}
            className={`chrome-viewport ${tab.id === activeTab.id ? "" : "inactive"}`}
          >
            <BrowserPage
              key={`${tab.url} ${tab.reloadKey}`}
              tab={tab}
              isOnline={isOnline}
              navigate={(url) => updateTab(tab.id, (current) => navigateTab(current, url))}
            />
          </div>
        ))}
        {toast && (
          <div className="chrome-toast" role="status">
            {toast.text}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChromeBrowser;
