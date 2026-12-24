import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSystem } from "../../context/SystemContext";
import { useFS, type VFSNode } from "../../context/FSContext";
import { useWindow } from "../../context/WindowContext";
import { setFileClipboard, useFileClipboard } from "../../fileClipboard";
import { canDropInto, useFileActions } from "../../hooks/useFileActions";
import { userPath } from "../../osUser";
import { RECYCLE_BIN } from "../../vfs/vfsOps";
import { THIS_PC, locationTitle, samePath } from "../../vfs/places";
import DesktopIcon from "./DesktopIcon";
import ContextMenu from "./ContextMenu";
import LiveWallpaper from "./LiveWallpaper";
import { isLiveWallpaper } from "../../wallpapers";
import {
  DESKTOP_GRID,
  clampToDesktop,
  fitOverflowIcons,
  packDesktopZones,
  snapToGrid,
} from "./desktopGrid";
import { isNodeInstalled, nodeLocation, openNode } from "./openNode";
import "./desktop.css";

const DESKTOP_PATH = userPath("Desktop");
/** Pointer travel before a press on an icon becomes a drag. */
const DRAG_THRESHOLD = 4;

interface ContextMenuState {
  x: number;
  y: number;
  targets: string[];
}

interface IconDrag {
  name: string;
  names: string[];
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  moved: boolean;
  /** Folder or bin under the pointer, on the desktop or in Explorer. */
  destination: string[] | null;
}

/** Marks the folder under the pointer; Explorer and the icons tag theirs. */
let markedDrop: HTMLElement | null = null;
const markDrop = (element: HTMLElement | null) => {
  if (markedDrop === element) return;
  if (markedDrop) delete markedDrop.dataset.dropOver;
  if (element) element.dataset.dropOver = "";
  markedDrop = element;
};

const iconPoint = (node: VFSNode) => ({
  x: node.x ?? DESKTOP_GRID.origin,
  y: node.y ?? DESKTOP_GRID.origin,
});

