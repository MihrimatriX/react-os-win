import { createContext, useContext } from "react";

/**
 * Apps with Windows 11 caption tabs (Notepad, File Explorer) portal their tab
 * strip into the window's title bar, so the OS caption buttons and Snap
 * Layouts keep working. The Window provides the slot element.
 */
export const TitlebarSlotContext = createContext<HTMLDivElement | null>(null);

export const useTitlebarSlot = () => useContext(TitlebarSlotContext);

export const TABBED_TITLEBAR_APPS: ReadonlySet<string> = new Set([
  "notepad",
  "explorer",
]);
