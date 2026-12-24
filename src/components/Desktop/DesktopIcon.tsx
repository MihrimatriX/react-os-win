import React from "react";
import type { VFSNode } from "../../context/FSContext";
import { NodeIcon } from "../Apps/explorer/NodeIcon";
import { DESKTOP_GRID } from "./desktopGrid";
import "./desktop.css";

interface DesktopIconProps {
  node: VFSNode;
  isSelected: boolean;
  /** Only one icon is in the tab order; arrow keys reach the others. */
  isTabStop: boolean;
  /** Set for folders and the recycle bin, which take dropped files. */
  dropProps: React.HTMLAttributes<HTMLDivElement> | null;
  isCut: boolean;
  /** Offset while being dragged, on its own or with the selection. */
  dragOffset: { x: number; y: number } | null;
  /** Auto-arranged icons leave touch swipes to the scrolling container. */
  allowTouchPan: boolean;
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: () => void;
  onFocus: () => void;
  onOpen: () => void;
  onContextMenu: (event: React.MouseEvent<HTMLDivElement>) => void;
}

export const DesktopIcon: React.FC<DesktopIconProps> = ({
  node,
  isSelected,
  isTabStop,
  dropProps,
  isCut,
  dragOffset,
  allowTouchPan,
  onOpen,
  ...handlers
}) => (
  // Win11: one wrapper owns the selection; the label is not a separate box.
  <div
    {...dropProps}
    data-icon-name={node.name}
    className={[
      "desktop-icon-wrapper",
      isSelected && "selected",
      dragOffset && "dragging",
      isCut && "cut",
    ]
      .filter(Boolean)
      .join(" ")}
    style={{
      position: "absolute",
      left: `${node.x ?? DESKTOP_GRID.origin}px`,
      top: `${node.y ?? DESKTOP_GRID.origin}px`,
      transform: dragOffset ? `translate(${dragOffset.x}px, ${dragOffset.y}px)` : undefined,
      zIndex: dragOffset ? 999 : 5,
      touchAction: allowTouchPan ? "pan-x" : "none",
    }}
    {...handlers}
    onDoubleClick={onOpen}
    role="option"
    aria-selected={isSelected}
    tabIndex={isTabStop ? 0 : -1}
    title={node.url ? `${node.name}\n${node.url}` : node.name}
  >
    <div className="desktop-icon-visual">
      <NodeIcon node={node} size={48} />
    </div>
    <div className="desktop-icon-label">{node.name}</div>
  </div>
);

export default DesktopIcon;
