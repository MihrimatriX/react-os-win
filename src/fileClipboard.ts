import { useSyncExternalStore } from "react";

/** Files cut or copied in any Explorer window or on the desktop. */
export interface FileClipboard {
  names: string[];
  sourcePath: string[];
  action: "cut" | "copy";
}

let current: FileClipboard | null = null;
const listeners = new Set<() => void>();

export const setFileClipboard = (next: FileClipboard | null) => {
  current = next;
  listeners.forEach((listener) => listener());
};

export const getFileClipboard = () => current;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useFileClipboard = () => useSyncExternalStore(subscribe, getFileClipboard);
