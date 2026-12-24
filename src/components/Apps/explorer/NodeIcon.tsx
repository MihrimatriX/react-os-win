import React, { useState } from "react";
import { useFS, type VFSNode } from "../../../context/FSContext";
import { RECYCLE_BIN, RECYCLE_BIN_APP_ID } from "../../../vfs/vfsOps";
import { fileAppId } from "../../Desktop/openNode";
import {
  AppWindowIcon,
  ComputerIcon,
  EdgeIcon,
  FolderIcon,
  ImageViewerIcon,
  KnownFolderIcon,
  RecycleBinIcon,
  TextFileIcon,
  VSCodeIcon,
} from "../../Common/Win11Icons";
import "./nodeicon.css";

interface IconProps {
  node: VFSNode;
  size: number;
}

const ShortcutIcon: React.FC<IconProps> = ({ node, size }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showLogo = Boolean(node.iconUrl) && node.iconUrl !== failedUrl;
  return (
    <span
      className={`shortcut-icon${showLogo && size >= 32 ? " tiled" : ""}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {node.target ? (
        <KnownFolderIcon folder={node.target[node.target.length - 1]} size={size} />
      ) : showLogo ? (
        <img
          className="shortcut-favicon"
          src={node.iconUrl}
          alt=""
          draggable={false}
          onError={() => setFailedUrl(node.iconUrl ?? null)}
        />
      ) : (
        <EdgeIcon size={size} />
      )}
      {size >= 32 && (
        <span className="shortcut-badge">
          <svg viewBox="0 0 12 12">
            <path
              d="M2.5 10.5C2.5 6.6 4.6 4.6 8 4.6V2.5l3 3.2-3 3.2V6.8c-2.6 0-4.3 1.2-5.5 3.7z"
              fill="currentColor"
            />
          </svg>
        </span>
      )}
    </span>
  );
};

/** Pictures show themselves at the larger sizes, as in Explorer. */
const ImageFileIcon: React.FC<IconProps> = ({ node, size }) => {
  const [failed, setFailed] = useState<string | null>(null);
  const source = node.content?.trim() ?? "";
  const canPreview = size >= 40 && /^(data:image\/|https?:|blob:)/i.test(source) && failed !== source;
  if (!canPreview) return <ImageViewerIcon size={size} />;
  return (
    <img
      className="node-thumbnail"
      src={source}
      alt=""
      width={size}
      height={size}
      draggable={false}
      loading="lazy"
      onError={() => setFailed(source)}
    />
  );
};

export const RecycleBinStateIcon: React.FC<{ size: number }> = ({ size }) => {
  const { fs } = useFS();
  return <RecycleBinIcon size={size} full={Object.keys(fs.children?.[RECYCLE_BIN]?.children ?? {}).length > 0} />;
};

/** Icon for any file-system item, on the desktop and in every Explorer view. */
export const NodeIcon: React.FC<IconProps> = ({ node, size }) => {
  if (node.type === "shortcut") return <ShortcutIcon node={node} size={size} />;
  if (node.type === "dir") return <FolderIcon size={size} />;
  if (node.type === "file") {
    const opener = fileAppId(node.name);
    if (opener === "imageviewer") return <ImageFileIcon node={node} size={size} />;
    return opener === "vscode" ? <VSCodeIcon size={size} /> : <TextFileIcon size={size} />;
  }
  if (node.appId === RECYCLE_BIN_APP_ID) return <RecycleBinStateIcon size={size} />;
  // The desktop's Explorer entry is "Bu Bilgisayar", not the app itself.
  if (node.appId === "explorer") return <ComputerIcon size={size} />;
  return node.appId ? <AppWindowIcon appId={node.appId} size={size} /> : <TextFileIcon size={size} />;
};
