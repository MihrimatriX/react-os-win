/** Turkish number formats, one style for the whole Task Manager. */
export const formatNumber = (value: number, digits = 1): string =>
  value.toLocaleString("tr-TR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const formatPercent = (value: number, digits = 0): string =>
  `%${formatNumber(value, digits)}`;

/** "250 Kbps", "1,3 Mbps" */
export const formatNetRate = (kbps: number): string =>
  kbps >= 1000 ? `${formatNumber(kbps / 1000)} Mbps` : `${Math.round(kbps)} Kbps`;

/** Windows' "gün:saat:dakika:saniye" */
export const formatUptime = (ms: number): string => {
  const seconds = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  return `${days}:${pad(hours)}:${pad(minutes)}:${pad(seconds % 60)}`;
};

/** Stable process id for a window; other windows closing must not change it. */
export const processId = (windowId: string): number => {
  let hash = 0;
  for (const char of windowId) hash = (hash * 31 + char.charCodeAt(0)) % 7000;
  return 2000 + hash * 4;
};
