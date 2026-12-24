import React, { useState } from "react";
import { useSystem } from "../../context/SystemContext";
import { osAlert } from "../../dialogs";
import { notify } from "../../notifications";
import { matchesSearch } from "../../turkish";
import {
  Search,
  Download,
  Trash2,
  Grid,
  Gamepad2,
  Briefcase,
  Wrench,
  Sparkles,
  CloudSun,
  Check,
} from "../Common/FluentIcons";
import { AppWindowIcon, StoreIcon } from "../Common/Win11Icons";
import { STORE_APPS } from "./storeApps";
import { useUninstallApp } from "./useUninstallApp";
import "./store.css";

export const StoreApp: React.FC = () => {
  const { installedAppIds, installApp, isOnline } = useSystem();
  const uninstall = useUninstallApp();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [installingIds, setInstallingIds] = useState<{ [id: string]: boolean }>(
    {},
  );

  const handleInstall = (appId: string) => {
    if (!isOnline) {
      void osAlert(
        "İnternet bağlantısı yok",
        "Uygulama yüklemek için Wi-Fi'ye bağlanıp yeniden deneyin.",
      );
      return;
    }
    setInstallingIds((prev) => ({ ...prev, [appId]: true }));
    window.setTimeout(() => {
      installApp(appId);
      setInstallingIds((prev) => ({ ...prev, [appId]: false }));
      const app = STORE_APPS.find((a) => a.id === appId);
      notify({
        appId: "store",
        appName: "Microsoft Store",
        title: `${app?.name ?? "Uygulama"} yüklendi`,
        body: "Başlat menüsünden açabilirsiniz.",
      });
    }, 1800);
  };

  const filteredApps = STORE_APPS.filter((app) => {
    const matchesCategory =
      selectedCategory === "all" || app.category === selectedCategory;
    return (
      matchesCategory &&
      matchesSearch(searchQuery, app.name, app.description, app.category, app.author)
    );
  });

  const categories = [
    { id: "all", name: "Tüm uygulamalar", icon: <Grid size={16} /> },
    { id: "Verimlilik", name: "Verimlilik", icon: <Briefcase size={16} /> },
    { id: "Oyunlar", name: "Oyunlar", icon: <Gamepad2 size={16} /> },
    {
      id: "Geliştirici",
      name: "Geliştirici araçları",
      icon: <Wrench size={16} />,
    },
    { id: "Yapay Zeka", name: "Yapay zeka", icon: <Sparkles size={16} /> },
    {
      id: "Sistem",
      name: "Sistem ve hava durumu",
      icon: <CloudSun size={16} />,
    },
  ];

  return (
    <div className="store-app-container">
      <div className="store-sidebar">
        <div className="store-logo-area">
          <div className="store-logo-bag" aria-hidden="true">
            <StoreIcon size={28} />
          </div>
          <div className="store-logo-text">Microsoft Store</div>
        </div>

        <nav className="store-nav-list" aria-label="Kategoriler">
          {categories.map((cat) => (
            <button
              type="button"
              key={cat.id}
              className={`store-nav-item ${selectedCategory === cat.id ? "active" : ""}`}
              onClick={() => setSelectedCategory(cat.id)}
              aria-current={selectedCategory === cat.id ? "page" : undefined}
              aria-label={cat.name}
              title={cat.name}
            >
              {selectedCategory === cat.id && (
                <span className="store-active-indicator" />
              )}
              {cat.icon}
              <span>{cat.name}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="store-main-content">
        <div className="store-header-bar">
          <div className="store-search-wrapper">
            <Search size={14} className="store-search-icon" />
            <input
              type="text"
              placeholder="Uygulama, oyun veya araç arayın"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Mağazada ara"
            />
          </div>
          <div className="store-header-banner">
            <span className="banner-badge">YENİ VE GÜNCEL</span>
            <h2>Seçilmiş Windows 11 uygulamaları</h2>
          </div>
        </div>

        <div className="store-apps-grid">
          {filteredApps.length > 0 ? (
            filteredApps.map((app) => {
              const isInstalled = installedAppIds.includes(app.id);
              const isInstalling = installingIds[app.id];
              const rating = app.rating.toLocaleString("tr-TR", { minimumFractionDigits: 1 });

              return (
                <div key={app.id} className="store-app-card glass">
                  <div className="card-top">
                    <span className="app-card-icon" aria-hidden="true">
                      <AppWindowIcon appId={app.id} size={42} />
                    </span>
                    <div className="app-card-identity">
                      <h3>{app.name}</h3>
                      <span className="app-card-author">{app.author}</span>
                      <span className="app-card-rating" role="img" aria-label={`5 üzerinden ${rating}`}>
                        ★ {rating}
                      </span>
                    </div>
                  </div>

                  <p className="app-card-description">{app.description}</p>

                  <div className="card-actions">
                    <span className="app-card-category">{app.category}</span>

                    {isInstalling ? (
                      <button type="button" className="store-btn installing" disabled>
                        <span className="store-spinner" />
                        <span>Yükleniyor…</span>
                      </button>
                    ) : isInstalled ? (
                      <div className="installed-actions-row">
                        <span className="installed-badge">
                          <Check size={14} style={{ marginRight: "4px" }} />
                          Yüklendi
                        </span>
                        <button
                          type="button"
                          className="store-uninstall-btn"
                          onClick={() => void uninstall(app.id, app.name)}
                          title="Kaldır"
                          aria-label={`${app.name} uygulamasını kaldır`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="store-btn install"
                        onClick={() => handleInstall(app.id)}
                        aria-label={`${app.name} uygulamasını yükle`}
                      >
                        <Download size={14} style={{ marginRight: "6px" }} />
                        Yükle
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="store-no-results">
              Sonuç bulunamadı. Lütfen aramanızı veya kategori seçiminizi
              değiştirin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StoreApp;
