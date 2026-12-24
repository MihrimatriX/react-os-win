import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useWindow, type AppWindow } from "../../context/WindowContext";
import { AppWindowIcon, CaptionCloseGlyph } from "../Common/Win11Icons";
import WindowThumbnail from "./WindowThumbnail";
import "./alttab.css";

/** A quick Alt+Tab tap switches without flashing the overlay, as on Windows. */
const SHOW_DELAY_MS = 120;

interface SwitcherState {
  order: AppWindow[];
  index: number;
  visible: boolean;
}

/**
 * Windows 11 Alt+Tab: hold Alt, press Tab (Shift+Tab, arrows) to move through
 * the windows on the current desktop, release Alt to switch.
 */
export const AltTabSwitcher: React.FC = () => {
  const { windows, focusWindow, closeWindow } = useWindow();
  const [state, setState] = useState<SwitcherState | null>(null);
  const stateRef = useRef(state);
  const windowsRef = useRef(windows);
  const timerRef = useRef(0);

  useEffect(() => {
    stateRef.current = state;
    windowsRef.current = windows;
  });

  useEffect(() => {
    // Windows closed while the switcher is up drop out of the order.
    const openOrder = (current: SwitcherState) =>
      current.order.filter((item) => windowsRef.current.some((w) => w.id === item.id));

    const commit = (target?: AppWindow) => {
      window.clearTimeout(timerRef.current);
      const current = stateRef.current;
      const pick = target ?? (current ? openOrder(current)[current.index] : undefined);
      setState(null);
      if (pick) focusWindow(pick.id);
    };

    const move = (step: number) =>
      setState((prev) => {
        const count = prev ? openOrder(prev).length : 0;
        return prev && count > 0
          ? { ...prev, index: (prev.index + step + count) % count }
          : prev;
      });

    const onKeyDown = (event: KeyboardEvent) => {
      const open = stateRef.current !== null;
      if (event.key === "Tab" && event.altKey) {
        event.preventDefault();
        if (open) {
          move(event.shiftKey ? -1 : 1);
          return;
        }
        // Most recently used first; zIndex follows focus order.
        const order = [...windowsRef.current].sort((a, b) => b.zIndex - a.zIndex);
        if (order.length === 0) return;
        const first = order.length > 1 ? (event.shiftKey ? order.length - 1 : 1) : 0;
        setState({ order, index: first, visible: false });
        window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(
          () => setState((prev) => (prev ? { ...prev, visible: true } : prev)),
          SHOW_DELAY_MS,
        );
        return;
      }
      if (!open) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        move(event.key === "ArrowRight" ? 1 : -1);
      } else if (event.key === "Escape") {
        event.preventDefault();
        window.clearTimeout(timerRef.current);
        setState(null);
      } else if (event.key === "Enter") {
        event.preventDefault();
        commit();
      } else if (event.key === "Delete") {
        event.preventDefault();
        const current = stateRef.current;
        const target = current ? openOrder(current)[current.index] : undefined;
        if (!target) return;
        closeWindow(target.id);
        setState((prev) =>
          prev ? { ...prev, index: Math.max(0, Math.min(prev.index, openOrder(prev).length - 2)) } : prev,
        );
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Alt" && stateRef.current) commit();
    };

    // Losing focus mid-gesture (e.g. OS took Alt+Tab) must not leave it open.
    const onBlur = () => {
      window.clearTimeout(timerRef.current);
      setState(null);
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
      window.clearTimeout(timerRef.current);
    };
  }, [closeWindow, focusWindow]);

  // Drop windows that closed while the switcher was up.
  const order = state?.order.filter((item) => windows.some((w) => w.id === item.id)) ?? [];
  if (!state || !state.visible || order.length === 0) return null;
  const index = Math.min(state.index, order.length - 1);

  return createPortal(
    <div className="alttab-layer" onPointerDown={() => setState(null)}>
      <div
        className="alttab-panel"
        role="listbox"
        aria-label="Pencereler arasında geçiş"
        onPointerDown={(event) => event.stopPropagation()}
      >
        {order.map((win, i) => (
          <div
            key={win.id}
            role="option"
            aria-selected={i === index}
            className={`alttab-item ${i === index ? "selected" : ""}`}
            onPointerEnter={() => setState((prev) => (prev ? { ...prev, index: i } : prev))}
            onClick={() => {
              window.clearTimeout(timerRef.current);
              setState(null);
              focusWindow(win.id);
            }}
          >
            <div className="alttab-item-header">
              <AppWindowIcon appId={win.appId} size={16} />
              <span>{win.title}</span>
              <button
                type="button"
                className="alttab-item-close"
                aria-label={`${win.title} penceresini kapat`}
                onClick={(event) => {
                  event.stopPropagation();
                  closeWindow(win.id);
                }}
              >
                <CaptionCloseGlyph />
              </button>
            </div>
            <WindowThumbnail win={win} maxWidth={240} maxHeight={150} />
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
};

export default AltTabSwitcher;
