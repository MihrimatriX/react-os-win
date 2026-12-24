import { isAmount, isRecord, isText } from "./transfers";

export const FDM_STORAGE_KEY = "win11_fdm_downloads";

export type DownloadStatus = "downloading" | "completed" | "paused";

export interface DownloadItem {
  id: string;
  name: string;
  url: string;
  totalBytes: number;
  downloadedBytes: number;
  status: DownloadStatus;
  /** KB/s */
  speed: number;
  /** Epoch ms */
  addedAt: number;
}

/** Servers never tell the simulation a size, so every new file gets this one. */
const NEW_FILE_BYTES = 550 * 1024 * 1024;
const START_SPEED = 4500;

export const DEFAULT_DOWNLOADS: DownloadItem[] = [
  {
    id: "1",
    name: "ubuntu-24.04-desktop-amd64.iso",
    url: "https://releases.ubuntu.com/24.04/ubuntu-24.04-desktop-amd64.iso",
    totalBytes: 4423680000,
    downloadedBytes: 4423680000,
    status: "completed",
    speed: 0,
    addedAt: new Date(2026, 4, 26, 10, 30).getTime(),
  },
  {
    id: "2",
    name: "blender-4.1.1-windows-x64.msi",
    url: "https://download.blender.org/release/Blender4.1/blender-4.1.1-windows-x64.msi",
    totalBytes: 330301440,
    downloadedBytes: 330301440,
    status: "completed",
    speed: 0,
    addedAt: new Date(2026, 4, 26, 11, 15).getTime(),
  },
  {
    id: "3",
    name: "node-v20.13.1-x64.msi",
    url: "https://nodejs.org/dist/v20.13.1/node-v20.13.1-x64.msi",
    totalBytes: 31876710,
    downloadedBytes: 12750684,
    status: "paused",
    speed: 0,
    addedAt: new Date(2026, 4, 26, 12, 45).getTime(),
  },
];

const STATUSES: readonly unknown[] = ["downloading", "completed", "paused"];

/** A saved entry, or null when it is unusable. */
export const parseDownload = (value: unknown): DownloadItem | null => {
  if (!isRecord(value)) return null;
  const { id, name, url, totalBytes, downloadedBytes, status, speed, addedAt } = value;
  if (!isText(id) || !isText(name) || !isText(url)) return null;
  if (!isAmount(totalBytes) || totalBytes === 0 || !isAmount(downloadedBytes)) return null;
  if (!isAmount(speed) || !isAmount(addedAt) || !STATUSES.includes(status)) return null;
  const item = { id, name, url, totalBytes, addedAt };
  if (status === "completed" || downloadedBytes >= totalBytes) {
    return { ...item, downloadedBytes: totalBytes, status: "completed", speed: 0 };
  }
  if (status === "paused") return { ...item, downloadedBytes, status, speed: 0 };
  return { ...item, downloadedBytes, status: "downloading", speed: speed || START_SPEED };
};

/** Accepts addresses without a scheme too; null when it is no download link. */
export const parseDownloadUrl = (raw: string): URL | null => {
  const text = raw.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    const supported = ["http:", "https:", "ftp:"].includes(url.protocol);
    return supported && url.hostname.includes(".") ? url : null;
  } catch {
    return null;
  }
};

export const fileNameFromUrl = (url: URL): string => {
  const segment = url.pathname.split("/").filter(Boolean).pop();
  if (!segment) return url.hostname;
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

export const createDownload = (url: URL, now: number): DownloadItem => ({
  id: `dl_${now}`,
  name: fileNameFromUrl(url),
  url: url.href,
  totalBytes: NEW_FILE_BYTES,
  downloadedBytes: 0,
  status: "downloading",
  speed: START_SPEED,
  addedAt: now,
});

export const pauseDownload = (item: DownloadItem): DownloadItem =>
  item.status === "downloading" ? { ...item, status: "paused", speed: 0 } : item;

export const resumeDownload = (item: DownloadItem): DownloadItem =>
  item.status === "paused" ? { ...item, status: "downloading", speed: START_SPEED } : item;

/** One second of progress; `jitter` runs from -0.5 to 0.5. */
export const tickDownload = (item: DownloadItem, jitter: number): DownloadItem => {
  if (item.status !== "downloading") return item;
  const downloadedBytes = item.downloadedBytes + item.speed * 1024;
  if (downloadedBytes >= item.totalBytes) {
    return { ...item, downloadedBytes: item.totalBytes, status: "completed", speed: 0 };
  }
  return { ...item, downloadedBytes, speed: Math.round(START_SPEED + jitter * 500) };
};
