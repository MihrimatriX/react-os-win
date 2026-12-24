# react-os-win

Tarayıcıda çalışan, **Windows 11 masaüstünü** uçtan uca simüle eden tam ekran web uygulaması. MSI BIOS POST ekranından başlayarak kilit ekranı, masaüstü, pencere yönetimi, görev çubuğu ve onlarca yerleşik uygulama sunar.

[![React](https://img.shields.io/badge/React-19-61dafb)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646cff)](https://vitejs.dev/)

---

## Ekran Görüntüleri

### Açılış ve Giriş

| MSI BIOS POST | Kilit ekranı |
|:---:|:---:|
| <img src="docs/screenshots/bios.webp" alt="MSI BIOS POST" width="420" /> | <img src="docs/screenshots/login.webp" alt="Kilit ekranı" width="420" /> |

| Oturum açma paneli |
|:---:|
| <img src="docs/screenshots/login-panel.webp" alt="Oturum açma paneli" width="420" /> |

### Masaüstü ve Start Menü

| Masaüstü | Start menü |
|:---:|:---:|
| <img src="docs/screenshots/desktop.webp" alt="Masaüstü" width="420" /> | <img src="docs/screenshots/start-menu.webp" alt="Start menü" width="420" /> |

### Uygulamalar

| Dosya Gezgini + Google Chrome |
|:---:|
| <img src="docs/screenshots/apps.webp" alt="Dosya Gezgini ve Chrome" width="640" /> |

---

## Yerel Kurulum

```bash
npm install
npm run dev
# http://localhost:5173/
```

---
## Öne Çıkanlar

- **Tam boot deneyimi** — MSI Click BIOS 5 POST → Windows yükleme → kilit/giriş ekranı
- **Fluent / glassmorphism** — açık ve koyu tema, bulanık paneller, Windows 11 tarzı pencere kontrolleri
- **Sanal dosya sistemi (VFS)** — masaüstü, belgeler, indirilenler; `localStorage` ile kalıcı
- **Google Chrome simülasyonu** — sekmeler, geçmiş, yer işaretleri; gerçek siteleri çerçevede açar, buna izin vermeyen siteler için gerçek tarayıcıda açma düğmesi sunar. Kodda `appId: "edge"` (tarihsel kimlik)
- **19 uygulama** — Dosya Gezgini, Not Defteri, Ayarlar, Terminal, VS Code, Paint, Görev Yöneticisi, Mağaza, Copilot ve daha fazlası
- **Çalışan ayarlar** — vurgu rengi, gece ışığı, uçak modu, konum ve kamera izni, ekran okuyucusu, BIOS ayarları
- **Klavye kısayolları** — `Win`, `Win+E`, `Win+Tab`, `Alt+Tab`, Gezgin'de `F2` / `Ctrl+C` / `Ctrl+V`, BIOS'ta `DEL`

---

## Teknoloji

| Alan | Detay |
|------|-------|
| Framework | React 19 |
| Dil | TypeScript 7 (derleme) + TypeScript 6 API (ESLint) |
| Derleyici | Vite 8 |
| İkonlar | `@fluentui/react-icons` + yerel `public/icons/` (Fluent / Icons8 / marka SVG) |
| Durum | React Context (`SystemContext`, `FSContext`, `WindowContext`) |
| Kalıcılık | `localStorage` |
| Tasarım | Fluent / Windows 11 glassmorphism |

---

## Kurulum

Node.js 22.13+, 24 veya 26 gerekir (CI ve Docker 26 kullanır).

```bash
npm install
npm run dev      # Geliştirme sunucusu
npm run build    # Production derlemesi
npm run preview  # Derlenmiş sürümü önizleme
npm run lint     # ESLint kontrolü
npm run typecheck  # TypeScript 7 tip denetimi
npm test         # Vitest birim testleri (pencere reducer, VFS, masaüstü grid, Gezgin, …)
```

`typescript-eslint` henüz TypeScript 7'yi desteklemediği için `typescript` paketi `@typescript/typescript6` takma adıdır; derleme `@typescript/native` (TypeScript 7) ile yapılır. `npx tsc` TypeScript 6'yı çalıştırabilir, bu yüzden `npm run typecheck` kullanın.

---

## Boot & Giriş Akışı

1. **MSI BIOS POST** (~4,5 sn) — AMD EPYC 9965, 256 GB RAM, NVMe bilgileri; `DEL` ile BIOS kurulumu. BIOS'ta kaydedilen hızlı önyükleme, bellek hızı ve açılış şifresi sonraki açılışta geçerli olur
2. **Windows Yükleme** (~6,5 sn) — Windows 11 logosu ve spinner
3. **Kilit & Giriş** — büyük saat, Türkçe tarih; kısa süre sonra (veya tıklama/tuş ile) giriş paneline geçiş
4. **Oturum** — kullanıcı **Ahmet Faruk Uzunkaya** (`src/osUser.ts` / `OS_USER`); parola doğrulaması yok (herhangi bir parola kabul edilir)
5. **Kapatma** — Start menü → Bilgisayarı Kapat; kısa siyah ekran sonra ahmetfuzunkaya.com'a yönlendirir (Yeniden Başlat BIOS'a döner, Kilitle login'e)

---

## Masaüstü

- **Duvar kağıdı** — 1 canlı + 5 sabit seçenek (hepsi yerel) veya kendi fotoğrafınız; Ayarlar ya da sağ tık → Kişiselleştir
- **İkonlar** — sürükle-bırak (klasöre, Gezgin'e, Geri Dönüşüm Kutusu'na), 100×110 px grid'e hizalama, seçim dikdörtgeni ve klavye ile çoklu seçim
- **Sağ tık menüsü** — görünüm, yeni klasör/dosya, kes/kopyala/yapıştır, yeniden adlandır, sil, özellikler
- **Geri Dönüşüm Kutusu** — silinen öğeler özgün konumlarına geri yüklenebilir

Varsayılan kısayollar: yerleşik uygulamalar, bilinen klasörler ve proje siteleri.

---

## Pencere Yönetimi

| Özellik | Açıklama |
|---------|----------|
| Sürükleme | Başlık çubuğundan (maximize değilken) |
| Boyutlandırma | 8 yön; min 300×200 px |
| Kontroller | Minimize / Maximize / Kapat + Snap Layouts |
| Z-index | Tıklanan pencere öne gelir |
| Kalıcılık | Açık pencereler sayfa yenilense bile geri yüklenir |

---

## Görev Çubuğu

- **Sol** — Hava durumu ve pencere öğeleri (örnek veriler)
- **Orta** — Başlat, Arama, sabitlenmiş uygulamalar (alt çizgi vurgusu)
- **Sağ** — Gizli simgeler, Defender, Wi-Fi/Ses/Pil, saat/tarih → Quick Settings / Takvim panelleri

---

## Uygulamalar (özet)

| Uygulama | Öne çıkan özellik |
|----------|-------------------|
| **Dosya Gezgini** | Sekmeler, adres çubuğu, alt klasörlerde arama, çoklu seçim, sürükle-bırak, özellikler, ayrıntı bölmesi |
| **Google Chrome** (`appId: edge`) | Sekmeler, yer işaretleri, çevrimdışı sayfası, site içi arama |
| **Not Defteri** | Sekmeler, bul/değiştir, farklı kaydet, kaydedilmemiş değişiklik uyarısı |
| **Ayarlar** | 10 sayfa — ekran, ses, ağ, kişiselleştirme, uygulama kaldırma, gizlilik, Windows Update simülasyonu |
| **Terminal** | Sekmeler; `help`, `dir`, `cd`, `mkdir`, `del`, `type`, `neofetch`, `theme` komutları |
| **VS Code** | HTML/CSS/JS düzenleme, canlı önizleme, dosyalarda arama |
| **Paint** | Fırça, silgi, dolgu, şekiller, 40 adım geri alma, Resimler klasörüne kaydetme |
| **Görev Yöneticisi** | Açık pencereler gerçek, donanım değerleri simülasyon |
| **Kamera, Fotoğraflar** | Web kamerasıyla çekim, galeri, duvar kağıdı yapma |
| **Hesap Makinesi, Mayın Tarlası, Hava Durumu, Mağaza, Copilot, FDM, qBittorrent, MSI BIOS, Projelerim** | İndirmeler, hava durumu ve piyasa verileri örnektir |

---

## Sanal Dosya Sistemi

```
root/
  C:/
    Users/
      AhmetFarukUzunkaya/   # OS_USER.folderName
        Desktop/
        Documents/
        Downloads/
        Pictures/
```

Düğüm tipleri: `file`, `dir`, `app`, `shortcut` — tüm yapı `win11_vfs` anahtarıyla `localStorage`'da saklanır.

---

## Klavye Kısayolları

| Tuş | Bağlam | Eylem |
|-----|--------|-------|
| `DEL` | BIOS POST | BIOS kurulum ekranı |
| Herhangi bir tuş | Kilit ekranı | Giriş paneline geç |
| `Enter` | Giriş / Terminal / Tarayıcı | Oturum aç / komut / URL |
| `Win` | Masaüstü | Start menü aç/kapat |
| `Win+D` | Masaüstü | Masaüstünü göster / pencereleri geri getir |
| `Win+E` / `Win+I` | Masaüstü | Dosya Gezgini / Ayarlar |
| `Win+L` | Masaüstü | Kilitle |
| `Win+Tab` / `Alt+Tab` | Masaüstü | Görev görünümü / pencere değiştirici |
| `Win+Ok` | Masaüstü | Pencereyi yasla, büyüt, küçült |
| `Win+Ctrl+D` / `Win+Ctrl+←→` | Masaüstü | Yeni sanal masaüstü / masaüstü değiştir |
| `Ctrl+Shift+Esc` | Masaüstü | Görev Yöneticisi |
| `Alt+F4` | Masaüstü | Aktif pencereyi kapat |
| `F2`, `Delete`, `Ctrl+A/C/X/V`, `Alt+Enter` | Masaüstü, Gezgin | Yeniden adlandır, sil, tümünü seç, kopyala, kes, yapıştır, özellikler |

İşletim sisteminiz veya tarayıcınız bu kısayolların bir kısmını sayfaya ulaşmadan yakalayabilir.

---

## localStorage Anahtarları

| Anahtar | İçerik |
|---------|--------|
| `win11_theme` | `light` / `dark` |
| `win11_accent` | Vurgu rengi |
| `win11_wallpaper` | Duvar kağıdı |
| `win11_preferences` | Gece ışığı, izinler, ekran okuyucusu, güncelleştirme |
| `win11_vfs`, `win11_vfs_version` | Sanal dosya sistemi JSON'u ve sürümü |
| `win11_windows`, `win11_active_window_id` | Açık pencereler ve etkin olan |
| `win11_desktops` | Sanal masaüstleri |
| `win11_bios_settings` | BIOS kurulumunda kaydedilenler |
| `win11_chrome_bookmarks` | Chrome yer işaretleri |

Tam liste için kaynak koda bakın: `SystemContext`, `FSContext`, `WindowContext`.

---

## Proje Yapısı

```
src/
├── appRegistry.tsx    # appId → lazy component (AppHost)
├── appCatalog.ts      # Baslik/boyut/singleInstance
├── osUser.ts          # Simule kullanici (Ahmet Faruk Uzunkaya)
├── systemInfo.ts      # Donanim ve surum bilgileri (tek kaynak)
├── preferences.ts     # Kalici tercihler
├── dialogs.ts         # Onay, ad sorma ve kaydetme pencereleri
├── vfs/               # Saf VFS islemleri ve eski kayitlardan gecis
├── hooks/             # Dosya islemleri, ekran okuyucusu, mica
├── context/           # System, FS, Window state
├── components/
│   ├── Boot/          # BIOS, yükleme, giriş
│   ├── Desktop/       # Masaüstü, ikonlar, sağ tık
│   ├── Window/        # Pencere bileşeni
│   ├── Taskbar/       # Görev çubuğu, Start, paneller
│   ├── Apps/          # Tüm uygulamalar
│   └── Common/        # Win11Icons → public/icons/
├── App.tsx
└── main.tsx
```

---

## İkon kaynakları

Masaüstü / Start / görev çubuğu / başlık çubuğu ikonları public/icons/ altında yerel dosya olarak tutulur (AppWindowIcon → `<img src>`).

| Kaynak | Lisans / not | Kullanım |
|--------|--------------|----------|
| [microsoft/fluentui-system-icons](https://github.com/microsoft/fluentui-system-icons) | MIT | settings, camera, document (color SVG) |
| [Icons8 Fluency](https://icons8.com/icons/fluency) | [Icons8 license](https://icons8.com/license) — attribution | folder, explorer, notepad, calculator, terminal, paint, weather, copilot, minesweeper, FDM, BIOS, vb. |
| Wikimedia Commons | marka logoları | Chrome, VS Code, Microsoft Store, Google, YouTube, Gmail, Drive, Vikipedi |
| [simple-icons](https://simpleicons.org/) | CC0 | GitHub, .NET |
| Bu proje için çizilenler | — | Geri Dönüşüm Kutusu, metin dosyası, bilinen klasörler, gece havası |
| [Unsplash](https://unsplash.com/license) | Unsplash lisansı | `public/wallpapers/` içindeki dört duvar kağıdı |
| [qBittorrent](https://github.com/qbittorrent/qBittorrent) | kaynak repo ikonu | torrent.svg |

İndirme URL listesi: public/icons/SOURCES.json.
