import type { VFSNode } from "../../context/FSContext";
import { RECYCLE_BIN } from "../../vfs/vfsOps";
import { fileAppId } from "../Desktop/openNode";

export interface ImageFile {
  name: string;
  /** Folder that holds the file. */
  filePath: string[];
  content: string;
}

/** Every image file outside the recycle bin. */
export const collectImages = (node: VFSNode, path: string[] = []): ImageFile[] =>
  Object.values(node.children ?? {}).flatMap((child) => {
    if (child.type === "dir") {
      return path.length === 0 && child.name === RECYCLE_BIN
        ? []
        : collectImages(child, [...path, child.name]);
    }
    return child.type === "file" && child.content && fileAppId(child.name) === "imageviewer"
      ? [{ name: child.name, filePath: path, content: child.content }]
      : [];
  });

/** An SVG file holds markup; every other image is stored as a data URL. */
export const imageSource = (content: string): string =>
  /^\s*</.test(content)
    ? `data:image/svg+xml,${encodeURIComponent(content).replace(
        /[()']/g,
        (char) => `%${char.charCodeAt(0).toString(16)}`,
      )}`
    : content;

/** Part of a source picture that fills the target without distorting it. */
export const coverCrop = (
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
) => {
  const scale = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const width = targetWidth / scale;
  const height = targetHeight / scale;
  return { x: (sourceWidth - width) / 2, y: (sourceHeight - height) / 2, width, height };
};
