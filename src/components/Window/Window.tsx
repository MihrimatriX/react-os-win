import React, { useRef, useState, useEffect } from "react";
import { TABBED_TITLEBAR_APPS, TitlebarSlotContext } from "./titlebarSlot";
import { createPortal } from "react-dom";
import {
  SNAP_LAYOUT_GROUPS,
  getWorkArea,
  snapBounds,
  useWindow,
} from "../../context/WindowContext";
import { requestSnapAssist } from "../../snapAssist";
import { useSystem } from "../../context/SystemContext";
import { confirmWindowClose } from "../../closeGuards";
import { taskbarHeight } from "../../taskbarMetrics";
import type {
  AppWindow,
  SnapLayout,
} from "../../context/WindowContext";
import {
  CaptionCloseGlyph,
  CaptionMaximizeGlyph,
  CaptionMinimizeGlyph,
  CaptionRestoreGlyph,
} from "../Common/Win11Icons";
import { AppWindowIcon } from "../Common/Win11Icons";
import "./window.css";

const SNAP_ZONE_LABELS: Record<SnapLayout, string> = {
  "left-half": "sol yarı",
  "right-half": "sağ yarı",
  "left-third": "sol üçte bir",
  "center-third": "orta üçte bir",
  "right-third": "sağ üçte bir",
  "left-twothird": "sol üçte iki",
  "right-twothird": "sağ üçte iki",
  "top-left": "sol üst çeyrek",
  "top-right": "sağ üst çeyrek",
  "bottom-left": "sol alt çeyrek",
  "bottom-right": "sağ alt çeyrek",
};

interface WindowProps {
  win: AppWindow;
  children: React.ReactNode;
  /** Lives on another virtual desktop: kept mounted but hidden. */
  offDesktop?: boolean;
}

