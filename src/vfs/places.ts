import { userPath } from "../osUser";

export const HOME = "Giriş";
export const THIS_PC = "Bu Bilgisayar";

export const samePath = (a: string[], b: string[]) =>
  a.length === b.length && a.every((segment, index) => segment === b[index]);

/** Folders pinned to quick access and shown under "Bu Bilgisayar". */
export const QUICK_ACCESS = ["Desktop", "Downloads", "Documents", "Pictures"].map((name) =>
  userPath(name),
);

/** Windows shows known folders and drives by their localized names. */
const PLACE_NAMES: { path: string[]; name: string }[] = [
  { path: [], name: HOME },
  { path: ["C:"], name: "Yerel Disk (C:)" },
  { path: ["C:", "Users"], name: "Kullanıcılar" },
  { path: userPath("Desktop"), name: "Masaüstü" },
  { path: userPath("Documents"), name: "Belgeler" },
  { path: userPath("Downloads"), name: "İndirilenler" },
  { path: userPath("Pictures"), name: "Resimler" },
];

/** Tab, window title and breadcrumb text for a location. */
export const locationTitle = (path: string[]): string =>
  PLACE_NAMES.find((place) => samePath(place.path, path))?.name ?? path[path.length - 1];
