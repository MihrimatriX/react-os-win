import { useEffect } from "react";
import { isLiveWallpaper } from "../wallpapers";

/**
 * Mica samples the desktop wallpaper only (never the windows behind).
 * We precompute a heavily blurred copy of the wallpaper once per change by
 * downscaling it to a tiny canvas; scaled back up to 100vw×100vh it reads as
 * a ~60px blur. Windows then position this layer at their own screen offset
 * (see window.css), which is cheap compared to a live backdrop-filter.
 *
 * Live wallpaper: CSS supplies the gradient base as the source instead
 * (html[data-wallpaper-kind="live"] in window.css).
 */
const SAMPLE_W = 48;
const SAMPLE_H = 27;

export function useMicaSource(wallpaper: string): void {
  useEffect(() => {
    const root = document.documentElement;
    const live = isLiveWallpaper(wallpaper);
    root.dataset.wallpaperKind = live ? "live" : "static";
    if (live) {
      root.style.removeProperty("--mica-source");
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE_W;
        canvas.height = SAMPLE_H;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        // object-fit: cover, matching the desktop background.
        const scale = Math.max(SAMPLE_W / img.width, SAMPLE_H / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, (SAMPLE_W - w) / 2, (SAMPLE_H - h) / 2, w, h);
        root.style.setProperty("--mica-source", `url(${canvas.toDataURL("image/png")})`);
      } catch {
        // Cross-origin image without CORS: fall back to the solid base colour.
        root.style.removeProperty("--mica-source");
      }
    };
    img.onerror = () => {
      if (!cancelled) root.style.removeProperty("--mica-source");
    };
    img.src = wallpaper;
    return () => {
      cancelled = true;
    };
  }, [wallpaper]);
}
