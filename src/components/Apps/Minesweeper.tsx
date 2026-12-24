import React, { useEffect, useState } from "react";
import "./minesweeper.css";

interface Cell {
  id: number;
  row: number;
  col: number;
  isMine: boolean;
  neighborMines: number;
  isRevealed: boolean;
  isFlagged: boolean;
}

const ROWS = 9;
const COLS = 9;
const TOTAL_MINES = 10;

const createGrid = (): Cell[] =>
  Array.from({ length: ROWS * COLS }, (_, id) => ({
    id,
    row: Math.floor(id / COLS),
    col: id % COLS,
    isMine: false,
    neighborMines: 0,
    isRevealed: false,
    isFlagged: false,
  }));

const getNeighbors = (cell: Cell, grid: Cell[]) =>
  grid.filter(
    (c) =>
      c.id !== cell.id &&
      Math.abs(c.row - cell.row) <= 1 &&
      Math.abs(c.col - cell.col) <= 1,
  );

/** Places mines anywhere but the first cell and its neighbours. */
const placeMines = (startId: number, grid: Cell[]) => {
  const start = grid[startId];
  const candidates = grid.filter(
    (c) => Math.abs(c.row - start.row) > 1 || Math.abs(c.col - start.col) > 1,
  );
  for (let placed = 0; placed < TOTAL_MINES; placed++) {
    const index = Math.floor(Math.random() * candidates.length);
    candidates.splice(index, 1)[0].isMine = true;
  }
  grid.forEach((cell) => {
    cell.neighborMines = getNeighbors(cell, grid).filter((n) => n.isMine).length;
  });
};

const reveal = (cell: Cell, grid: Cell[]) => {
  cell.isRevealed = true;
  if (cell.neighborMines > 0) return;
  getNeighbors(cell, grid).forEach((n) => {
    if (!n.isRevealed && !n.isFlagged) reveal(n, grid);
  });
};

/** Three-digit LED; negatives read "-01" like the original. */
const led = (n: number) =>
  n < 0 ? `-${String(-n).padStart(2, "0")}` : String(n).padStart(3, "0");

const MineGlyph = () => (
  <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
    <path
      d="M10 2v16M2 10h16M4.3 4.3l11.4 11.4M15.7 4.3L4.3 15.7"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <circle cx="10" cy="10" r="5.6" fill="currentColor" />
    <circle cx="8.2" cy="8.2" r="1.5" fill="#fff" />
  </svg>
);

const FlagGlyph = () => (
  <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
    <path d="M11 3v13" stroke="currentColor" strokeWidth="1.6" />
    <path d="M11 3v7.4L3.6 6.7z" fill="#e81123" />
    <path d="M5 17.2h11v-1.6H5z" fill="currentColor" />
  </svg>
);

type GameState = "idle" | "playing" | "won" | "lost";

const FaceGlyph: React.FC<{ state: GameState }> = ({ state }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#ffd93b" stroke="#1b1b1b" strokeWidth="1.2" />
    <g stroke="#1b1b1b" strokeWidth="1.6" strokeLinecap="round" fill="none">
      {state === "lost" ? (
        <path d="M6.8 7.8l3 3M9.8 7.8l-3 3M14.2 7.8l3 3M17.2 7.8l-3 3M8 17.2c2-2.4 6-2.4 8 0" />
      ) : (
        <path d="M7.4 14.4c2 3.2 7.2 3.2 9.2 0" />
      )}
      {state === "won" && (
        <path d="M4 8.6h16M6 8.8h4.4v2.4H7zM13.6 8.8H18l-1 2.4h-3.4z" fill="#1b1b1b" />
      )}
    </g>
    {(state === "idle" || state === "playing") && (
      <g fill="#1b1b1b">
        <circle cx="8.6" cy="9.6" r="1.4" />
        <circle cx="15.4" cy="9.6" r="1.4" />
      </g>
    )}
  </svg>
);

const cellLabel = (cell: Cell) => {
  const place = `${cell.row + 1}. satır ${cell.col + 1}. sütun`;
  if (cell.isRevealed) {
    if (cell.isMine) return `${place}, mayın`;
    return `${place}, ${cell.neighborMines || "boş"}`;
  }
  return `${place}, ${cell.isFlagged ? "bayraklı" : "kapalı"}`;
};

