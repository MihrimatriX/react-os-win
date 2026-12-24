import React, { useEffect, useRef, useState } from "react";
import { APP_CATALOG } from "../../appCatalog";
import { useSystem } from "../../context/SystemContext";
import { useWindow, type WindowParams } from "../../context/WindowContext";
import { getPreferences, relativeTime, setPreference, usePreferences } from "../../preferences";
import { canNarrate } from "../../hooks/useNarrator";
import { NETWORK_INFO, SYSTEM_INFO } from "../../systemInfo";
import { matchesSearch } from "../../turkish";
import {
  Paintbrush,
  Laptop,
  Smartphone,
  Globe,
  Grid,
  User,
  Clock,
  Shield,
  RefreshCw,
  Search,
  Accessibility,
  ChevronRight,
  Monitor,
  Volume2,
  VolumeX,
  HardDrive,
  Battery,
  Bluetooth,
  Wifi,
  WifiOff,
  Ethernet,
  Plane,
  Info,
  Moon,
  Sun,
  SunDim,
  ArrowLeft,
  Checkmark,
  Image,
  Lock,
  Grid as StartGlyph,
  Monitor as TaskbarGlyph,
} from "../Common/FluentIcons";
import { AppWindowIcon } from "../Common/Win11Icons";
import { OS_USER } from "../../osUser";
import {
  LIVE_WALLPAPER_ID,
  STATIC_WALLPAPERS,
  WALLPAPERS,
  isLiveWallpaper,
  wallpaperName,
} from "../../wallpapers";
import { ACCENT_SWATCHES } from "../../accent";
import LiveWallpaper from "../Desktop/LiveWallpaper";
import {
  WIFI_SSID,
  BLUETOOTH_CONNECTED_DEVICES,
} from "../../networkState";
import { ramSpeedMHz, readBiosSettings } from "../Boot/biosSettings";
import { STORE_APPS } from "./storeApps";
import { useUninstallApp } from "./useUninstallApp";
import "./settings.css";

interface SettingsProps {
  params?: WindowParams;
}

type NavId =
  | "system"
  | "devices"
  | "network"
  | "personalization"
  | "apps"
  | "accounts"
  | "time"
  | "accessibility"
  | "privacy"
  | "update";

/** Parts of the Sistem page that a tile or another app can open directly. */
type Section = "display" | "sound" | "about";

interface NavPoint {
  tab: string;
  sub: SubPage;
  section?: Section;
}

/** "display" and "sound" are places on the Sistem page, not pages. */
const navPoint = (tab = "system"): NavPoint =>
  tab === "display" || tab === "sound"
    ? { tab: "system", sub: null, section: tab }
    : { tab, sub: null };

const SIDEBAR_ITEMS: { id: NavId; name: string; keywords: string; icon: React.ReactNode }[] = [
  {
    id: "system",
    name: "Sistem",
    keywords:
      "ekran parlaklık gece ışığı ses düzeyi sessiz depolama disk güç pil enerji tasarrufu hakkında cihaz özellikleri işlemci bellek ram sürüm bilgisayar adı",
    icon: <Laptop size={16} />,
  },
  {
    id: "devices",
    name: "Bluetooth ve cihazlar",
    keywords: "bağlı cihaz kablosuz",
    icon: <Smartphone size={16} />,
  },
  {
    id: "network",
    name: "Ağ ve İnternet",
    keywords: "wi-fi wifi kablosuz ethernet uçak modu ip adresi dns bağlantı",
    icon: <Globe size={16} />,
  },
  {
    id: "personalization",
    name: "Kişiselleştirme",
    keywords:
      "duvar kağıdı arka plan tema renkler vurgu rengi koyu açık karanlık mod kilit ekranı başlat görev çubuğu",
    icon: <Paintbrush size={16} />,
  },
  {
    id: "apps",
    name: "Uygulamalar",
    keywords: "yüklü uygulamalar program kaldır",
    icon: <Grid size={16} />,
  },
  {
    id: "accounts",
    name: "Hesaplar",
    keywords: "kullanıcı profil oturum ayarların saklandığı yer",
    icon: <User size={16} />,
  },
  {
    id: "time",
    name: "Zaman ve dil",
    keywords: "saat tarih saat dilimi bölge bölgesel biçim türkçe",
    icon: <Clock size={16} />,
  },
  {
    id: "accessibility",
    name: "Erişilebilirlik",
    keywords: "ekran okuyucusu sesli okuma görme",
    icon: <Accessibility size={16} />,
  },
  {
    id: "privacy",
    name: "Gizlilik ve güvenlik",
    keywords: "izinler konum kamera mikrofon erişimi",
    icon: <Shield size={16} />,
  },
  {
    id: "update",
    name: "Windows Update",
    keywords: "güncelleştirme güncelleme denetle otomatik",
    icon: <RefreshCw size={16} />,
  },
];

