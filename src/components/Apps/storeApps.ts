/** Apps the Microsoft Store installs and removes; everything else is built in. */
export interface StoreAppItem {
  id: string;
  name: string;
  category: "Verimlilik" | "Oyunlar" | "Geliştirici" | "Sistem" | "Yapay Zeka";
  description: string;
  rating: number;
  author: string;
}

export const STORE_APPS: readonly StoreAppItem[] = [
  {
    id: "paint",
    name: "MS Paint",
    category: "Verimlilik",
    description: "Çizim yapın, boyayın ve resimleri düzenleyin. Yaratıcılığınızı konuşturun.",
    rating: 4.5,
    author: "Microsoft Corporation",
  },
  {
    id: "vscode",
    name: "Visual Studio Code",
    category: "Geliştirici",
    description: "HTML, CSS ve JavaScript için canlı önizlemeli kod düzenleyici.",
    rating: 4.9,
    author: "Microsoft Corporation",
  },
  {
    id: "minesweeper",
    name: "Mayın Tarlası",
    category: "Oyunlar",
    description: "Klasik mayın arama oyunu. Mantığınızı kullanın ve patlamayın.",
    rating: 4.7,
    author: "RetroGames Ltd",
  },
  {
    id: "camera",
    name: "Kamera",
    category: "Verimlilik",
    description: "Web kameranızla fotoğraf çekin ve Resimler klasörüne kaydedin.",
    rating: 4.2,
    author: "Microsoft Corporation",
  },
  {
    id: "imageviewer",
    name: "Fotoğraflar",
    category: "Verimlilik",
    description: "Resimlerinizi görüntüleyin ve masaüstü arka planı yapın.",
    rating: 4.4,
    author: "Microsoft Corporation",
  },
  {
    id: "copilot",
    name: "Windows Copilot",
    category: "Yapay Zeka",
    description: "Sistem komutlarını çalıştırabilen ve sorularınızı yanıtlayan yapay zeka asistanı.",
    rating: 4.8,
    author: "Microsoft Corporation",
  },
  {
    id: "taskmgr",
    name: "Görev Yöneticisi",
    category: "Sistem",
    description: "Çalışan uygulamaları, işlemci ve bellek kullanım grafiklerini izleyin.",
    rating: 4.6,
    author: "Microsoft Corporation",
  },
  {
    id: "weather",
    name: "Hava Durumu",
    category: "Sistem",
    description: "Şehirlere göre güncel hava durumu ve 5 günlük tahmin.",
    rating: 4.3,
    author: "MeteoWeb Inc",
  },
  {
    id: "fdm",
    name: "Free Download Manager",
    category: "Verimlilik",
    description: "Hızlı indirme yöneticisi. Çoklu bağlantı ve zamanlama desteği.",
    rating: 4.4,
    author: "FreeDownloadManager.ORG",
  },
  {
    id: "torrent",
    name: "qBittorrent",
    category: "Verimlilik",
    description: "Açık kaynak torrent istemcisi. DHT, magnet ve RSS desteği.",
    rating: 4.7,
    author: "The qBittorrent project",
  },
];