export const MinesweeperApp: React.FC = () => {
  const [grid, setGrid] = useState<Cell[]>(createGrid);
  const [gameState, setGameState] = useState<GameState>("idle");
  const [explodedId, setExplodedId] = useState<number | null>(null);
  const [timer, setTimer] = useState(0);
  const isOver = gameState === "won" || gameState === "lost";
  const minesRemaining = TOTAL_MINES - grid.filter((c) => c.isFlagged).length;

  useEffect(() => {
    if (gameState !== "playing") return;
    const interval = setInterval(
      () => setTimer((t) => Math.min(t + 1, 999)),
      1000,
    );
    return () => clearInterval(interval);
  }, [gameState]);

  const restart = () => {
    setGrid(createGrid());
    setGameState("idle");
    setExplodedId(null);
    setTimer(0);
  };

  const revealCell = (id: number) => {
    if (isOver || grid[id].isRevealed || grid[id].isFlagged) return;
    const next = grid.map((c) => ({ ...c }));
    if (gameState === "idle") {
      placeMines(id, next);
      setGameState("playing");
    }

    if (next[id].isMine) {
      next.forEach((c) => {
        if (c.isMine && !c.isFlagged) c.isRevealed = true;
      });
      setExplodedId(id);
      setGameState("lost");
    } else {
      reveal(next[id], next);
      if (next.every((c) => c.isMine || c.isRevealed)) {
        next.forEach((c) => {
          c.isFlagged = c.isMine;
        });
        setGameState("won");
      }
    }
    setGrid(next);
  };

  const toggleFlag = (id: number) => {
    if (isOver || grid[id].isRevealed) return;
    setGrid(grid.map((c) => (c.id === id ? { ...c, isFlagged: !c.isFlagged } : c)));
  };

  const handleKeyDown = (e: React.KeyboardEvent, cell: Cell) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[
      e.key
    ];
    if (step) {
      e.preventDefault();
      const wraps =
        Math.abs(step) === 1 &&
        Math.floor((cell.id + step) / COLS) !== cell.row;
      if (!wraps) {
        e.currentTarget.parentElement
          ?.querySelector<HTMLElement>(`[data-cell="${cell.id + step}"]`)
          ?.focus();
      }
    } else if (e.key.toLowerCase() === "f") {
      toggleFlag(cell.id);
    }
  };

  return (
    <div className="mines-container">
      <div className="mines-frame">
        <div className="mines-dashboard">
          <div
            className="mines-led-display"
            title="Kalan mayınlar"
            aria-label={`Kalan mayın: ${minesRemaining}`}
          >
            {led(minesRemaining)}
          </div>
          <button
            type="button"
            className="mines-smiley-btn"
            onClick={restart}
            title="Yeni oyun"
            aria-label="Yeni oyun"
          >
            <FaceGlyph state={gameState} />
          </button>
          <div
            className="mines-led-display"
            title="Süre (saniye)"
            aria-label={`Süre: ${timer} saniye`}
          >
            {led(timer)}
          </div>
        </div>

        <div className="mines-grid-box">
          <div className="mines-grid">
            {grid.map((cell) => {
              const wrongFlag =
                gameState === "lost" && cell.isFlagged && !cell.isMine;
              const showsNumber =
                cell.isRevealed && !cell.isMine && cell.neighborMines > 0;
              return (
                <button
                  key={cell.id}
                  type="button"
                  data-cell={cell.id}
                  className={`mines-cell${cell.isRevealed ? " revealed" : ""}${
                    cell.id === explodedId ? " exploded" : ""
                  }${wrongFlag ? " wrong-flag" : ""}`}
                  data-num={showsNumber ? cell.neighborMines : undefined}
                  aria-label={cellLabel(cell)}
                  onClick={() => revealCell(cell.id)}
                  onKeyDown={(e) => handleKeyDown(e, cell)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    toggleFlag(cell.id);
                  }}
                >
                  {cell.isRevealed && cell.isMine ? (
                    <MineGlyph />
                  ) : cell.isFlagged ? (
                    <FlagGlyph />
                  ) : showsNumber ? (
                    cell.neighborMines
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MinesweeperApp;
