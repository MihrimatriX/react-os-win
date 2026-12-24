import { useSyncExternalStore } from "react";

/**
 * Settings that several apps read but that need no React provider of their own.
 * Kept in localStorage; every consumer updates when one changes.
 */
export interface Preferences {
  nightLight: boolean;
  /** Camera app shows its viewfinder only while this is on. */
  cameraAccess: boolean;
  /** Weather knows the city by itself only while this is on. */
  locationServices: boolean;
  autoUpdate: boolean;
  /** Reads the focused control aloud, see hooks/useNarrator. */
  narrator: boolean;
  /** When Windows Update last looked for updates (epoch ms). */
  lastUpdateCheck: number;
}

const KEY = "win11_preferences";

const defaults = (): Preferences => ({
  nightLight: false,
  cameraAccess: true,
  locationServices: true,
  autoUpdate: true,
  narrator: false,
  lastUpdateCheck: Date.now() - 42 * 60_000,
});

const read = (): Preferences => {
  const base = defaults();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!saved || typeof saved !== "object") return base;
    const entries = Object.entries(saved).filter(
      ([key, value]) => key in base && typeof value === typeof base[key as keyof Preferences],
    );
    return { ...base, ...Object.fromEntries(entries) };
  } catch {
    return base;
  }
};

let current = read();
const listeners = new Set<() => void>();

export const getPreferences = (): Preferences => current;

export const setPreference = <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
  if (current[key] === value) return;
  current = { ...current, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* storage unavailable: the choice lasts for this session */
  }
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const usePreferences = (): Preferences =>
  useSyncExternalStore(subscribe, getPreferences);

/** "Şimdi", "5 dk önce", "Bugün, 14:05", "Dün, 09:12" or a full date. */
export const relativeTime = (time: number, now = Date.now()): string => {
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "Şimdi";
  if (minutes < 60) return `${minutes} dk önce`;
  const date = new Date(time);
  const clock = date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  if (time >= midnight.getTime()) return `Bugün, ${clock}`;
  midnight.setDate(midnight.getDate() - 1);
  if (time >= midnight.getTime()) return `Dün, ${clock}`;
  return `${date.toLocaleDateString("tr-TR")}, ${clock}`;
};
