import React from "react";
import type { VFSNode } from "../../../context/FSContext";
import { Open } from "../../Common/FluentIcons";
import {
  AppWindowIcon,
  CalculatorIcon,
  CameraIcon,
  ComputerIcon,
  EdgeIcon,
  FolderIcon,
  ImageViewerIcon,
  MinesweeperIcon,
  NotepadIcon,
  PaintIcon,
  RecycleBinIcon,
  SettingsIcon,
  TerminalIcon,
  TextFileIcon,
  VSCodeIcon,
} from "../../Common/Win11Icons";

/** File-type icon used by every Explorer view, at any size. */
export const NodeIcon: React.FC<{ node: VFSNode; size: number }> = ({ node, size }) => {
  if (node.type === "shortcut") {
    return (
      <span
        className="explorer-web-shortcut-icon"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <EdgeIcon size={size} />
        {node.iconUrl && size >= 24 && (
          <img
            src={node.iconUrl}
            alt=""
            draggable={false}
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        )}
        {size >= 24 && <Open size={Math.max(9, size / 4)} />}
      </span>
    );
  }
  if (node.type === "dir") return <FolderIcon size={size} />;
  if (node.type === "file") {
    if (/\.(png|jpe?g|gif|webp)$/i.test(node.name)) return <ImageViewerIcon size={size} />;
    if (/\.(html|css|js)$/i.test(node.name)) return <VSCodeIcon size={size} />;
    return <TextFileIcon size={size} />;
  }
  switch (node.appId) {
    case "explorer":
      return node.name.includes("Geri Dönüşüm") ? (
        <RecycleBinIcon size={size} />
      ) : (
        <ComputerIcon size={size} />
      );
    case "edge":
      return <EdgeIcon size={size} />;
    case "notepad":
      return <NotepadIcon size={size} />;
    case "calculator":
      return <CalculatorIcon size={size} />;
    case "cmd":
      return <TerminalIcon size={size} />;
    case "settings":
      return <SettingsIcon size={size} />;
    case "paint":
      return <PaintIcon size={size} />;
    case "vscode":
      return <VSCodeIcon size={size} />;
    case "minesweeper":
      return <MinesweeperIcon size={size} />;
    case "camera":
      return <CameraIcon size={size} />;
    case "imageviewer":
      return <ImageViewerIcon size={size} />;
    default:
      return node.appId ? <AppWindowIcon appId={node.appId} size={size} /> : <TextFileIcon size={size} />;
  }
};
