/**
 * Highest difference per channel that still counts as the clicked colour. It
 * takes in the soft edge of strokes, and is just small enough to tell every
 * palette colour from the others.
 */
const TOLERANCE = 20;

type Pixels = Pick<ImageData, "data" | "width" | "height">;

/** Fills the area around a point in place; false when that changes nothing. */
export const floodFill = (image: Pixels, x: number, y: number, hex: string): boolean => {
  const { data, width, height } = image;
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const fill = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const first = (y * width + x) * 4;
  const start = [data[first], data[first + 1], data[first + 2]];
  if (start.every((value, channel) => value === fill[channel])) return false;

  const seen = new Uint8Array(width * height);
  const stack = [y * width + x];
  while (stack.length > 0) {
    const pixel = stack.pop()!;
    if (seen[pixel]) continue;
    seen[pixel] = 1;
    const at = pixel * 4;
    if (
      Math.abs(data[at] - start[0]) > TOLERANCE ||
      Math.abs(data[at + 1] - start[1]) > TOLERANCE ||
      Math.abs(data[at + 2] - start[2]) > TOLERANCE
    ) {
      continue;
    }
    data[at] = fill[0];
    data[at + 1] = fill[1];
    data[at + 2] = fill[2];
    data[at + 3] = 255;

    const column = pixel % width;
    if (column > 0) stack.push(pixel - 1);
    if (column < width - 1) stack.push(pixel + 1);
    if (pixel >= width) stack.push(pixel - width);
    if (pixel < width * (height - 1)) stack.push(pixel + width);
  }
  return true;
};