export const Desktop: React.FC<{ children?: React.ReactNode }> = ({
  children,
}) => {
  const {
    wallpaper,
    closeSystemPanels,
    installedAppIds,
    desktopAutoAlign,
    desktopAlignToGrid,
    energySaver,
  } = useSystem();
  const live = isLiveWallpaper(wallpaper);
  const { getDesktopNodes, updateNodePositions } = useFS();
  const iconsRef = useRef<HTMLDivElement>(null);
  const [desktopSize, setDesktopSize] = useState({ w: 0, h: 0 });

  const { openApp, deactivateWindows } = useWindow();
  const { remove, renameWithPrompt, moveInto, dropTarget, paste, copyPaths } = useFileActions();
  const clipboard = useFileClipboard();

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [drag, setDrag] = useState<IconDrag | null>(null);
  /** Icon that arrow keys start from and Tab returns to. */
  const [focusedIcon, setFocusedIcon] = useState<string | null>(null);

  const [selectedIcons, setSelectedIcons] = useState<string[]>([]);

  const [selection, setSelection] = useState({
    active: false,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
  });

  const [isRefreshing, setIsRefreshing] = useState(false);

  const triggerRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 300);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F5") {
        const activeElement = document.activeElement as HTMLElement | null;
        if (
          activeElement?.closest(
            ".window-container, input, textarea, select, [contenteditable='true']",
          )
        ) {
          return;
        }
        e.preventDefault();
        triggerRefresh();
      }
    };

    const handleCustomRefresh = () => {
      triggerRefresh();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("desktop-refresh", handleCustomRefresh);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("desktop-refresh", handleCustomRefresh);
    };
  }, []);

  const desktopNodes = getDesktopNodes().filter((node) => isNodeInstalled(node, installedAppIds));
  const iconNamesKey = desktopNodes.map((node) => node.name).join("\0");

  useEffect(() => {
    const el = iconsRef.current;
    if (!el) return;
    const applySize = () =>
      setDesktopSize({ w: el.offsetWidth, h: el.offsetHeight });
    applySize();
    const observer = new ResizeObserver(applySize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (desktopSize.h <= 0 || desktopSize.w <= 0 || desktopNodes.length === 0)
      return;

    if (desktopAutoAlign) {
      updateNodePositions(
        packDesktopZones(desktopNodes, desktopSize.w, desktopSize.h),
      );
      return;
    }

    // Even without auto-align: pull icons back when the viewport shrinks.
    updateNodePositions(
      fitOverflowIcons(
        desktopNodes,
        desktopSize.w,
        desktopSize.h,
        desktopAlignToGrid,
      ),
    );
    // Positions are applied from the render that changed names/flags/size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    desktopAutoAlign,
    desktopAlignToGrid,
    desktopSize.h,
    desktopSize.w,
    iconNamesKey,
  ]);

  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const findNode = (name: string) => desktopNodes.find((node) => node.name === name);
  // Icons can disappear (moved, uninstalled) while they are selected.
  const selected = selectedIcons.filter((name) => findNode(name));

  const focusIcon = (name: string) =>
    iconsRef.current?.querySelector<HTMLElement>(`[data-icon-name="${CSS.escape(name)}"]`)?.focus();

  const selectOnly = (name: string) => {
    setSelectedIcons([name]);
    setFocusedIcon(name);
  };

  const handleDesktopClick = () => {
    closeSystemPanels();
    deactivateWindows();
    setSelectedIcons([]);
    iconsRef.current?.focus({ preventScroll: true });
  };

  const isBackground = (target: EventTarget) => {
    const { classList } = target as HTMLElement;
    return classList.contains("desktop-area") || classList.contains("desktop-icons-container");
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isBackground(e.target)) return;
    e.preventDefault();
    handleDesktopClick();
    setContextMenu({ x: e.clientX, y: e.clientY, targets: [] });
  };

  const handleIconContextMenu = (name: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    closeSystemPanels();
    deactivateWindows();
    endDrag();
    // A right click inside the selection acts on all of it.
    const targets = selected.includes(name) ? selected : [name];
    setSelectedIcons(targets);
    setFocusedIcon(name);
    setContextMenu({ x: e.clientX, y: e.clientY, targets });
  };

  const endDrag = () => {
    markDrop(null);
    setDrag(null);
  };

  // ── Icon press and drag ─────────────────────────────────────────────────
  const handleIconPointerDown = (name: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    closeSystemPanels();
    deactivateWindows();
    setFocusedIcon(name);
    if (e.ctrlKey || e.metaKey) {
      setSelectedIcons(
        selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name],
      );
      return;
    }
    const names = selected.includes(name) ? selected : [name];
    setSelectedIcons(names);
    // Swiping over auto-arranged icons scrolls them on touch screens.
    if (e.pointerType === "touch" && desktopAutoAlign) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      name,
      names,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      moved: false,
      destination: null,
    });
  };

  const handleIconPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    e.stopPropagation();
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    const element =
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-drop-path]") ?? null;
    const path: string[] | null = element ? JSON.parse(element.dataset.dropPath!) : null;
    const canDrop = path !== null && canDropInto(DESKTOP_PATH, drag.names, path);
    markDrop(canDrop ? element : null);
    setDrag({ ...drag, dx, dy, moved: true, destination: canDrop ? path : null });
  };

  const handleIconPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    e.stopPropagation();
    endDrag();
    if (!drag.moved) {
      selectOnly(drag.name);
      return;
    }
    if (drag.destination) {
      moveInto(DESKTOP_PATH, drag.names, drag.destination);
      return;
    }
    // Dropped on a window that takes no files, or arranged automatically.
    const overDesktop = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest(".desktop-icons-container");
    if (desktopAutoAlign || !overDesktop) return;
    const positions: Record<string, { x: number; y: number }> = {};
    const taken = desktopNodes.filter((node) => !drag.names.includes(node.name)).map(iconPoint);
    for (const name of drag.names) {
      const node = findNode(name);
      if (!node) continue;
      const from = iconPoint(node);
      const dropped = { x: from.x + drag.dx, y: from.y + drag.dy };
      const next = clampToDesktop(
        desktopAlignToGrid ? snapToGrid(dropped.x, dropped.y) : dropped,
        desktopSize.w,
        desktopSize.h,
      );
      // Dropped onto another icon: stays where it was instead of stacking.
      const point = taken.some((other) => other.x === next.x && other.y === next.y) ? from : next;
      positions[name] = point;
      taken.push(point);
    }
    updateNodePositions(positions);
  };

  const iconDropProps = (node: VFSNode) => {
    const location = nodeLocation(node, DESKTOP_PATH);
    return location && !samePath(location, [THIS_PC]) ? dropTarget(location) : null;
  };

  // ── Keyboard ────────────────────────────────────────────────────────────
  const moveFocus = (key: string, extend: boolean) => {
    const from = findNode(focusedIcon ?? "") ?? desktopNodes[0];
    if (!from) return;
    const origin = iconPoint(from);
    const horizontal = key === "ArrowLeft" || key === "ArrowRight";
    const sign = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
    // Nearest icon that way; drifting off the row or column counts double.
    const next = desktopNodes
      .map((node) => {
        const point = iconPoint(node);
        const along = (horizontal ? point.x - origin.x : point.y - origin.y) * sign;
        const across = Math.abs(horizontal ? point.y - origin.y : point.x - origin.x);
        return { node, along, cost: along + across * 2 };
      })
      .filter((item) => item.along > 0)
      .sort((a, b) => a.cost - b.cost)[0]?.node;
    const name = (focusedIcon && next ? next : from).name;
    if (extend) {
      setSelectedIcons([...new Set([...selected, name])]);
      setFocusedIcon(name);
    } else selectOnly(name);
    focusIcon(name);
  };

  const handleIconsKeyDown = (event: React.KeyboardEvent) => {
    const ctrl = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    const run = (fn: () => void) => {
      event.preventDefault();
      fn();
    };
    const toClipboard = (action: "cut" | "copy") => {
      if (selected.length > 0) setFileClipboard({ names: selected, sourcePath: DESKTOP_PATH, action });
    };
    if (event.key.startsWith("Arrow") && !event.metaKey && !event.altKey) {
      return run(() => moveFocus(event.key, event.shiftKey || ctrl));
    }
    if (ctrl && key === "a") return run(() => setSelectedIcons(desktopNodes.map((node) => node.name)));
    if (ctrl && key === "v") return run(() => paste(DESKTOP_PATH));
    if (event.key === "Escape") return setSelectedIcons([]);
    if (selected.length === 0) return;
    if (ctrl && event.shiftKey && key === "c") return run(() => void copyPaths(DESKTOP_PATH, selected));
    if (ctrl && key === "c") return run(() => toClipboard("copy"));
    if (ctrl && key === "x") return run(() => toClipboard("cut"));
    if (event.key === "Enter" || event.key === " ") {
      return run(() => selected.forEach((name) => openNode(findNode(name)!, DESKTOP_PATH, openApp)));
    }
    if (event.key === "Delete") return run(() => void remove(DESKTOP_PATH, selected, event.shiftKey));
    if (event.key === "F2") {
      return run(() => {
        void renameWithPrompt(DESKTOP_PATH, selected[0]).then((name) => name && selectOnly(name));
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !isBackground(e.target)) return;

    // Keep receiving pointerup even if released over the taskbar.
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelection({
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
    });
    handleDesktopClick();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selection.active) return;
    const nextCurrentX = e.clientX;
    const nextCurrentY = e.clientY;

    setSelection((prev) => ({
      ...prev,
      currentX: nextCurrentX,
      currentY: nextCurrentY,
    }));

    // Calculate marquee bounds relative to desktop element
    const rect = e.currentTarget.getBoundingClientRect();
    const scrolled = iconsRef.current?.scrollLeft ?? 0;
    const marqueeX1 = Math.min(selection.startX, nextCurrentX) - rect.left + scrolled;
    const marqueeY1 = Math.min(selection.startY, nextCurrentY) - rect.top;
    const marqueeX2 = Math.max(selection.startX, nextCurrentX) - rect.left + scrolled;
    const marqueeY2 = Math.max(selection.startY, nextCurrentY) - rect.top;

    // Check intersection with all desktop nodes (96x106 px bounding box)
    const newlySelected = desktopNodes
      .filter((node) => {
        const x = node.x ?? DESKTOP_GRID.origin;
        const y = node.y ?? DESKTOP_GRID.origin;
        const iconWidth = DESKTOP_GRID.iconW;
        const iconHeight = DESKTOP_GRID.iconH;

        return !(
          x > marqueeX2 ||
          x + iconWidth < marqueeX1 ||
          y > marqueeY2 ||
          y + iconHeight < marqueeY1
        );
      })
      .map((node) => node.name);

    setSelectedIcons(newlySelected);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (selection.active) {
      setSelection((prev) => ({ ...prev, active: false }));
    }
  };

  return (
    <div
      className={`desktop-area ${isRefreshing ? "refreshing" : ""} ${live ? "desktop-area--live" : ""}`}
      style={live ? undefined : { backgroundImage: `url(${wallpaper})` }}
      onContextMenu={handleContextMenu}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="application"
      aria-label="Masaüstü"
    >
      {live && <LiveWallpaper variant="desktop" paused={energySaver} />}
      {/* Selection Marquee Box */}
      {selection.active && (
        <div
          className="desktop-selection-marquee"
          style={{
            position: "absolute",
            left: `${Math.min(selection.startX, selection.currentX)}px`,
            top: `${Math.min(selection.startY, selection.currentY)}px`,
            width: `${Math.abs(selection.startX - selection.currentX)}px`,
            height: `${Math.abs(selection.startY - selection.currentY)}px`,
          }}
        />
      )}
      {/* Desktop Grid Icons */}
      <div
        className="desktop-icons-container"
        ref={iconsRef}
        {...dropTarget(DESKTOP_PATH)}
        role="listbox"
        aria-label="Masaüstü simgeleri"
        aria-multiselectable="true"
        tabIndex={-1}
        onKeyDown={handleIconsKeyDown}
        onWheel={(e) => {
          if (e.deltaY && !e.shiftKey) e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {desktopNodes.map((node, index) => (
          <DesktopIcon
            key={node.name}
            node={node}
            isSelected={selected.includes(node.name)}
            isTabStop={focusedIcon && findNode(focusedIcon) ? focusedIcon === node.name : index === 0}
            dropProps={iconDropProps(node)}
            isCut={
              clipboard?.action === "cut" &&
              clipboard.names.includes(node.name) &&
              clipboard.sourcePath.join("/") === DESKTOP_PATH.join("/")
            }
            dragOffset={drag?.moved && drag.names.includes(node.name) ? { x: drag.dx, y: drag.dy } : null}
            allowTouchPan={desktopAutoAlign}
            onPointerDown={(e) => handleIconPointerDown(node.name, e)}
            onPointerMove={handleIconPointerMove}
            onPointerUp={handleIconPointerUp}
            onPointerCancel={endDrag}
            onFocus={() => setFocusedIcon(node.name)}
            onOpen={() => openNode(node, DESKTOP_PATH, openApp)}
            onContextMenu={(e) => handleIconContextMenu(node.name, e)}
          />
        ))}
      </div>

      {/* Render open applications / windows */}
      {children}

      {/* Context Right Click Menu */}
      {drag?.destination && (
        <div
          className="drag-hint"
          style={{ left: drag.startX + drag.dx + 16, top: drag.startY + drag.dy + 20 }}
        >
          {drag.destination[0] === RECYCLE_BIN
            ? `${RECYCLE_BIN}'na taşı`
            : `${locationTitle(drag.destination)} konumuna taşı`}
        </div>
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          targets={contextMenu.targets}
          onCreated={(name) => {
            selectOnly(name);
            // The new icon is drawn after this update; name it right away.
            window.setTimeout(() => focusIcon(name), 0);
          }}
          onRenamed={selectOnly}
          onClose={closeContextMenu}
        />
      )}
    </div>
  );
};

export default Desktop;
