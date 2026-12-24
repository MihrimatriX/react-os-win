import { isAmount, isRecord, isText } from "./transfers";

export const TORRENT_STORAGE_KEY = "win11_torrents";

export type TorrentStatus = "downloading" | "seeding" | "paused";

export interface TorrentTracker {
  url: string;
  peers: number;
  /** Why the tracker does not answer, or "" while it works. */
  error: string;
}

export interface TorrentPeer {
  ip: string;
  client: string;
  progress: number;
  downSpeed: number;
  upSpeed: number;
  country: string;
}

export interface TorrentItem {
  id: string;
  name: string;
  /** 40 hex digits */
  hash: string;
  totalBytes: number;
  downloadedBytes: number;
  uploadedBytes: number;
  status: TorrentStatus;
  seedsConnected: number;
  seedsTotal: number;
  peersConnected: number;
  peersTotal: number;
  /** KB/s */
  downSpeed: number;
  /** KB/s */
  upSpeed: number;
  trackers: TorrentTracker[];
  peers: TorrentPeer[];
}

const OPENTRACKR = "udp://tracker.opentrackr.org:1337/announce";
const COPPERSURFER = "udp://tracker.coppersurfer.tk:6969/announce";

// Peer addresses come from the ranges reserved for documentation (RFC 5737).
export const DEFAULT_TORRENTS: TorrentItem[] = [
  {
    id: "1",
    name: "ubuntu-24.04-desktop-amd64.iso",
    hash: "B4D8E9F6C8A237416A34F5C029BD1C7F32E27B1A",
    totalBytes: 4423680000,
    downloadedBytes: 4423680000,
    uploadedBytes: 1546188800,
    status: "seeding",
    seedsConnected: 18,
    seedsTotal: 124,
    peersConnected: 8,
    peersTotal: 54,
    downSpeed: 0,
    upSpeed: 145,
    trackers: [
      { url: OPENTRACKR, peers: 178, error: "" },
      { url: COPPERSURFER, peers: 120, error: "" },
      {
        url: "udp://open.stealth.si:80/announce",
        peers: 0,
        error: "Bağlantı zaman aşımına uğradı",
      },
    ],
    peers: [
      { ip: "203.0.113.42", client: "qBittorrent/4.6.3", progress: 84.5, downSpeed: 0, upSpeed: 45, country: "TR" },
      { ip: "198.51.100.55", client: "uTorrent/3.5.5", progress: 99.2, downSpeed: 0, upSpeed: 80, country: "US" },
      { ip: "192.0.2.32", client: "Transmission/4.0.2", progress: 41.2, downSpeed: 0, upSpeed: 20, country: "DE" },
    ],
  },
  {
    id: "2",
    name: "debian-12.5.0-amd64-netinst.iso",
    hash: "C7CF12AA2190AF2C2D8C3E59B01CEF6D8A29DE2B",
    totalBytes: 658505728,
    downloadedBytes: 395103436,
    uploadedBytes: 42106880,
    status: "downloading",
    seedsConnected: 42,
    seedsTotal: 340,
    peersConnected: 68,
    peersTotal: 850,
    downSpeed: 8450,
    upSpeed: 210,
    trackers: [
      { url: OPENTRACKR, peers: 1190, error: "" },
      { url: COPPERSURFER, peers: 840, error: "" },
    ],
    peers: [
      { ip: "203.0.113.98", client: "qBittorrent/4.6.3", progress: 100, downSpeed: 2400, upSpeed: 10, country: "TR" },
      { ip: "198.51.100.233", client: "uTorrent/2.2.1", progress: 74.3, downSpeed: 4200, upSpeed: 50, country: "US" },
      { ip: "192.0.2.4", client: "Deluge/2.1.1", progress: 58.1, downSpeed: 1850, upSpeed: 150, country: "DE" },
    ],
  },
];

const isTracker = (value: unknown): value is TorrentTracker =>
  isRecord(value) &&
  isText(value.url) &&
  isAmount(value.peers) &&
  typeof value.error === "string";

const isPeer = (value: unknown): value is TorrentPeer =>
  isRecord(value) &&
  [value.ip, value.client, value.country].every(isText) &&
  [value.progress, value.downSpeed, value.upSpeed].every(isAmount);

const AMOUNTS = [
  "totalBytes",
  "downloadedBytes",
  "uploadedBytes",
  "seedsConnected",
  "seedsTotal",
  "peersConnected",
  "peersTotal",
  "downSpeed",
  "upSpeed",
];