export const Window: React.FC<WindowProps> = ({ win, children, offDesktop = false }) => {
  const hasCaptionTabs = TABBED_TITLEBAR_APPS.has(win.appId);
  const [titlebarSlot, setTitlebarSlot] = useState<HTMLDivElement | null>(null);
  const {
    activeWindowId,
    closeWindow,
    minimizeWindow,
    maximizeWindow,
    restoreWindow,
    focusWindow,
    updateWindowPosition,
    updateWindowSize,
    snapWindow,
  } = useWindow();
  const { closeSystemPanels, bootStage } = useSystem();

  const winRef = useRef<HTMLDivElement>(null);
  const isActive = activeWindowId === win.id;

  // Minimize / restore / close motion (Win11 shrinks toward the taskbar
  // button and fades). Phase is derived from prop changes during render and
  // cleared on animationend, so no timers are needed.
  type MotionPhase = "idle" | "minimizing" | "restoring" | "closing";
  const [phase, setPhase] = useState<MotionPhase>("idle");
  const [lastMinimized, setLastMinimized] = useState(win.isMinimized);
  // After the open animation, drop it so later animation swaps don't replay it.
  // Windows restored from the last session have no open animation to run.
  const [opened, setOpened] = useState(win.isMinimized || win.isMaximized);
  if (lastMinimized !== win.isMinimized) {
    setLastMinimized(win.isMinimized);
    setPhase(win.isMinimized ? "minimizing" : "restoring");
  }

  // Keyboard focus follows the active window, back to the control that had it.
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  // False on the lock screen, so unlocking hands the focus back.
  const shouldHoldFocus =
    isActive && !win.isMinimized && !offDesktop && bootStage === "desktop";
  useEffect(() => {
    const container = winRef.current;
    if (!shouldHoldFocus || !container) return;
    if (container.contains(document.activeElement)) return;
    const last = lastFocusedRef.current;
    const target = last?.isConnected && container.contains(last) ? last : container;
    target.focus({ preventScroll: true });
  }, [shouldHoldFocus]);

  const requestClose = async () => {
    if (await confirmWindowClose(win.id)) setPhase("closing");
  };

  // Snap Layouts state
  const [showSnapLayouts, setShowSnapLayouts] = useState(false);

  // Drag state
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{
    x: number;
    y: number;
    winX: number;
    winY: number;
    winW: number;
    /** Width to restore to once a maximized/snapped window is actually dragged. */
    restoreW: number | null;
  }>({ x: 0, y: 0, winX: 0, winY: 0, winW: 0, restoreW: null });
  const [snapPreview, setSnapPreview] = useState<
    SnapLayout | "maximize" | null
  >(null);
  const snapPreviewRef = useRef<SnapLayout | "maximize" | null>(null);

  // Resize state
  const [isResizing, setIsResizing] = useState(false);
  const [resizeDirection, setResizeDirection] = useState<string>("");
  const [resizeStart, setResizeStart] = useState({
    x: 0,
    y: 0,
    winX: 0,
    winY: 0,
    winW: 0,
    winH: 0,
  });

  // DRAG GLOBAL EFFECT
  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e: PointerEvent) => {
      const deltaX = e.clientX - dragStart.x;
      const deltaY = e.clientY - dragStart.y;

      if (dragStart.restoreW !== null) {
        if (Math.abs(deltaX) + Math.abs(deltaY) < 5) return;
        // Un-dock under the cursor, keeping the grab point proportional.
        const w = dragStart.restoreW;
        const ratio = Math.min(
          0.92,
          Math.max(0.08, dragStart.x / Math.max(1, window.innerWidth)),
        );
        const winX = Math.min(
          window.innerWidth - 120,
          Math.max(-w + 120, e.clientX - w * ratio),
        );
        restoreWindow(win.id, winX, 0);
        setDragStart({
          x: e.clientX,
          y: e.clientY,
          winX,
          winY: 0,
          winW: w,
          restoreW: null,
        });
        return;
      }

      const workHeight = Math.max(200, window.innerHeight - taskbarHeight());
      const visibleGrip = Math.min(120, dragStart.winW);
      const nextX = Math.min(
        window.innerWidth - visibleGrip,
        Math.max(-dragStart.winW + visibleGrip, dragStart.winX + deltaX),
      );
      const nextY = Math.min(
        workHeight - 36,
        Math.max(0, dragStart.winY + deltaY),
      );

      const edge = 10;
      const corner = 120; // Win11 corner hot zones snap to quarters
      const atLeft = e.clientX <= edge;
      const atRight = e.clientX >= window.innerWidth - edge;
      const nearTop = e.clientY <= corner;
      const nearBottom = e.clientY >= workHeight - corner;
      let zone: SnapLayout | "maximize" | null = null;
      if (atLeft && nearTop) zone = "top-left";
      else if (atLeft && nearBottom) zone = "bottom-left";
      else if (atRight && nearTop) zone = "top-right";
      else if (atRight && nearBottom) zone = "bottom-right";
      if (zone) {
        snapPreviewRef.current = zone;
        setSnapPreview(zone);
      } else if (e.clientY <= 8) {
        snapPreviewRef.current = "maximize";
        setSnapPreview("maximize");
      } else if (e.clientX <= 10) {
        snapPreviewRef.current = "left-half";
        setSnapPreview("left-half");
      } else if (e.clientX >= window.innerWidth - 10) {
        snapPreviewRef.current = "right-half";
        setSnapPreview("right-half");
      } else {
        snapPreviewRef.current = null;
        setSnapPreview(null);
      }

      updateWindowPosition(win.id, nextX, nextY);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      const preview = snapPreviewRef.current;
      if (preview === "maximize") maximizeWindow(win.id);
      else if (preview) snapWindow(win.id, preview);
      snapPreviewRef.current = null;
      setSnapPreview(null);
    };

    const handlePointerCancel = () => {
      setIsDragging(false);
      snapPreviewRef.current = null;
      setSnapPreview(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [
    isDragging,
    dragStart,
    maximizeWindow,
    restoreWindow,
    snapWindow,
    win.id,
    updateWindowPosition,
  ]);

  // RESIZE GLOBAL EFFECT
  useEffect(() => {
    if (!isResizing) return;

    const handlePointerMove = (e: PointerEvent) => {
      const deltaX = e.clientX - resizeStart.x;
      const deltaY = e.clientY - resizeStart.y;

      let newWidth = resizeStart.winW;
      let newHeight = resizeStart.winH;
      let newX = resizeStart.winX;
      let newY = resizeStart.winY;

      const workWidth = Math.max(280, window.innerWidth);
      const workHeight = Math.max(200, window.innerHeight - taskbarHeight());
      const minWidth = Math.min(280, workWidth);
      const minHeight = Math.min(200, workHeight);

      // Horizontal Resizing
      if (resizeDirection.includes("e")) {
        newWidth = Math.min(
          workWidth - resizeStart.winX,
          Math.max(minWidth, resizeStart.winW + deltaX),
        );
      } else if (resizeDirection.includes("w")) {
        const rightEdge = resizeStart.winX + resizeStart.winW;
        newX = Math.min(
          rightEdge - minWidth,
          Math.max(0, resizeStart.winX + deltaX),
        );
        newWidth = rightEdge - newX;
      }

      // Vertical Resizing
      if (resizeDirection.includes("s")) {
        newHeight = Math.min(
          workHeight - resizeStart.winY,
          Math.max(minHeight, resizeStart.winH + deltaY),
        );
      } else if (resizeDirection.includes("n")) {
        const bottomEdge = resizeStart.winY + resizeStart.winH;
        newY = Math.min(
          bottomEdge - minHeight,
          Math.max(0, resizeStart.winY + deltaY),
        );
        newHeight = bottomEdge - newY;
      }

      updateWindowSize(win.id, newWidth, newHeight, newX, newY);
    };

    const handlePointerUp = () => {
      setIsResizing(false);
      setResizeDirection("");
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [isResizing, resizeStart, resizeDirection, win.id, updateWindowSize]);

  // DRAG HANDLERS
  const handleTitlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return; // Left click only

    // Docked windows un-dock only once the pointer moves (see pointermove),
    // so a click or double-click on the caption leaves them in place.
    const docked = win.isMaximized || Boolean(win.snapLayout);
    setIsDragging(true);
    setDragStart({
      x: e.clientX,
      y: e.clientY,
      winX: win.x,
      winY: win.y,
      winW: win.width,
      restoreW: docked ? (win.restoreBounds?.width ?? win.width) : null,
    });
    focusWindow(win.id);
    e.stopPropagation();
  };

  // SNAP HANDLER
  const handleSnap = (type: SnapLayout, group?: SnapLayout[]) => {
    snapWindow(win.id, type);
    setShowSnapLayouts(false);
    if (group) {
      requestSnapAssist({
        zones: group.filter((zone) => zone !== type),
        placedIds: [win.id],
      });
    }
  };

  // RESIZE HANDLERS
  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    direction: string,
  ) => {
    if (win.isMaximized) return;
    if (e.button !== 0) return;

    setIsResizing(true);
    setResizeDirection(direction);
    setResizeStart({
      x: e.clientX,
      y: e.clientY,
      winX: win.x,
      winY: win.y,
      winW: win.width,
      winH: win.height,
    });
    focusWindow(win.id);
    e.stopPropagation();
  };

  // Maximize against the viewport (not desktop %). Absolute 100% inside
  // .desktop-area was shifting the box up ~21px (clipped top + gap above taskbar).
  const windowStyles: React.CSSProperties = win.isMaximized
    ? {
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "calc(100vh - var(--taskbar-height))",
        zIndex: win.zIndex,
        ["--win-x" as string]: "0px",
        ["--win-y" as string]: "0px",
        borderRadius: 0,
        animation: "none",
        transform: "none",
        opacity: 1,
      }
    : {
        position: "absolute",
        left: `${win.x}px`,
        top: `${win.y}px`,
        width: `${win.width}px`,
        height: `${win.height}px`,
        zIndex: win.zIndex,
        ["--win-x" as string]: `${win.x}px`,
        ["--win-y" as string]: `${win.y}px`,
      };

  const motionStyle: React.CSSProperties = (() => {
    if (offDesktop || (win.isMinimized && phase !== "minimizing")) {
      return { ...windowStyles, display: "none" };
    }
    if (phase === "closing") {
      return {
        ...windowStyles,
        animation: "winClose var(--duration-fast) var(--ease-accelerate) forwards",
        pointerEvents: "none",
      };
    }
    if (phase === "minimizing" || phase === "restoring") {
      // Vector from the window centre to its taskbar button.
      const box = win.isMaximized
        ? { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight - taskbarHeight() }
        : { x: win.x, y: win.y, w: win.width, h: win.height };
      const btn = document
        .querySelector<HTMLElement>(`.app-icon-btn[data-app-id="${win.appId}"]`)
        ?.getBoundingClientRect();
      const tx = btn ? btn.left + btn.width / 2 : window.innerWidth / 2;
      const ty = btn ? btn.top + btn.height / 2 : window.innerHeight;
      return {
        ...windowStyles,
        ["--min-dx" as string]: `${tx - (box.x + box.w / 2)}px`,
        ["--min-dy" as string]: `${ty - (box.y + box.h / 2)}px`,
        pointerEvents: "none",
        animation:
          phase === "minimizing"
            ? "winMinimize var(--duration-normal) var(--ease-accelerate) forwards"
            : "winRestore var(--duration-normal) var(--ease-decelerate)",
      };
    }
    return opened ? { ...windowStyles, animation: "none" } : windowStyles;
  })();

  return (
    <>
      {snapPreview &&
        createPortal(
          <div
            className="window-snap-preview"
            style={(() => {
              const area = getWorkArea();
              const b =
                snapPreview === "maximize"
                  ? { x: 0, y: 0, width: area.width, height: area.height }
                  : snapBounds(snapPreview, area);
              return { left: b.x + 8, top: b.y + 8, width: b.width - 16, height: b.height - 16 };
            })()}
            aria-hidden="true"
          >
            <AppWindowIcon appId={win.appId} size={48} />
          </div>,
          document.body,
        )}
      <div
      ref={winRef}
      data-window-id={win.id}
      tabIndex={-1}
      onFocusCapture={(e) => {
        if (e.target !== e.currentTarget) lastFocusedRef.current = e.target;
      }}
      className={`window-container ${isActive ? "active" : ""} ${
        win.isMaximized ? "maximized" : ""
      } ${win.isMinimized ? "minimized" : ""}`}
      style={motionStyle}
      onAnimationEnd={(e) => {
        if (e.target !== e.currentTarget) return;
        if (phase === "closing") closeWindow(win.id);
        else if (phase !== "idle") setPhase("idle");
        else if (!opened) setOpened(true);
      }}
      onMouseDown={(e) => {
        focusWindow(win.id);
        closeSystemPanels();
        // Moving or resizing a window leaves the caret where it was in it.
        const target = e.target as HTMLElement;
        if (
          target.closest(".resizer, .window-titlebar, .chrome-caption-drag, .wt-caption-drag") &&
          !target.closest("button, a, input, [role='tab']") &&
          e.currentTarget.contains(document.activeElement)
        ) {
          e.preventDefault();
        }
      }}
      onTouchStart={() => {
        focusWindow(win.id);
        closeSystemPanels();
      }}
      role="dialog"
      aria-label={`${win.title} penceresi`}
      aria-hidden={win.isMinimized || offDesktop}
    >
      {/* Resizer Handles (8 positions - only when not maximized) */}
      {!win.isMaximized && (
        <>
          <div
            className="resizer resizer-n"
            onPointerDown={(e) => handleResizePointerDown(e, "n")}
          />
          <div
            className="resizer resizer-s"
            onPointerDown={(e) => handleResizePointerDown(e, "s")}
          />
          <div
            className="resizer resizer-e"
            onPointerDown={(e) => handleResizePointerDown(e, "e")}
          />
          <div
            className="resizer resizer-w"
            onPointerDown={(e) => handleResizePointerDown(e, "w")}
          />
          <div
            className="resizer resizer-nw"
            onPointerDown={(e) => handleResizePointerDown(e, "nw")}
          />
          <div
            className="resizer resizer-ne"
            onPointerDown={(e) => handleResizePointerDown(e, "ne")}
          />
          <div
            className="resizer resizer-sw"
            onPointerDown={(e) => handleResizePointerDown(e, "sw")}
          />
          <div
            className="resizer resizer-se"
            onPointerDown={(e) => handleResizePointerDown(e, "se")}
          />
        </>
      )}

      {/* Chrome / Terminal own their caption; skip OS titlebar */}
      {win.appId !== "edge" && win.appId !== "cmd" && (
        <div
          className={`window-titlebar${hasCaptionTabs ? " has-tabs" : ""}`}
          onPointerDown={handleTitlePointerDown}
          onDoubleClick={() => maximizeWindow(win.id)}
        >
          {hasCaptionTabs ? (
            <div className="titlebar-tabs" ref={setTitlebarSlot} />
          ) : (
            <div className="titlebar-info">
              <span className="titlebar-app-icon">
                <AppWindowIcon appId={win.appId} size={16} />
              </span>
              <span className="titlebar-text">{win.title}</span>
            </div>
          )}

          <div
            className="titlebar-controls"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              className="ctrl-btn btn-min"
              onClick={() => minimizeWindow(win.id)}
              title="Küçült"
              aria-label={`${win.title} penceresini küçült`}
            >
              <CaptionMinimizeGlyph />
            </button>

            <div
              className="maximize-btn-wrapper"
              onMouseEnter={() => setShowSnapLayouts(true)}
              onMouseLeave={() => setShowSnapLayouts(false)}
            >
              <button
                className="ctrl-btn btn-max"
                onClick={() => maximizeWindow(win.id)}
                title={win.isMaximized ? "Önceki Boyut" : "Ekranı Kapla"}
                aria-label={
                  win.isMaximized
                    ? `${win.title} penceresini önceki boyutuna getir`
                    : `${win.title} penceresini ekranı kaplayacak şekilde büyüt`
                }
              >
                {win.isMaximized ? <CaptionRestoreGlyph /> : <CaptionMaximizeGlyph />}
              </button>

              {showSnapLayouts && !win.isMaximized && (
                <div
                  className="snap-layouts-dropdown"
                  role="menu"
                  aria-label="Ek düzenleri"
                >
                  {SNAP_LAYOUT_GROUPS.map((group) => (
                    <div key={group.join("|")} className="snap-layout">
                      {group.map((zone) => {
                        const z = snapBounds(zone, { width: 100, height: 100 });
                        return (
                          <button
                            type="button"
                            key={zone}
                            className="snap-zone"
                            style={{
                              left: `${z.x}%`,
                              top: `${z.y}%`,
                              width: `${z.width}%`,
                              height: `${z.height}%`,
                            }}
                            onClick={() => handleSnap(zone, group)}
                            aria-label={`Pencereyi yerleştir: ${SNAP_ZONE_LABELS[zone]}`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              className="ctrl-btn btn-close"
              onClick={() => void requestClose()}
              title="Kapat"
              aria-label={`${win.title} penceresini kapat`}
            >
              <CaptionCloseGlyph />
            </button>
          </div>
        </div>
      )}

      {/* App Content */}
      <div
        className={`window-content-area ${win.appId === "edge" || win.appId === "cmd" ? "chrome-hosted" : ""}`}
        onPointerDown={(e) => {
          if (win.appId !== "edge" && win.appId !== "cmd") return;
          const t = e.target as HTMLElement;
          if (
            t.closest(".chrome-caption-drag, .wt-caption-drag") &&
            !t.closest("button, a, input, .chrome-tab, .wt-tab, .wt-new-tab, .wt-tab-close, .wt-win-btn")
          ) {
            handleTitlePointerDown(e);
          }
        }}
        onDoubleClick={(e) => {
          if (win.appId !== "edge" && win.appId !== "cmd") return;
          const t = e.target as HTMLElement;
          if (
            t.closest(".chrome-caption-drag, .wt-caption-drag") &&
            !t.closest("button, a, input, .chrome-tab, .wt-tab, .wt-new-tab, .wt-tab-close, .wt-win-btn")
          ) {
            maximizeWindow(win.id);
          }
        }}
      >
        {/* Prevent iframe stealing mouse focus during drag/resize */}
        {(isDragging || isResizing) && <div className="iframe-shield" />}
        <TitlebarSlotContext.Provider value={titlebarSlot}>
          {children}
        </TitlebarSlotContext.Provider>
      </div>
      </div>
    </>
  );
};
export default Window;
