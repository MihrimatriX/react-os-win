import { describe, expect, it } from "vitest";
import { floodFill } from "./paintFill";

const COLORS: Record<string, number[]> = {
  ".": [255, 255, 255, 255],
  "~": [245, 245, 245, 255],
  "#": [0, 0, 0, 255],
};

const image = (rows: string[]) => ({
  width: rows[0].length,
  height: rows.length,
  data: new Uint8ClampedArray(rows.flatMap((row) => [...row].flatMap((cell) => COLORS[cell]))),
});

/** "R" for every red pixel, "-" for the others. */
const red = ({ data, width, height }: ReturnType<typeof image>) =>
  Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const at = (y * width + x) * 4;
      return data[at] === 255 && data[at + 1] === 0 && data[at + 2] === 0 ? "R" : "-";
    }).join(""),
  );

describe("floodFill", () => {
  it("fills a closed area and nothing outside it", () => {
    const picture = image([".....", ".###.", ".#.#.", ".###.", "....."]);
    expect(floodFill(picture, 2, 2, "#ff0000")).toBe(true);
    expect(red(picture)).toEqual(["-----", "-----", "--R--", "-----", "-----"]);
  });

  it("does not wrap around the edges or pass diagonally", () => {
    const picture = image([".#.", "#..", "..."]);
    floodFill(picture, 0, 0, "#ff0000");
    expect(red(picture)).toEqual(["R--", "---", "---"]);
    const columns = image(["..#..", "..#.."]);
    floodFill(columns, 4, 0, "#ff0000");
    expect(red(columns)).toEqual(["---RR", "---RR"]);
  });

  it("takes in slightly different pixels", () => {
    const picture = image([".~#"]);
    floodFill(picture, 0, 0, "#ff0000");
    expect(red(picture)).toEqual(["RR-"]);
  });

  it("reports when nothing changes", () => {
    const picture = image(["..", ".."]);
    expect(floodFill(picture, 0, 0, "#ffffff")).toBe(false);
    expect(floodFill(picture, 5, 0, "#ff0000")).toBe(false);
  });
});
