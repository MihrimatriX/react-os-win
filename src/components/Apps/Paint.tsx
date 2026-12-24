import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import { useFS } from "../../context/FSContext";
import { useCloseGuard } from "../../closeGuards";
import { osAskSave } from "../../dialogs";
import { notify } from "../../notifications";
import { userPath } from "../../osUser";
import { osSaveAs } from "../../saveAs";
import { locationTitle } from "../../vfs/places";
import {
  Undo2,
  Redo2,
  Trash2,
  Save,
  FilePlus,
  Paintbrush,
  Eraser,
  PaintBucket,
  Minus,
  Square,
  Circle,
} from "../Common/FluentIcons";
import { floodFill } from "./paintFill";
import { useWindowShortcuts } from "./useWindowShortcuts";
import "./paint.css";

type PaintTool = "brush" | "eraser" | "fill" | "line" | "rectangle" | "ellipse";
interface Point {
  x: number;
  y: number;
}
/** A finished picture; null is the blank white canvas. */
type Shot = ImageData | null;

const WIDTH = 800;
const HEIGHT = 500;
/** One step is 1.6 MB of pixels. */
const MAX_STEPS = 40;
/** Pictures live in the browser's small storage: from here on JPEG is suggested. */
const LARGE_PNG = 400_000;

const TOOLS: { id: PaintTool; label: string; Icon: typeof Square }[][] = [
  [
    { id: "brush", label: "Fırça", Icon: Paintbrush },
    { id: "eraser", label: "Silgi", Icon: Eraser },
    { id: "fill", label: "Doldur", Icon: PaintBucket },
  ],
  [
    { id: "line", label: "Çizgi", Icon: Minus },
    { id: "rectangle", label: "Dikdörtgen", Icon: Square },
    { id: "ellipse", label: "Oval", Icon: Circle },
  ],
];

const PRESET_COLORS: [hex: string, name: string][] = [
  ["#000000", "Siyah"],
  ["#ffffff", "Beyaz"],
  ["#7f7f7f", "Gri"],
  ["#c3c3c3", "Açık gri"],
  ["#880015", "Koyu kırmızı"],
  ["#b5e61d", "Fıstık yeşili"],
  ["#ed1c24", "Kırmızı"],
  ["#ff7f27", "Turuncu"],
  ["#fff200", "Sarı"],
  ["#22b14c", "Yeşil"],
  ["#00a2e8", "Açık mavi"],
  ["#3f48cc", "Mavi"],
  ["#a349a4", "Mor"],
  ["#ffaec9", "Pembe"],
  ["#ffc90e", "Altın"],
  ["#efe4b0", "Krem"],
  ["#b97a57", "Kahverengi"],
  ["#ffa07a", "Somon"],
  ["#20b2aa", "Deniz yeşili"],
  ["#9370db", "Açık mor"],
  ["#8b0000", "Bordo"],
  ["#556b2f", "Zeytin yeşili"],
  ["#4682b4", "Çelik mavisi"],
  ["#4b0082", "Koyu mor"],
];

const drawShape = (ctx: CanvasRenderingContext2D, tool: PaintTool, from: Point, to: Point) => {
  ctx.beginPath();
  if (tool === "rectangle") {
    ctx.rect(from.x, from.y, to.x - from.x, to.y - from.y);
  } else if (tool === "ellipse") {
    ctx.ellipse(
      (from.x + to.x) / 2,
      (from.y + to.y) / 2,
      Math.abs(to.x - from.x) / 2,
      Math.abs(to.y - from.y) / 2,
      0,
      0,
      2 * Math.PI,
    );
  } else {
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
  }
  ctx.stroke();
};