/** A saved entry, or null when it is unusable. */
export const parseTorrent = (value: unknown): TorrentItem | null => {
  if (!isRecord(value) || !isText(value.id) || !isText(value.name)) return null;
  if (!isText(value.hash) || !/^[0-9A-F]{40}$/.test(value.hash)) return null;
  if (!AMOUNTS.every((key) => isAmount(value[key])) || value.totalBytes === 0) return null;
  if (!["downloading", "seeding", "paused"].includes(value.status as string)) return null;
  if (!Array.isArray(value.trackers) || !value.trackers.every(isTracker)) return null;
  if (!Array.isArray(value.peers) || !value.peers.every(isPeer)) return null;
  const item = value as unknown as TorrentItem;
  return { ...item, downloadedBytes: Math.min(item.downloadedBytes, item.totalBytes) };
};

export const isComplete = (item: TorrentItem) => item.downloadedBytes >= item.totalBytes;

/** Magnet links may carry the 20-byte hash as 32 base32 characters. */
const base32ToHex = (text: string): string => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...text.toUpperCase()]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  return (bits.match(/.{4}/g) ?? []).map((nibble) => parseInt(nibble, 2).toString(16)).join("");
};

/** Name and info hash of a magnet link; `hash` is "" for .torrent addresses. */
export const parseTorrentLink = (raw: string): { name: string; hash: string } | null => {
  const text = raw.trim();
  if (/^magnet:\?/i.test(text)) {
    const query = new URLSearchParams(text.slice(text.indexOf("?") + 1));
    const id = query
      .getAll("xt")
      .map((xt) => /^urn:btih:([0-9a-f]{40}|[a-z2-7]{32})$/i.exec(xt)?.[1])
      .find(Boolean);
    if (!id) return null;
    const hash = (id.length === 40 ? id : base32ToHex(id)).toUpperCase();
    return { name: query.get("dn")?.trim() || hash, hash };
  }
  try {
    const url = new URL(text);
    const file = url.pathname.split("/").pop() ?? "";
    if (!/^https?:$/.test(url.protocol) || !/.\.torrent$/i.test(file)) return null;
    let name = file;
    try {
      name = decodeURIComponent(file);
    } catch {
      /* malformed escape: keep the raw name */
    }
    return { name: name.replace(/\.torrent$/i, ""), hash: "" };
  } catch {
    return null;
  }
};

const randomHash = (): string =>
  [...crypto.getRandomValues(new Uint8Array(20))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

export const createTorrent = (name: string, hash: string, now: number): TorrentItem => ({
  id: `tr_${now}`,
  name,
  hash: hash || randomHash(),
  totalBytes: 1450000000,
  downloadedBytes: 0,
  uploadedBytes: 0,
  status: "downloading",
  seedsConnected: 25,
  seedsTotal: 180,
  peersConnected: 35,
  peersTotal: 420,
  downSpeed: 6400,
  upSpeed: 180,
  trackers: [
    { url: OPENTRACKR, peers: 840, error: "" },
    { url: COPPERSURFER, peers: 420, error: "" },
  ],
  peers: [
    { ip: "203.0.113.22", client: "qBittorrent/4.6.3", progress: 98.4, downSpeed: 3400, upSpeed: 12, country: "TR" },
    { ip: "198.51.100.155", client: "uTorrent/3.5.5", progress: 12.3, downSpeed: 1800, upSpeed: 40, country: "DE" },
  ],
});

export const toggleTorrent = (item: TorrentItem): TorrentItem => {
  if (item.status !== "paused") return { ...item, status: "paused", downSpeed: 0, upSpeed: 0 };
  return isComplete(item)
    ? { ...item, status: "seeding", upSpeed: 100 }
    : { ...item, status: "downloading", downSpeed: 5000, upSpeed: 100 };
};

/** One second of transfer; `jitter` returns values from -0.5 to 0.5. */
export const tickTorrent = (item: TorrentItem, jitter: () => number): TorrentItem => {
  if (item.status === "paused") return item;
  const uploadedBytes = item.uploadedBytes + item.upSpeed * 1024;
  if (item.status === "seeding") {
    return { ...item, uploadedBytes, upSpeed: Math.round(150 + jitter() * 20) };
  }

  const downloadedBytes = item.downloadedBytes + item.downSpeed * 1024;
  if (downloadedBytes >= item.totalBytes) {
    return {
      ...item,
      uploadedBytes,
      downloadedBytes: item.totalBytes,
      status: "seeding",
      downSpeed: 0,
      upSpeed: 180,
      peers: item.peers.map((peer) => ({ ...peer, downSpeed: 0 })),
    };
  }

  const downSpeed = Math.round(8200 + jitter() * 1000);
  return {
    ...item,
    uploadedBytes,
    downloadedBytes,
    downSpeed,
    upSpeed: Math.round(190 + jitter() * 50),
    peers: item.peers.map((peer) => ({
      ...peer,
      progress: Math.min(100, peer.progress + downSpeed / 80000),
      downSpeed: Math.max(0, Math.round(peer.downSpeed + jitter() * 100)),
    })),
  };
};

export const trackerHost = (url: string): string => {
  try {
    return new URL(url).hostname || url;
  } catch {
    return url;
  }
};
