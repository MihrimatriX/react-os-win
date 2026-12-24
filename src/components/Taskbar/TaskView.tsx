import React, { useEffect, useRef, useState } from "react";
import { Add } from "../Common/FluentIcons";
import { useSystem } from "../../context/SystemContext";
import { useWindow, type AppWindow } from "../../context/WindowContext";
import { AppWindowIcon, CaptionCloseGlyph } from "../Common/Win11Icons";
import WindowThumbnail from "../Window/WindowThumbnail";
import { isLiveWallpaper } from "../../wallpapers";
import "./taskview.css";

const DRAG_TYPE = "application/x-win11-window";

/** Thumbnail box shrinks as the number of windows grows, like Windows. */
const thumbBox = (count: number) => {
  if (count <= 2) return { w: 440, h: 300 };
  if (count <= 4) return { w: 340, h: 230 };
  if (count <= 8) return { w: 280, h: 180 };
  return { w: 220, h: 140 };
};

/**
 * Windows 11 Task View: full-screen overview of the current desktop's windows
 * with the virtual desktop strip along the bottom. Hovering a desktop previews
 * its windows; dragging a window onto a desktop moves it there.
 */
export const TaskView: React.FC = () => {
  const { isTaskViewOpen, setTaskViewOpen, wallpaper } = useSystem();
  const {
    allWindows,
    activeWindowId,
    focusWindow,
    closeWindow,
    desktops,
    currentDesktopId,
    addDesktop,
    removeDesktop,
    switchDesktop,
    renameDesktop,
    moveWindowToDesktop,
  } = useWindow();
  const rootRef = useRef<HTMLDivElement>(null);
  const [previewDesktopId, setPreviewDesktopId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  // While a window is dragged, hovering desktops must not swap the window
  // list: removing the drag source from the DOM cancels the drag.
  const [dragging, setDragging] = useState(false);

  // Esc and the taskbar close the view from outside, so start clean each time.
  const [wasOpen, setWasOpen] = useState(isTaskViewOpen);
  if (wasOpen !== isTaskViewOpen) {
    setWasOpen(isTaskViewOpen);
    setPreviewDesktopId(null);
    setRenamingId(null);
    setDropTargetId(null);
    setDragging(false);
  }

  useEffect(() => {
    if (!isTaskViewOpen) return;
    rootRef.current?.focus();
  }, [isTaskViewOpen]);

  if (!isTaskViewOpen) return null;

  const close = () => setTaskViewOpen(false);

  const shownDesktopId = previewDesktopId ?? currentDesktopId;
  const shownWindows = allWindows
    .filter((win) => win.desktopId === shownDesktopId)
    .sort((a, b) => b.zIndex - a.zIndex);
  const box = thumbBox(shownWindows.length);
  const wallpaperStyle: React.CSSProperties = isLiveWallpaper(wallpaper)
    ? {}
    : { backgroundImage: `url("${wallpaper}")` };

  const openWindow = (win: AppWindow) => {
    focusWindow(win.id);
    close();
  };

  return (
    <div
      ref={rootRef}
      className="task-view"
      role="dialog"
      aria-label="Görev görünümü"
      tabIndex={-1}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="task-view-windows"
        role="list"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        {shownWindows.length === 0 ? (
          <div className="task-view-empty">
            {previewDesktopId ? "Bu masaüstünde açık pencere yok" : "Açık pencere yok"}
          </div>
        ) : (
          shownWindows.map((win) => (
            <div
              key={`${shownDesktopId}:${win.id}`}
              role="listitem"
              className={`task-view-item ${
                win.id === activeWindowId && !previewDesktopId ? "active" : ""
              }`}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData(DRAG_TYPE, win.id);
                event.dataTransfer.effectAllowed = "move";
                setDragging(true);
              }}
              onDragEnd={() => {
                setDragging(false);
                setDropTargetId(null);
              }}
              onClick={() => openWindow(win)}
              onKeyDown={(event) => {
                // The close button inside handles its own keys.
                if (event.target !== event.currentTarget) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openWindow(win);
                }
              }}
              tabIndex={0}
              aria-label={`${win.title} penceresine geç`}
            >
              <div className="task-view-item-header">
                <AppWindowIcon appId={win.appId} size={16} />
                <span>{win.title}</span>
                <button
                  type="button"
                  className="task-view-item-close"
                  aria-label={`${win.title} penceresini kapat`}
                  onClick={(event) => {
                    event.stopPropagation();
                    closeWindow(win.id);
                  }}
                >
                  <CaptionCloseGlyph />
                </button>
              </div>
              <WindowThumbnail win={win} maxWidth={box.w} maxHeight={box.h} />
            </div>
          ))
        )}
      </div>

      <div
        className="task-view-desktops"
        role="list"
        aria-label="Masaüstleri"
        onPointerLeave={() => {
          if (!dragging) setPreviewDesktopId(null);
        }}
      >
        {desktops.map((desk) => (
          <div
            key={desk.id}
            role="listitem"
            className={`task-view-desk ${desk.id === currentDesktopId ? "current" : ""} ${
              dropTargetId === desk.id ? "drop-target" : ""
            }`}
            onPointerEnter={() => {
              if (!dragging) setPreviewDesktopId(desk.id);
            }}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
              event.preventDefault();
              setDropTargetId(desk.id);
            }}
            onDragLeave={() => setDropTargetId(null)}
            onDrop={(event) => {
              event.preventDefault();
              setDropTargetId(null);
              // The dragged card leaves the DOM on drop, so its dragend never fires.
              setDragging(false);
              const windowId = event.dataTransfer.getData(DRAG_TYPE);
              if (windowId) moveWindowToDesktop(windowId, desk.id);
            }}
          >
            <button
              type="button"
              className="task-view-desk-thumb"
              style={wallpaperStyle}
              onClick={() => {
                switchDesktop(desk.id);
                close();
              }}
              aria-label={`${desk.name} masaüstüne geç`}
              aria-current={desk.id === currentDesktopId}
            >
              {allWindows
                .filter((win) => win.desktopId === desk.id && !win.isMinimized)
                .slice(0, 4)
                .map((win) => (
                  <span key={win.id} className="task-view-desk-icon">
                    <AppWindowIcon appId={win.appId} size={16} />
                  </span>
                ))}
            </button>
            {desktops.length > 1 && (
              <button
                type="button"
                className="task-view-desk-close"
                aria-label={`${desk.name} masaüstünü kapat`}
                onClick={() => removeDesktop(desk.id)}
              >
                <CaptionCloseGlyph />
              </button>
            )}
            {renamingId === desk.id ? (
              <input
                className="task-view-desk-rename"
                defaultValue={desk.name}
                autoFocus
                onFocus={(event) => event.currentTarget.select()}
                onBlur={(event) => {
                  renameDesktop(desk.id, event.currentTarget.value);
                  setRenamingId(null);
                }}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter") event.currentTarget.blur();
                  if (event.key === "Escape") setRenamingId(null);
                }}
                aria-label="Masaüstü adı"
              />
            ) : (
              <span
                className="task-view-desk-name"
                onDoubleClick={() => setRenamingId(desk.id)}
                title="Yeniden adlandırmak için çift tıklayın"
              >
                {desk.name}
              </span>
            )}
          </div>
        ))}
        <div className="task-view-desk new" role="listitem">
          <button
            type="button"
            className="task-view-desk-thumb"
            onClick={() => addDesktop(false)}
            aria-label="Yeni masaüstü"
          >
            <Add size={20} />
          </button>
          <span className="task-view-desk-name">Yeni masaüstü</span>
        </div>
      </div>
    </div>
  );
};

export default TaskView;
