import { useEffect, useEffectEvent } from "react";
import { useWindow } from "../../context/WindowContext";

/**
 * Keyboard shortcuts of one app window. They work wherever the focus is in that
 * window, its frame included, but not while another window is active or
 * the user types elsewhere, such as in Start or a dialog.
 */
export const useWindowShortcuts = (winId: string, onKeyDown: (event: KeyboardEvent) => void) => {
  const { activeWindowId } = useWindow();
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (activeWindowId !== winId) return;
    const focused = document.activeElement;
    const isElsewhere =
      focused && focused !== document.body && !focused.closest(`[data-window-id="${winId}"]`);
    if (!isElsewhere) onKeyDown(event);
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handle(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
};
