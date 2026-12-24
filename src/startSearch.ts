import { APP_CATALOG, type AppDefinition } from "./appCatalog";
import { foldForSearch, matchesSearch } from "./turkish";

/** Extra words people type for an app besides its title. */
const APP_KEYWORDS: Record<string, string> = {
  explorer: "klasör dosyalar bu bilgisayar explorer",
  edge: "tarayıcı internet web browser",
  notepad: "notepad metin txt",
  calculator: "calculator",
  cmd: "komut istemi cmd powershell konsol",
  settings: "settings denetim masası",
  paint: "resim çizim boya",
  vscode: "kod editör code",
  minesweeper: "minesweeper oyun",
  camera: "camera fotoğraf",
  imageviewer: "resim galeri photos",
  store: "mağaza uygulama indir",
  copilot: "yapay zeka asistan",
  taskmgr: "task manager cpu bellek performans",
  weather: "weather sıcaklık yağmur",
  bios: "uefi anakart",
  fdm: "indirme yöneticisi",
  torrent: "indirme",
  projects: "github portfolyo",
};

export interface SettingsEntry {
  title: string;
  /** params.tab understood by the Settings app. */
  tab: string;
  keywords: string;
}

export const SETTINGS_ENTRIES: SettingsEntry[] = [
  { title: "Ekran", tab: "display", keywords: "parlaklık gece ışığı görüntü" },
  { title: "Ses", tab: "sound", keywords: "ses düzeyi hoparlör sessiz" },
  { title: "Sistem", tab: "system", keywords: "hakkında işlemci ram depolama bilgisayar" },
  { title: "Bluetooth ve cihazlar", tab: "devices", keywords: "fare yazıcı" },
  { title: "Ağ ve İnternet", tab: "network", keywords: "wifi kablosuz uçak modu ip" },
  { title: "Kişiselleştirme", tab: "personalization", keywords: "tema duvar kağıdı arka plan renk koyu açık" },
  { title: "Yüklü uygulamalar", tab: "apps", keywords: "kaldır program" },
  { title: "Hesaplar", tab: "accounts", keywords: "kullanıcı oturum" },
  { title: "Zaman ve dil", tab: "time", keywords: "tarih saat bölge klavye" },
  { title: "Erişilebilirlik", tab: "accessibility", keywords: "ekran okuyucu animasyon" },
  { title: "Gizlilik ve güvenlik", tab: "privacy", keywords: "kamera mikrofon konum izin" },
  { title: "Windows Update", tab: "update", keywords: "güncelleştirme güncelleme" },
];

/** Titles that start with the query come before other matches. */
const byRelevance = <T>(items: T[], query: string, title: (item: T) => string): T[] => {
  const folded = foldForSearch(query.trim());
  const rank = (item: T) => {
    const name = foldForSearch(title(item));
    if (name.startsWith(folded)) return 0;
    return name.split(/\s+/).some((word) => word.startsWith(folded)) ? 1 : name.includes(folded) ? 2 : 3;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
};

export const searchApps = (query: string, apps: AppDefinition[] = APP_CATALOG): AppDefinition[] =>
  byRelevance(
    apps.filter((app) => matchesSearch(query, app.title, APP_KEYWORDS[app.id])),
    query,
    (app) => app.title,
  );

export const searchSettings = (query: string): SettingsEntry[] =>
  byRelevance(
    SETTINGS_ENTRIES.filter((entry) => matchesSearch(query, entry.title, entry.keywords)),
    query,
    (entry) => entry.title,
  );
