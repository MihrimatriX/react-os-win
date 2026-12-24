/** Shared wallpaper IDs — used by SystemContext, Desktop, Settings, Login. */

export const LIVE_WALLPAPER_ID = "live:bloom" as const;

/**
 * Photos shipped with the site (public/wallpapers, from Unsplash). Earlier
 * versions saved the Unsplash address, so each keeps its photo id.
 */
const PHOTOS = [
  { name: "Gece", file: "gece.webp", bytes: 33_656, photoId: "1620121692029-d088224ddc74" },
  { name: "Akış", file: "akis.webp", bytes: 45_048, photoId: "1618005182384-a83a8bd57fbe" },
  { name: "Dalgalar", file: "dalgalar.webp", bytes: 165_092, photoId: "1634017839464-5c339ebe3cb4" },
  { name: "Mermer", file: "mermer.webp", bytes: 208_924, photoId: "1604871000636-074fa5117945" },
].map(({ file, ...photo }) => ({
  ...photo,
  url: `${import.meta.env.BASE_URL}wallpapers/${file}`,
}));

export const BUNDLED_PHOTOS: readonly { name: string; url: string; bytes: number }[] = PHOTOS;

/** The shipped copy of a photo that was saved by its Unsplash address. */
export const toBundledPhoto = (url: string): string =>
  (url.startsWith("https://images.unsplash.com/") &&
    PHOTOS.find(({ photoId }) => url.includes(photoId))?.url) ||
  url;

export const STATIC_WALLPAPERS: readonly string[] = [
  `${import.meta.env.BASE_URL}wallpaper.png`,
  ...PHOTOS.map(({ url }) => url),
];

export const wallpaperName = (id: string): string =>
  isLiveWallpaper(id)
    ? "Canlı duvar kağıdı"
    : id === STATIC_WALLPAPERS[0]
      ? "MSI Dragon"
      : (PHOTOS.find(({ url }) => url === id)?.name ?? "Kendi resminiz");

/** Live first so it is the default for fresh installs and easy to pick in Settings. */
export const WALLPAPERS: readonly string[] = [
  LIVE_WALLPAPER_ID,
  ...STATIC_WALLPAPERS,
];

export function isLiveWallpaper(id: string | null | undefined): boolean {
  return typeof id === "string" && id.startsWith("live:");
}

export function resolveInitialWallpaper(saved: string | null): string {
  if (!saved) return LIVE_WALLPAPER_ID;
  if (WALLPAPERS.includes(saved)) return saved;
  // Unknown / legacy URL or a Camera/Paint photo — keep as custom static
  if (/^(https?:|\/|data:image\/)/.test(saved)) return toBundledPhoto(saved);
  return LIVE_WALLPAPER_ID;
}