export const PaintApp: React.FC<{ winId: string }> = ({ winId }) => {
  const { createFile, createUniqueFile, updateFileContent, getNodeByPath } = useFS();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** The stroke being drawn; `base` is the picture below a shape's preview. */
  const strokeRef = useRef<{ last: Point; base: ImageData | null; drawn: boolean } | null>(null);

  const [tool, setTool] = useState<PaintTool>("brush");
  const [color, setColor] = useState("#000000");
  const [size, setSize] = useState(5);
  const [history, setHistory] = useState<{ shots: Shot[]; index: number }>({
    shots: [null],
    index: 0,
  });
  const [file, setFile] = useState<{ path: string[]; name: string } | null>(null);
  const [savedShot, setSavedShot] = useState<Shot>(null);

  const current = history.shots[history.index];
  const isDirty = current !== savedShot;
  const colorName = PRESET_COLORS.find(([hex]) => hex === color)?.[1];

  const getContext = () => canvasRef.current?.getContext("2d", { willReadFrequently: true });

  const paintShot = (shot: Shot) => {
    const ctx = getContext();
    if (!ctx) return;
    if (shot) {
      ctx.putImageData(shot, 0, 0);
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  };

  const paintBlank = useEffectEvent(() => paintShot(null));
  useEffect(() => paintBlank(), []);

  const commit = (shot: Shot) =>
    setHistory((prev) => {
      const shots = [...prev.shots.slice(0, prev.index + 1), shot].slice(-MAX_STEPS);
      return { shots, index: shots.length - 1 };
    });

  const step = (offset: 1 | -1) => {
    const index = history.index + offset;
    if (strokeRef.current || index < 0 || index >= history.shots.length) return;
    paintShot(history.shots[index]);
    setHistory({ ...history, index });
  };

  const clear = () => {
    if (current === null) return;
    paintShot(null);
    commit(null);
  };

  // ── Drawing ─────────────────────────────────────────────────────────────
  // The canvas may be shown smaller than its pixels.
  const pointAt = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
    };
  };

  const startStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = getContext();
    if (event.button !== 0 || !ctx || strokeRef.current) return;
    const point = pointAt(event);

    if (tool === "fill") {
      const image = ctx.getImageData(0, 0, WIDTH, HEIGHT);
      if (floodFill(image, Math.floor(point.x), Math.floor(point.y), color)) {
        ctx.putImageData(image, 0, 0);
        commit(image);
      }
      return;
    }

    // Keeps the stroke going when the pointer leaves the canvas.
    event.currentTarget.setPointerCapture(event.pointerId);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = size;
    ctx.strokeStyle = tool === "eraser" ? "#ffffff" : color;
    const isFreehand = tool === "brush" || tool === "eraser";
    if (isFreehand) drawShape(ctx, "line", point, point);
    strokeRef.current = {
      last: point,
      base: isFreehand ? null : ctx.getImageData(0, 0, WIDTH, HEIGHT),
      drawn: isFreehand,
    };
  };

  const continueStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = getContext();
    const stroke = strokeRef.current;
    if (!stroke || !ctx) return;
    const point = pointAt(event);
    if (stroke.base) {
      ctx.putImageData(stroke.base, 0, 0);
      drawShape(ctx, tool, stroke.last, point);
    } else {
      drawShape(ctx, "line", stroke.last, point);
      stroke.last = point;
    }
    stroke.drawn = true;
  };

  const endStroke = () => {
    const ctx = getContext();
    const stroke = strokeRef.current;
    strokeRef.current = null;
    if (stroke?.drawn && ctx) commit(ctx.getImageData(0, 0, WIDTH, HEIGHT));
  };

  // ── Saving ──────────────────────────────────────────────────────────────
  const encode = (name: string) =>
    /\.jpe?g$/i.test(name)
      ? canvasRef.current!.toDataURL("image/jpeg", 0.9)
      : canvasRef.current!.toDataURL("image/png");

  const saveAs = async (): Promise<boolean> => {
    const extension = encode("a.png").length > LARGE_PNG ? ".jpg" : ".png";
    const target = await osSaveAs({
      name: file?.name ?? `Adsız${extension}`,
      folder: file?.path ?? userPath("Pictures"),
      extension,
      getNodeByPath,
    });
    if (!target) return false;
    let { name } = target;
    if (!/\.(png|jpe?g)$/i.test(name)) {
      // "çizim v1.2" or "çizim.bmp": the file still is a PNG or JPEG.
      name = createUniqueFile(target.path, name + extension, encode(extension));
    } else if (target.exists) {
      updateFileContent(target.path, name, encode(name));
    } else {
      createFile(target.path, name, encode(name));
    }
    setFile({ path: target.path, name });
    setSavedShot(current);
    notify({
      appId: "paint",
      appName: "Paint",
      title: "Çizim kaydedildi",
      body: `"${name}", ${locationTitle(target.path)} klasörüne kaydedildi.`,
    });
    return true;
  };

  /** Resolves true once the drawing is stored. */
  const save = async (): Promise<boolean> => {
    if (!file || getNodeByPath([...file.path, file.name])?.type !== "file") return saveAs();
    if (isDirty) {
      updateFileContent(file.path, file.name, encode(file.name));
      setSavedShot(current);
    }
    return true;
  };

  useCloseGuard(winId, {
    isDirty: () => isDirty,
    confirmClose: async () => {
      if (!isDirty) return true;
      const answer = await osAskSave("Paint", file?.name ?? "Adsız");
      return answer === "save" ? save() : answer === "discard";
    },
  });

  useWindowShortcuts(winId, (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "z") step(event.shiftKey ? 1 : -1);
    else if (key === "y") step(1);
    else if (key === "s") void (event.shiftKey ? saveAs() : save());
    else return;
    event.preventDefault();
  });

  return (
    <div className="paint-container">
      <div className="paint-toolbar" role="toolbar" aria-label="Paint araçları">
        <div className="paint-tool-group">
          <button
            type="button"
            className="paint-btn"
            onClick={() => step(-1)}
            disabled={history.index === 0}
            aria-label="Geri Al"
            title="Geri Al (Ctrl+Z)"
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            className="paint-btn"
            onClick={() => step(1)}
            disabled={history.index === history.shots.length - 1}
            aria-label="Yinele"
            title="Yinele (Ctrl+Y)"
          >
            <Redo2 size={16} />
          </button>
          <button
            type="button"
            className="paint-btn"
            onClick={clear}
            disabled={current === null}
            aria-label="Tümünü Temizle"
            title="Tümünü Temizle"
          >
            <Trash2 size={16} />
          </button>
          <button
            type="button"
            className="paint-btn"
            onClick={() => void save()}
            aria-label="Kaydet"
            title="Kaydet (Ctrl+S)"
          >
            <Save size={16} style={{ color: "var(--accent-color)" }} />
          </button>
          <button
            type="button"
            className="paint-btn"
            onClick={() => void saveAs()}
            aria-label="Farklı Kaydet"
            title="Farklı Kaydet (Ctrl+Shift+S)"
          >
            <FilePlus size={16} />
          </button>
        </div>

        {TOOLS.map((group) => (
          <div className="paint-tool-group" key={group[0].id}>
            {group.map(({ id, label, Icon }) => (
              <button
                type="button"
                key={id}
                className={`paint-btn ${tool === id ? "active" : ""}`}
                onClick={() => setTool(id)}
                aria-pressed={tool === id}
                aria-label={label}
                title={label}
              >
                <Icon size={16} />
              </button>
            ))}
          </div>
        ))}

        <label className="paint-tool-group paint-size">
          Kalınlık
          <select
            className="paint-size-select"
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
          >
            <option value={2}>İnce (2 px)</option>
            <option value={5}>Normal (5 px)</option>
            <option value={10}>Kalın (10 px)</option>
            <option value={20}>Çok kalın (20 px)</option>
          </select>
        </label>

        <div className="paint-tool-group">
          <div
            className="paint-color-preview-box"
            style={{ backgroundColor: color }}
            role="img"
            aria-label={`Etkin renk: ${colorName}`}
            title={`Etkin renk: ${colorName}`}
          />
          <div className="paint-color-palette" role="group" aria-label="Renkler">
            {PRESET_COLORS.map(([hex, name]) => (
              <button
                type="button"
                key={hex}
                className={`paint-color-dot ${color === hex ? "active" : ""}`}
                style={{ backgroundColor: hex }}
                onClick={() => setColor(hex)}
                aria-pressed={color === hex}
                aria-label={name}
                title={name}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="paint-workspace">
        <canvas
          ref={canvasRef}
          className="paint-canvas"
          width={WIDTH}
          height={HEIGHT}
          role="img"
          aria-label="Çizim tuvali"
          onPointerDown={startStroke}
          onPointerMove={continueStroke}
          onLostPointerCapture={endStroke}
        />
      </div>
    </div>
  );
};

export default PaintApp;
