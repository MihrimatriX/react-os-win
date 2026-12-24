/** Formatting, graph and storage helpers shared by the two download apps. Speeds are in KB/s. */

const oneDecimal = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });

export const formatSpeed = (kbps: number): string =>
  kbps >= 1024 ? `${oneDecimal.format(kbps / 1024)} MB/s` : `${Math.round(kbps)} KB/s`;

export const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${(unit >= 2 ? twoDecimals : oneDecimal).format(value)} ${units[unit]}`;
};

/** Whole percent, rounded down so that 100 only ever means finished. */
export const percentOf = (done: number, total: number): number =>
  total > 0 ? Math.min(100, Math.max(0, Math.floor((done / total) * 100))) : 0;

export const formatDuration = (seconds: number): string => {
  const total = Math.max(1, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours} sa ${minutes} dk`;
  if (minutes > 0) return `${minutes} dk ${total % 60} sn`;
  return `${total} sn`;
};

export const remainingTime = (done: number, total: number, kbps: number): string =>
  kbps > 0 ? formatDuration((total - done) / (kbps * 1024)) : "∞";

/** Samples shown in the speed graphs, one per second. */
export const GRAPH_SAMPLES = 60;

export const emptyHistory = (): number[] => Array<number>(GRAPH_SAMPLES).fill(0);

export const pushSample = (history: number[], sample: number): number[] => [
  ...history.slice(1),
  sample,
];

/** Polyline points for a 100×100 viewBox stretched over the graph box. */
export const graphPoints = (history: number[], max: number): string =>
  history
    .map((value, index) => {
      const x = (index / (history.length - 1)) * 100;
      const y = 98 - (value / max) * 92;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export const isText = (value: unknown): value is string =>
  typeof value === "string" && value !== "";

/** Reads a saved list and drops every entry `parse` rejects. */
export const readList = <T extends { id: string }>(
  key: string,
  parse: (value: unknown) => T | null,
  fallback: T[],
): T[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!Array.isArray(saved)) return fallback;
    const items = saved.map(parse).filter((item) => item !== null);
    return items.filter(
      (item, index) => items.findIndex((other) => other.id === item.id) === index,
    );
  } catch {
    return fallback;
  }
};

export const writeList = (key: string, items: unknown[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch (error) {
    console.error("Aktarım listesi kaydedilemedi", error);
  }
};
