import React from "react";
import { isSystemFolder } from "../../../vfs/vfsOps";
import { Home } from "../../Common/FluentIcons";
import { ComputerIcon, FolderIcon, HardDriveIcon, KnownFolderIcon } from "../../Common/Win11Icons";
import { NodeIcon, RecycleBinStateIcon } from "./NodeIcon";
import { THIS_PC } from "../../../vfs/places";
import { isRecycleBinPath, type ExplorerItem } from "./explorerModel";

/** Icon of a location: Home, This PC, a drive, a known folder or any folder. */
export const PlaceIcon: React.FC<{ path: string[]; size: number }> = ({ path, size }) => {
  const name = path[path.length - 1];
  if (path.length === 0) return <Home size={size} />;
  if (path.length === 1 && name === THIS_PC) return <ComputerIcon size={size} />;
  if (path.length === 1 && name === "C:") return <HardDriveIcon size={size} />;
  if (path.length === 1 && isRecycleBinPath(path)) return <RecycleBinStateIcon size={size} />;
  return isSystemFolder(path) ? (
    <KnownFolderIcon folder={name} size={size} />
  ) : (
    <FolderIcon size={size} />
  );
};

export const ItemIcon: React.FC<{ item: ExplorerItem; size: number }> = ({ item, size }) =>
  item.node.type === "dir" ? (
    <PlaceIcon path={[...item.path, item.node.name]} size={size} />
  ) : (
    <NodeIcon node={item.node} size={size} />
  );