/** "(UTC+03:00) İstanbul", from the clock the whole desktop uses. */
const timeZoneLabel = (now: number): string => {
  const minutes = -new Date(now).getTimezoneOffset();
  const part = (value: number) => String(Math.floor(value)).padStart(2, "0");
  const offset = `${minutes < 0 ? "-" : "+"}${part(Math.abs(minutes) / 60)}:${part(Math.abs(minutes) % 60)}`;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const city = zone === "Europe/Istanbul" ? "İstanbul" : zone.split("/").pop()?.replace(/_/g, " ");
  return `(UTC${offset}) ${city ?? ""}`.trim();
};

/** With automatic updates on, Windows looks once an hour by itself. */
const UPDATE_INTERVAL = 60 * 60_000;

const terabytes = (gigabytes: number) =>
  `${(gigabytes / 1000).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TB`;

const SettingsSwitch: React.FC<{
  active: boolean;
  onClick: () => void;
  label: string;
}> = ({ active, onClick, label }) => (
  <span className="settings-switch-wrap">
    <span className="settings-switch-text" aria-hidden="true">
      {active ? "Açık" : "Kapalı"}
    </span>
    <button
      type="button"
      role="switch"
      className={`settings-switch ${active ? "on" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      aria-checked={active}
      aria-label={label}
    >
      <span className="settings-switch-thumb" />
    </button>
  </span>
);

type SubPage = "background" | "colors" | null;

/** Ready-made themes: wallpaper + mode + accent, as in Personalisation › Themes. */
const THEMES: { name: string; wallpaper: string; mode: "light" | "dark"; accent: string }[] = [
  { name: "Windows (açık)", wallpaper: LIVE_WALLPAPER_ID, mode: "light", accent: "#0078d4" },
  { name: "Windows (koyu)", wallpaper: LIVE_WALLPAPER_ID, mode: "dark", accent: "#0078d4" },
  { name: "MSI Dragon", wallpaper: STATIC_WALLPAPERS[0], mode: "dark", accent: "#d13438" },
  { name: "Gece", wallpaper: STATIC_WALLPAPERS[1], mode: "dark", accent: "#6b69d6" },
  { name: "Akış", wallpaper: STATIC_WALLPAPERS[2], mode: "light", accent: "#0099bc" },
  { name: "Mermer", wallpaper: STATIC_WALLPAPERS[4], mode: "dark", accent: "#ef6950" },
];

const WallpaperSwatch: React.FC<{ wallpaper: string; className?: string; children?: React.ReactNode }> = ({
  wallpaper,
  className,
  children,
}) =>
  isLiveWallpaper(wallpaper) ? (
    <span className={`wallpaper-swatch wallpaper-thumb--live ${className ?? ""}`}>
      <LiveWallpaper variant="thumb" />
      {children}
    </span>
  ) : (
    <span
      className={`wallpaper-swatch ${className ?? ""}`}
      style={{ backgroundImage: `url(${wallpaper})` }}
    >
      {children}
    </span>
  );

const SettingsRow: React.FC<{
  icon?: React.ReactNode;
  title: string;
  desc?: string;
  onClick?: () => void;
  trailing?: React.ReactNode;
}> = ({ icon, title, desc, onClick, trailing }) => (
  <div
    className={"settings-list-row" + (onClick ? " clickable" : "")}
    onClick={onClick}
    role={onClick ? "button" : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={
      onClick
        ? (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onClick();
            }
          }
        : undefined
    }
  >
    {icon && <span className="settings-row-icon">{icon}</span>}
    <span className="settings-row-text">
      <span className="settings-row-title">{title}</span>
      {desc && <span className="settings-row-desc">{desc}</span>}
    </span>
    {trailing ?? (onClick && <ChevronRight size={16} className="settings-row-chevron" />)}
  </div>
);

const GroupCard: React.FC<{
  children: React.ReactNode;
  title?: string;
  section?: Section;
}> = ({ children, title, section }) => (
  <div className="settings-group-card" data-section={section}>
    {title && <h2 className="settings-group-title">{title}</h2>}
    <div className="settings-group-body">{children}</div>
  </div>
);

export const SettingsApp: React.FC<SettingsProps> = ({ params }) => {
  const {
    theme,
    setTheme,
    accentColor,
    setAccentColor,
    wallpaper,
    setWallpaper,
    wifi,
    setWifi,
    bluetooth,
    setBluetooth,
    brightness,
    setBrightness,
    volume,
    setVolume,
    toggleMute,
    isOnline,
    installedAppIds,
    airplaneMode,
    setAirplaneMode,
    energySaver,
    setEnergySaver,
  } = useSystem();

  const { openApp } = useWindow();
  const preferences = usePreferences();
  const uninstall = useUninstallApp();

  const [nav, setNav] = useState<NavPoint>(() => navPoint(params?.tab));
  const [navHistory, setNavHistory] = useState<NavPoint[]>([]);
  const activeTab = nav.tab;
  const goTo = (tab: string, sub: SubPage = null) => {
    const next = { ...navPoint(tab), sub };
    // Moving around within a page is not a step to come back from.
    if (next.tab !== nav.tab || next.sub !== nav.sub) setNavHistory((prev) => [...prev, nav]);
    else if (!next.section) return;
    setNav(next);
  };
  const setActiveTab = (tab: string) => goTo(tab);
  const goBack = () => {
    const previous = navHistory[navHistory.length - 1];
    if (!previous) return;
    setNavHistory((prev) => prev.slice(0, -1));
    setNav(previous);
  };

  const mainRef = useRef<HTMLElement>(null);
  const showSection = (section: Section | undefined, behavior?: ScrollBehavior) => {
    const main = mainRef.current;
    let top = 0;
    // Offsets, not rectangles: the opening window is still being scaled.
    let node: Element | null | undefined =
      section && main?.querySelector(`[data-section="${section}"]`);
    while (node instanceof HTMLElement && node !== main) {
      top += node.offsetTop;
      node = node.offsetParent;
    }
    main?.scrollTo({ top: top - 16, behavior });
  };
  // A new page starts at its top, or at the section that was asked for.
  useEffect(() => {
    showSection(nav.section, nav.section ? "smooth" : "auto");
  }, [nav]);

  const [recentAccents, setRecentAccents] = useState<string[]>(() =>
    [accentColor, "#0078d4", "#ca5010", "#107c10", "#8764b8"].filter(
      (color, index, all) => all.indexOf(color) === index,
    ).slice(0, 5),
  );
  const pickAccent = (color: string) => {
    setAccentColor(color);
    setRecentAccents((prev) => [color, ...prev.filter((c) => c !== color)].slice(0, 5));
  };
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateFailed, setUpdateFailed] = useState(false);
  useEffect(() => {
    if (!isCheckingUpdate) return;
    const timer = window.setTimeout(() => {
      setIsCheckingUpdate(false);
      setUpdateFailed(!isOnline);
      if (isOnline) setPreference("lastUpdateCheck", Date.now());
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [isCheckingUpdate, isOnline]);

  // Keeps "5 dk önce" true while the window stays open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!preferences.autoUpdate || !isOnline) return;
    const checkIfDue = () => {
      if (Date.now() - getPreferences().lastUpdateCheck > UPDATE_INTERVAL) {
        setPreference("lastUpdateCheck", Date.now());
      }
    };
    checkIfDue();
    const timer = window.setInterval(checkIfDue, 60_000);
    return () => window.clearInterval(timer);
  }, [preferences.autoUpdate, isOnline]);
  const lastCheck = `Son denetleme: ${relativeTime(preferences.lastUpdateCheck, now)}`;
  const updateHeader = isCheckingUpdate
    ? "Güncelleştirmeler denetleniyor…"
    : updateFailed
      ? "Güncelleştirmeler denetlenemedi"
      : "Güncelsiniz";

  const installedApps = APP_CATALOG.filter(
    (app) => app.id === "store" || installedAppIds.includes(app.id),
  ).sort((a, b) => a.title.localeCompare(b.title, "tr"));

  const networkStatus = isOnline
    ? `Bağlı · ${WIFI_SSID} · İnternet erişimi`
    : airplaneMode
      ? "Çevrimdışı · Uçak modu açık"
      : "Çevrimdışı · Wi-Fi kapalı";

  // Depend on the params object, not params.tab: the window reducer creates a
  // new params object per openApp, so re-requesting the same tab still switches.
  useEffect(() => {
    if (!params?.tab) return;
    const timer = window.setTimeout(() => setNav(navPoint(params.tab)), 0);
    return () => window.clearTimeout(timer);
  }, [params]);

  const filteredSidebarItems = SIDEBAR_ITEMS.filter((item) =>
    matchesSearch(sidebarSearch, item.name, item.keywords),
  );

  return (
    <div className="settings-app-container">
      <aside className="settings-sidebar">
        <button
          type="button"
          className="settings-back"
          onClick={goBack}
          disabled={navHistory.length === 0}
          aria-label="Geri"
          title="Geri"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="sidebar-user-card">
          <img
            src={OS_USER.avatarUrl}
            alt={OS_USER.displayName}
            className="sidebar-avatar"
          />
          <div className="sidebar-user-info">
            <span className="sidebar-username">{OS_USER.displayName}</span>
            <span className="sidebar-user-email">{OS_USER.accountHint}</span>
          </div>
        </div>

        <div className="sidebar-search-box">
          <Search size={14} className="sidebar-search-icon" />
          <input
            type="text"
            placeholder="Bir ayar bulun"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            aria-label="Ayarlarda ara"
          />
        </div>

        <nav className="sidebar-nav-list" aria-label="Ayarlar kategorileri">
          {filteredSidebarItems.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`sidebar-nav-item ${activeTab === item.id ? "active" : ""}`}
              onClick={() => setActiveTab(item.id)}
              aria-current={activeTab === item.id ? "page" : undefined}
              aria-label={item.name}
              title={item.name}
            >
              {activeTab === item.id && (
                <span className="active-indicator" aria-hidden />
              )}
              <span className="sidebar-nav-icon">{item.icon}</span>
              <span className="sidebar-nav-label">{item.name}</span>
            </button>
          ))}
          {filteredSidebarItems.length === 0 && (
            <p className="sidebar-no-results" role="status">
              Sonuç yok
            </p>
          )}
        </nav>
      </aside>

      <main className="settings-main-content" ref={mainRef}>
        {/* SYSTEM HOME */}
        {activeTab === "system" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Sistem</h1>

            <div className="settings-hero-card">
              <div className="settings-hero-copy">
                <h2 className="settings-hero-title">{OS_USER.hostname}</h2>
                <p className="settings-hero-sub">
                  {SYSTEM_INFO.os} · React Web Edition · {SYSTEM_INFO.version}
                </p>
                <p className="settings-hero-meta">
                  {SYSTEM_INFO.cpuShort} · {SYSTEM_INFO.ramGB} GB RAM · NVMe{" "}
                  {terabytes(SYSTEM_INFO.diskTotalGB)}
                </p>
                <button
                  type="button"
                  className="settings-hero-cta"
                  onClick={() => showSection("about", "smooth")}
                >
                  Bu bilgisayar hakkında
                </button>
              </div>
              <div className="settings-hero-device" aria-hidden>
                <Monitor size={72} strokeWidth={1.25} />
                <span className="settings-hero-device-label">PC</span>
              </div>
            </div>

            <div className="settings-shortcut-grid">
              <button
                type="button"
                className="settings-shortcut-tile"
                onClick={() => showSection("display", "smooth")}
              >
                <Monitor size={22} />
                <span>
                  <strong>Ekran</strong>
                  <small>Parlaklık, gece ışığı</small>
                </span>
              </button>
              <button
                type="button"
                className="settings-shortcut-tile"
                onClick={() => showSection("sound", "smooth")}
              >
                {volume === 0 ? <VolumeX size={22} /> : <Volume2 size={22} />}
                <span>
                  <strong>Ses</strong>
                  <small>{volume === 0 ? "Sessiz" : `Düzey %${volume}`}</small>
                </span>
              </button>
              <button
                type="button"
                className="settings-shortcut-tile"
                onClick={() => setActiveTab("network")}
              >
                {isOnline ? <Wifi size={22} /> : <WifiOff size={22} />}
                <span>
                  <strong>Wi-Fi</strong>
                  <small>{isOnline ? WIFI_SSID : "Kapalı"}</small>
                </span>
              </button>
              <button
                type="button"
                className="settings-shortcut-tile"
                onClick={() => setActiveTab("update")}
              >
                <RefreshCw size={22} />
                <span>
                  <strong>Windows Update</strong>
                  <small>{updateHeader}</small>
                </span>
              </button>
              <button
                type="button"
                className="settings-shortcut-tile"
                onClick={() => setActiveTab("devices")}
              >
                <Bluetooth size={22} />
                <span>
                  <strong>Bluetooth</strong>
                  <small>{bluetooth ? "Açık · bağlı değil" : "Kapalı"}</small>
                </span>
              </button>
              <button
                type="button"
                className="settings-shortcut-tile"
                onClick={() => setEnergySaver(!energySaver)}
                aria-pressed={energySaver}
              >
                <Battery size={22} />
                <span>
                  <strong>Güç</strong>
                  <small>{energySaver ? "Tasarruf açık" : "Dengeli"}</small>
                </span>
              </button>
            </div>

            <GroupCard title="Ekran" section="display">
              <SettingsRow
                icon={<SunDim size={18} />}
                title="Parlaklık"
                desc={`%${brightness}`}
                trailing={
                  <input
                    type="range"
                    className="settings-inline-slider"
                    min={10}
                    max={100}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    aria-label="Parlaklık"
                  />
                }
              />
              <SettingsRow
                icon={<Moon size={18} />}
                title="Gece ışığı"
                desc="Mavi ışığı engellemek için daha sıcak renkler kullanır"
                trailing={
                  <SettingsSwitch
                    active={preferences.nightLight}
                    onClick={() => setPreference("nightLight", !preferences.nightLight)}
                    label="Gece ışığı"
                  />
                }
              />
            </GroupCard>

            <GroupCard title="Ses" section="sound">
              <SettingsRow
                icon={volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
                title="Ses düzeyi"
                desc={volume === 0 ? "Sessiz" : `%${volume}`}
                trailing={
                  <span className="settings-volume">
                    <input
                      type="range"
                      className="settings-inline-slider"
                      min={0}
                      max={100}
                      value={volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      aria-label="Ses düzeyi"
                    />
                    <button
                      type="button"
                      className="settings-button"
                      onClick={toggleMute}
                      aria-pressed={volume === 0}
                    >
                      {volume === 0 ? "Sesi aç" : "Sesi kapat"}
                    </button>
                  </span>
                }
              />
            </GroupCard>

            <GroupCard>
              <SettingsRow
                icon={<HardDrive size={18} />}
                title="Depolama"
                desc={`${SYSTEM_INFO.disk} · ${terabytes(SYSTEM_INFO.diskTotalGB - SYSTEM_INFO.diskUsedGB)} boş / ${terabytes(SYSTEM_INFO.diskTotalGB)}`}
                onClick={() => openApp("explorer", { initialPath: ["Bu Bilgisayar"] })}
              />
              <SettingsRow
                icon={<Battery size={18} />}
                title="Güç ve pil"
                desc={energySaver ? "Enerji tasarrufu açık" : "Dengeli"}
                trailing={
                  <SettingsSwitch
                    active={energySaver}
                    onClick={() => setEnergySaver(!energySaver)}
                    label="Enerji tasarrufu"
                  />
                }
              />
              <SettingsRow
                icon={<Info size={18} />}
                title="Hakkında"
                desc={OS_USER.hostname}
                onClick={() => showSection("about", "smooth")}
              />
            </GroupCard>

            <GroupCard title="Cihaz özellikleri" section="about">
              <div className="settings-about-rows">
                {(
                  [
                    ["Cihaz adı", OS_USER.hostname],
                    ["İşlemci", SYSTEM_INFO.cpu],
                    [
                      "Takılı RAM",
                      `${SYSTEM_INFO.ramGB} GB ${SYSTEM_INFO.ramType} · ${ramSpeedMHz(readBiosSettings())} MHz`,
                    ],
                    ["Grafik kartı", `${SYSTEM_INFO.gpu} · ${SYSTEM_INFO.gpuMemoryGB} GB`],
                    ["Sistem türü", "64 bit işletim sistemi, x64 tabanlı işlemci"],
                    ["Sürüm", `${SYSTEM_INFO.os} (React Web Edition) ${SYSTEM_INFO.version}`],
                    ["Derleme", SYSTEM_INFO.build],
                  ] as const
                ).map(([label, value]) => (
                  <div className="settings-kv" key={label}>
                    <span>{label}</span>
                    <span>{value}</span>
                  </div>
                ))}
              </div>
            </GroupCard>
          </div>
        )}

        {/* BLUETOOTH */}
        {activeTab === "devices" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Bluetooth ve cihazlar</h1>
            <GroupCard>
              <SettingsRow
                icon={<Bluetooth size={18} />}
                title="Bluetooth"
                desc="Yakındaki cihazları bulun ve bağlayın"
                trailing={
                  <SettingsSwitch
                    active={bluetooth}
                    onClick={() => setBluetooth(!bluetooth)}
                    label="Bluetooth"
                  />
                }
              />
            </GroupCard>
            <GroupCard title="Bağlı cihazlar">
              {BLUETOOTH_CONNECTED_DEVICES.length === 0 ? (
                <SettingsRow
                  title="Bağlı cihaz yok"
                  desc={
                    bluetooth
                      ? "Bluetooth açık · yakındaki cihazlar aranıyor"
                      : "Bluetooth kapalı"
                  }
                />
              ) : (
                BLUETOOTH_CONNECTED_DEVICES.map((name) => (
                  <SettingsRow key={name} title={name} desc="Bağlı" />
                ))
              )}
            </GroupCard>
          </div>
        )}

        {/* NETWORK */}
        {activeTab === "network" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Ağ ve İnternet</h1>
            <div className="settings-hero-card settings-hero-compact">
              <div className="settings-hero-copy">
                <h2 className="settings-hero-title">Wi-Fi</h2>
                <p className={`settings-hero-sub settings-network-status${isOnline ? " online" : ""}`}>
                  {networkStatus}
                </p>
                <p className="settings-hero-meta">
                  {isOnline
                    ? `${NETWORK_INFO.linkMbps}/${NETWORK_INFO.linkMbps} Mbps`
                    : "Web siteleri, indirmeler ve çevrimiçi uygulamalar kullanılamaz."}
                </p>
              </div>
              <div className="settings-hero-device" aria-hidden>
                {isOnline ? (
                  <Wifi size={56} strokeWidth={1.25} />
                ) : (
                  <WifiOff size={56} strokeWidth={1.25} />
                )}
              </div>
            </div>
            <GroupCard>
              <SettingsRow
                icon={<Wifi size={18} />}
                title="Wi-Fi"
                desc="Kablosuz ağ bağlantısı"
                trailing={
                  <SettingsSwitch
                    active={wifi}
                    onClick={() => setWifi(!wifi)}
                    label="Wi-Fi"
                  />
                }
              />
              <SettingsRow
                icon={<Ethernet size={18} />}
                title="Ethernet"
                desc="Bağlı değil"
              />
              <SettingsRow
                icon={<Plane size={18} />}
                title="Uçak modu"
                desc="Tüm kablosuz iletişimleri kapatır"
                trailing={
                  <SettingsSwitch
                    active={airplaneMode}
                    onClick={() => setAirplaneMode(!airplaneMode)}
                    label="Uçak modu"
                  />
                }
              />
            </GroupCard>
            {isOnline && (
              <GroupCard title={`${WIFI_SSID} özellikleri`}>
                <div className="settings-about-rows">
                  {(
                    [
                      ["IPv4 adresi", NETWORK_INFO.ipv4],
                      ["Alt ağ maskesi", NETWORK_INFO.subnet],
                      ["Ağ geçidi", NETWORK_INFO.gateway],
                      ["DNS sunucusu", NETWORK_INFO.dns],
                    ] as const
                  ).map(([label, value]) => (
                    <div className="settings-kv" key={label}>
                      <span>{label}</span>
                      <span>{value}</span>
                    </div>
                  ))}
                </div>
              </GroupCard>
            )}
          </div>
        )}

        {/* PERSONALIZATION */}
        {activeTab === "personalization" && (
          <div className="settings-tab-view animate-fade-in" key={nav.sub ?? "root"}>
            <h1 className="settings-title settings-breadcrumb">
              {nav.sub ? (
                <>
                  <button type="button" onClick={() => goTo("personalization")}>
                    Kişiselleştirme
                  </button>
                  <ChevronRight size={20} />
                  <span>{nav.sub === "background" ? "Arka plan" : "Renkler"}</span>
                </>
              ) : (
                "Kişiselleştirme"
              )}
            </h1>

            {nav.sub !== "colors" && (
              <div className="personalize-hero">
                <WallpaperSwatch wallpaper={wallpaper} className="personalize-preview">
                  <span className={`personalize-preview-window ${theme}`}>
                    <span className="ppw-bar" />
                    <span className="ppw-accent" />
                  </span>
                  <span className={`personalize-preview-taskbar ${theme}`} />
                </WallpaperSwatch>
                {nav.sub === null && (
                  <div className="personalize-themes">
                    <span className="personalize-themes-title">Uygulamak için bir tema seçin</span>
                    <div className="personalize-theme-grid">
                      {THEMES.map((item) => {
                        const active =
                          item.wallpaper === wallpaper && item.mode === theme && item.accent === accentColor;
                        return (
                          <button
                            type="button"
                            key={item.name}
                            title={item.name}
                            aria-label={`${item.name} temasını uygula`}
                            aria-pressed={active}
                            className={`personalize-theme${active ? " active" : ""}`}
                            onClick={() => {
                              setWallpaper(item.wallpaper);
                              setTheme(item.mode);
                              pickAccent(item.accent);
                            }}
                          >
                            <WallpaperSwatch wallpaper={item.wallpaper}>
                              <span className={`personalize-theme-chip ${item.mode}`}>
                                <span style={{ background: item.accent }} />
                              </span>
                            </WallpaperSwatch>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {nav.sub === null && (
              <GroupCard>
                <SettingsRow
                  icon={<Image size={20} />}
                  title="Arka plan"
                  desc="Resimler ve canlı duvar kağıdı"
                  onClick={() => goTo("personalization", "background")}
                />
                <SettingsRow
                  icon={<Paintbrush size={20} />}
                  title="Renkler"
                  desc="Vurgu rengi, açık ve koyu mod"
                  onClick={() => goTo("personalization", "colors")}
                />
                <SettingsRow
                  icon={<Lock size={20} />}
                  title="Kilit ekranı"
                  desc="Masaüstü arka planınızı kullanır"
                />
                <SettingsRow
                  icon={<StartGlyph size={20} />}
                  title="Başlat"
                  desc="Sabitlenen uygulamalar ve son kullanılan öğeler"
                />
                <SettingsRow
                  icon={<TaskbarGlyph size={20} />}
                  title="Görev çubuğu"
                  desc="Simgeler ortalanır; uygulamaları sağ tıklayarak sabitleyebilirsiniz"
                />
              </GroupCard>
            )}

            {nav.sub === "background" && (
              <GroupCard>
                <SettingsRow
                  icon={<Image size={20} />}
                  title="Arka planınızı kişiselleştirin"
                  desc="Seçtiğiniz resim tüm masaüstlerinde kullanılır"
                  trailing={<span className="settings-row-value">{wallpaperName(wallpaper)}</span>}
                />
                <div className="settings-row-extra">
                  <span className="settings-row-desc">Bir resim seçin</span>
                  <div className="wallpapers-grid">
                    {WALLPAPERS.map((wallUrl) => {
                      const live = isLiveWallpaper(wallUrl);
                      return (
                        <button
                          type="button"
                          key={wallUrl}
                          className={`wallpaper-thumb${live ? " wallpaper-thumb--live" : ""}${wallpaper === wallUrl ? " active" : ""}`}
                          style={live ? undefined : { backgroundImage: `url(${wallUrl})` }}
                          onClick={() => setWallpaper(wallUrl)}
                          aria-label={wallpaperName(wallUrl)}
                          title={wallpaperName(wallUrl)}
                          aria-pressed={wallpaper === wallUrl}
                        >
                          {live && (
                            <>
                              <LiveWallpaper variant="thumb" />
                              <span className="wallpaper-live-label">Canlı</span>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </GroupCard>
            )}

            {nav.sub === "colors" && (
              <>
                <GroupCard>
                  <SettingsRow
                    icon={theme === "dark" ? <Moon size={20} /> : <Sun size={20} />}
                    title="Modunuzu seçin"
                    desc="Windows ve uygulamalarınızda görünen renkleri değiştirin"
                    trailing={
                      <select
                        className="settings-select"
                        value={theme}
                        onChange={(event) => setTheme(event.target.value as "light" | "dark")}
                        aria-label="Mod"
                      >
                        <option value="light">Açık</option>
                        <option value="dark">Koyu</option>
                      </select>
                    }
                  />
                </GroupCard>
                <GroupCard>
                  <SettingsRow
                    icon={<Paintbrush size={20} />}
                    title="Vurgu rengi"
                    trailing={<span className="settings-accent-current" style={{ background: accentColor }} />}
                  />
                  <div className="settings-row-extra">
                    <span className="settings-row-desc">Son kullanılan renkler</span>
                    <div className="accent-swatches">
                      {recentAccents.map((color) => (
                        <button
                          type="button"
                          key={`recent-${color}`}
                          className={`accent-swatch${color === accentColor ? " active" : ""}`}
                          style={{ background: color }}
                          onClick={() => pickAccent(color)}
                          aria-label={`Vurgu rengi ${color}`}
                          aria-pressed={color === accentColor}
                        >
                          {color === accentColor && <Checkmark size={14} />}
                        </button>
                      ))}
                    </div>
                    <span className="settings-row-desc">Windows renkleri</span>
                    <div className="accent-swatches accent-swatches--grid">
                      {ACCENT_SWATCHES.map((color) => (
                        <button
                          type="button"
                          key={color}
                          className={`accent-swatch${color === accentColor ? " active" : ""}`}
                          style={{ background: color }}
                          onClick={() => pickAccent(color)}
                          aria-label={`Vurgu rengi ${color}`}
                          aria-pressed={color === accentColor}
                        >
                          {color === accentColor && <Checkmark size={14} />}
                        </button>
                      ))}
                    </div>
                  </div>
                </GroupCard>
              </>
            )}
          </div>
        )}

        {/* APPS */}
        {activeTab === "apps" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Uygulamalar</h1>
            <GroupCard title={`Yüklü uygulamalar (${installedApps.length})`}>
              {installedApps.map((app) => {
                const storeApp = STORE_APPS.find((item) => item.id === app.id);
                return (
                  <SettingsRow
                    key={app.id}
                    icon={<AppWindowIcon appId={app.id} size={20} />}
                    title={app.title}
                    desc={storeApp?.author ?? "Yerleşik uygulama"}
                    trailing={
                      storeApp && (
                        <button
                          type="button"
                          className="settings-button"
                          onClick={() => void uninstall(app.id, app.title)}
                          aria-label={`${app.title} uygulamasını kaldır`}
                        >
                          Kaldır
                        </button>
                      )
                    }
                  />
                );
              })}
            </GroupCard>
          </div>
        )}

        {/* ACCOUNTS */}
        {activeTab === "accounts" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Hesaplar</h1>
            <div className="settings-hero-card settings-hero-compact">
              <div className="settings-hero-copy settings-account-hero">
                <img
                  src={OS_USER.avatarUrl}
                  alt=""
                  className="settings-account-avatar"
                />
                <div>
                  <h2 className="settings-hero-title">{OS_USER.displayName}</h2>
                  <p className="settings-hero-sub">{OS_USER.email}</p>
                  <p className="settings-hero-meta">{OS_USER.accountRole}</p>
                </div>
              </div>
            </div>
            <GroupCard>
              <SettingsRow
                title="Ayarların saklandığı yer"
                desc="Dosyalarınız ve tercihleriniz yalnızca bu tarayıcıda tutulur"
              />
            </GroupCard>
          </div>
        )}

        {/* TIME */}
        {activeTab === "time" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Zaman ve dil</h1>
            <GroupCard>
              <SettingsRow
                title="Tarih ve saat"
                desc="Bilgisayarınızın saatini kullanır"
                trailing={
                  <span className="settings-row-value">
                    {new Date(now).toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short" })}
                  </span>
                }
              />
              <SettingsRow
                title="Bölgesel biçim"
                desc="Türkçe (Türkiye)"
              />
              <SettingsRow
                title="Saat dilimi"
                desc={timeZoneLabel(now)}
              />
            </GroupCard>
          </div>
        )}

        {/* ACCESSIBILITY */}
        {activeTab === "accessibility" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Erişilebilirlik</h1>
            <GroupCard title="Görme">
              <SettingsRow
                title="Ekran Okuyucusu"
                desc={
                  canNarrate()
                    ? "Klavyeyle gezinirken seçilen düğmeyi veya alanı sesli okur"
                    : "Bu tarayıcı sesli okumayı desteklemiyor"
                }
                trailing={
                  canNarrate() && (
                    <SettingsSwitch
                      active={preferences.narrator}
                      onClick={() => setPreference("narrator", !preferences.narrator)}
                      label="Ekran Okuyucusu"
                    />
                  )
                }
              />
            </GroupCard>
          </div>
        )}

        {/* PRIVACY */}
        {activeTab === "privacy" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Gizlilik ve güvenlik</h1>
            <GroupCard title="Uygulama izinleri">
              <SettingsRow
                title="Konum"
                desc="Hava durumu bulunduğunuz şehri gösterir"
                trailing={
                  <SettingsSwitch
                    active={preferences.locationServices}
                    onClick={() => setPreference("locationServices", !preferences.locationServices)}
                    label="Konum"
                  />
                }
              />
              <SettingsRow
                title="Kamera"
                desc="Uygulamaların kamera erişimi"
                trailing={
                  <SettingsSwitch
                    active={preferences.cameraAccess}
                    onClick={() => setPreference("cameraAccess", !preferences.cameraAccess)}
                    label="Kamera"
                  />
                }
              />
              <SettingsRow
                title="Mikrofon"
                desc="Mikrofon kullanan yüklü uygulama yok"
              />
            </GroupCard>
          </div>
        )}

        {/* UPDATE */}
        {activeTab === "update" && (
          <div className="settings-tab-view animate-fade-in">
            <h1 className="settings-title">Windows Update</h1>
            <div className="settings-hero-card settings-hero-compact">
              <div className="settings-hero-copy">
                <h2 className="settings-hero-title" role="status">
                  {updateHeader}
                </h2>
                <p className="settings-hero-sub">
                  {updateFailed && !isCheckingUpdate
                    ? "İnternete bağlı değilsiniz. Bağlantınızı denetleyip yeniden deneyin."
                    : lastCheck}
                </p>
                <button
                  type="button"
                  className="settings-hero-cta"
                  onClick={() => setIsCheckingUpdate(true)}
                  disabled={isCheckingUpdate}
                >
                  {isCheckingUpdate
                    ? "Denetleniyor…"
                    : "Güncelleştirmeleri denetle"}
                </button>
              </div>
              <div className="settings-hero-device" aria-hidden>
                <RefreshCw
                  size={56}
                  strokeWidth={1.25}
                  className={isCheckingUpdate ? "spin" : ""}
                />
              </div>
            </div>
            <GroupCard>
              <SettingsRow
                title="Otomatik güncelleştirmeler"
                desc="Güvenlik düzeltmelerini otomatik alın"
                trailing={
                  <SettingsSwitch
                    active={preferences.autoUpdate}
                    onClick={() => setPreference("autoUpdate", !preferences.autoUpdate)}
                    label="Otomatik güncelleştirme"
                  />
                }
              />
            </GroupCard>
          </div>
        )}
      </main>
    </div>
  );
};

export default SettingsApp;