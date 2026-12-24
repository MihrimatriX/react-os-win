const MAX_WIDTH = 1280;

const pageStyles = () =>
  [...document.styleSheets]
    .flatMap((sheet) => {
      try {
        return [...sheet.cssRules].map((rule) => rule.cssText);
      } catch {
        return []; // a stylesheet from another origin cannot be read
      }
    })
    .join("\n");

/**
 * A real picture of an element as a JPEG data URL: its markup and styles are
 * drawn as an SVG image, which the browser can put on a canvas.
 */
export const captureElement = async (element: HTMLElement): Promise<string> => {
  const { width, height } = element.getBoundingClientRect();
  const markup = new XMLSerializer().serializeToString(element);
  const styles = new XMLSerializer().serializeToString(document.createTextNode(pageStyles()));
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<style>${styles}</style><foreignObject width="100%" height="100%">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" lang="tr" style="width:${width}px;height:${height}px">` +
    `${markup}</div></foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const scale = Math.min(1, MAX_WIDTH / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas unavailable");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9);
};
