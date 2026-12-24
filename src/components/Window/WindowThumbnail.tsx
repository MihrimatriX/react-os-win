import React, { useLayoutEffect, useRef } from "react";
import type { AppWindow } from "../../context/WindowContext";
import { getWorkArea } from "../../context/WindowContext";
import { AppWindowIcon } from "../Common/Win11Icons";

interface Props {
  win: AppWindow;
  /** Largest box the thumbnail may fill; the window keeps its aspect ratio. */
  maxWidth: number;
  maxHeight: number;
  className?: string;
}

/** On-screen size of a window, whether it is maximized or not. */
const windowFrameSize = (win: AppWindow) => {
  if (win.isMaximized) {
    const area = getWorkArea();
    return { width: area.width, height: area.height };
  }
  return { width: win.width, height: win.height };
};

const thumbnailScale = (
  win: AppWindow,
  maxWidth: number,
  maxHeight: number,
) => {
  const size = windowFrameSize(win);
  return Math.min(maxWidth / size.width, maxHeight / size.height, 1);
};

/** Scaled-down copy of a window's DOM, with canvas and form contents. */
const cloneWindow = (source: HTMLElement, width: number, height: number, scale: number) => {
  const clone = source.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".resizer").forEach((node) => node.remove());
  clone.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
  clone.classList.remove("minimized");
  clone.classList.add("window-thumbnail-clone");
  clone.removeAttribute("data-window-id");
  clone.removeAttribute("role");
  clone.removeAttribute("aria-label");
  Object.assign(clone.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: `${width}px`,
    height: `${height}px`,
    display: "flex",
    transform: `scale(${scale})`,
    transformOrigin: "0 0",
    animation: "none",
    zIndex: "auto",
    pointerEvents: "none",
    boxShadow: "none",
  });

  // A copied frame would load its page again.
  clone.querySelectorAll("iframe").forEach((frame) => {
    frame.removeAttribute("src");
    frame.removeAttribute("srcdoc");
  });

  const cloneCanvases = clone.querySelectorAll("canvas");
  const sourceVideos = source.querySelectorAll("video");
  clone.querySelectorAll("video").forEach((video, index) => {
    const original = sourceVideos[index];
    const still = document.createElement("canvas");
    still.className = video.className;
    still.width = original.videoWidth;
    still.height = original.videoHeight;
    try {
      still.getContext("2d")?.drawImage(original, 0, 0);
    } catch {
      /* not playing yet: leave it blank */
    }
    video.replaceWith(still);
  });

  const sourceCanvases = source.querySelectorAll("canvas");
  cloneCanvases.forEach((canvas, index) => {
    const original = sourceCanvases[index];
    if (!original || original.width === 0 || original.height === 0) return;
    try {
      canvas.getContext("2d")?.drawImage(original, 0, 0);
    } catch {
      /* WebGL or tainted canvas: leave it blank */
    }
  });

  const sourceFields = source.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement
  >("input, textarea");
  clone
    .querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      "input, textarea",
    )
    .forEach((field, index) => {
      const original = sourceFields[index];
      if (original) field.value = original.value;
    });

  return clone;
};

/**
 * Snapshot of a window's current contents, as Windows shows in Alt+Tab, Task
 * View and taskbar previews. The live window's DOM is cloned and scaled
 * down, again whenever it changes. Windows hidden by minimize or another desktop stay
 * mounted, so they can be captured too.
 */
export const WindowThumbnail: React.FC<Props> = ({
  win,
  maxWidth,
  maxHeight,
  className,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const { width, height } = windowFrameSize(win);
  const scale = thumbnailScale(win, maxWidth, maxHeight);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const source = document.querySelector<HTMLElement>(
      `.window-container[data-window-id="${CSS.escape(win.id)}"]`,
    );
    if (!source) return;

    const capture = () => host.replaceChildren(cloneWindow(source, width, height, scale));
    capture();
    // A window still loading, or updating itself, stays current.
    let timer: number | undefined;
    const observer = new MutationObserver(() => {
      timer ??= window.setTimeout(() => {
        timer = undefined;
        capture();
      }, 400);
    });
    observer.observe(source, { subtree: true, childList: true, characterData: true, attributes: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      host.replaceChildren();
    };
  }, [win.id, width, height, scale]);

  return (
    <div
      className={`window-thumbnail ${className ?? ""}`}
      style={{ width: width * scale, height: height * scale }}
      aria-hidden="true"
    >
      <div ref={hostRef} className="window-thumbnail-host" inert />
      <span className="window-thumbnail-fallback">
        <AppWindowIcon appId={win.appId} size={40} />
      </span>
    </div>
  );
};

export default WindowThumbnail;
