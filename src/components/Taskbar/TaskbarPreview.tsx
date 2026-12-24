import React from "react";
import { AppWindowIcon, CaptionCloseGlyph } from "../Common/Win11Icons";
import WindowThumbnail from "../Window/WindowThumbnail";
import type { AppWindow } from "../../context/WindowContext";

export interface TaskbarPreviewState {
  /** Anchor button center X (viewport). */
  centerX: number;
  appId: string;
  /** Ids of the app's open windows; resolved against live windows at render. */
  windowIds: string[];
  /** Highlighted / hovered instance. */
  activeWindowId: string;
}

interface Props {
  preview: TaskbarPreviewState;
  /** All current windows (from WindowContext). */
  windows: AppWindow[];
  activeWindowId: string | null;
  onFocus: (windowId: string) => void;
  onCloseWindow?: (windowId: string) => void;
  onCloseRequest: () => void;
  onKeepOpen: () => void;
}

const THUMB_W = 200;
const THUMB_H = 120;

const PreviewCard: React.FC<{
  win: AppWindow;
  isActive: boolean;
  onSelect: () => void;
  onClose?: () => void;
}> = ({ win, isActive, onSelect, onClose }) => (
  <div
    role="button"
    tabIndex={0}
    className={`tb-preview-card ${isActive ? "active" : ""} ${win.isMinimized ? "minimized" : ""}`}
    onClick={(e) => {
      e.stopPropagation();
      onSelect();
    }}
    onKeyDown={(e) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect();
      }
    }}
    title={win.title}
  >
    <div className="tb-preview-caption">
      <AppWindowIcon appId={win.appId} size={16} />
      <span>{win.title || "Pencere"}</span>
      {onClose && (
        <button
          type="button"
          className="tb-preview-close"
          aria-label={`${win.title} penceresini kapat`}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          <CaptionCloseGlyph />
        </button>
      )}
    </div>
    <div className="tb-preview-thumb">
      <WindowThumbnail win={win} maxWidth={THUMB_W} maxHeight={THUMB_H} />
    </div>
  </div>
);

export const TaskbarPreviewFlyout: React.FC<Props> = ({
  preview,
  windows,
  activeWindowId,
  onFocus,
  onCloseWindow,
  onCloseRequest,
  onKeepOpen,
}) => {
  const previewWindows = preview.windowIds
    .map((id) => windows.find((w) => w.id === id))
    .filter((w): w is AppWindow => Boolean(w));
  if (previewWindows.length === 0) return null;

  const cardW = THUMB_W + 16;
  const gap = 4;
  const pad = 4;
  const totalW =
    previewWindows.length * cardW +
    (previewWindows.length - 1) * gap +
    pad * 2;
  const left = Math.max(
    8,
    Math.min(preview.centerX - totalW / 2, window.innerWidth - totalW - 8),
  );

  return (
    <div
      className="tb-preview-flyout glass"
      style={{ left: `${left}px` }}
      role="dialog"
      aria-label="Pencere önizlemeleri"
      onMouseEnter={onKeepOpen}
      onMouseLeave={onCloseRequest}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="tb-preview-row">
        {previewWindows.map((win) => (
          <PreviewCard
            key={win.id}
            win={win}
            isActive={win.id === (activeWindowId ?? preview.activeWindowId)}
            onSelect={() => onFocus(win.id)}
            onClose={onCloseWindow ? () => onCloseWindow(win.id) : undefined}
          />
        ))}
      </div>
    </div>
  );
};

export default TaskbarPreviewFlyout;
