import React, { useState } from "react";
import { faviconUrl } from "../../../browserBookmarks";
import { Globe } from "../../Common/FluentIcons";

interface Props {
  url: string;
  size: number;
  /** Shown when the site has no logo or it does not load */
  fallback?: React.ReactNode;
}

/** Single-colour black logos, which vanish on dark surfaces */
const isBlackLogo = (src: string) => /icons\/web\/(github|wikipedia)\.svg$/.test(src);

export const Favicon: React.FC<Props> = ({ url, size, fallback }) => {
  const src = faviconUrl(url);
  // Remembers which logo failed, so the next site in the same tab gets its own.
  const [failedSrc, setFailedSrc] = useState("");
  if (!src || src === failedSrc) return <>{fallback ?? <Globe size={size} />}</>;
  return (
    <img
      className={`chrome-favicon${isBlackLogo(src) ? " black" : ""}`}
      src={src}
      width={size}
      height={size}
      alt=""
      draggable={false}
      onError={() => setFailedSrc(src)}
    />
  );
};
