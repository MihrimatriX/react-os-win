import React, { useEffect, useEffectEvent, useState } from "react";
import { useWindow } from "../../context/WindowContext";
import { Backspace, History, Trash2 } from "../Common/FluentIcons";
import {
  backspace,
  chooseOp,
  clearEntry,
  equals,
  equationToDisplay,
  initialCalc,
  inputDigit,
  negate,
  percent,
  toDisplay,
  unary,
  type CalcState,
  type Op,
} from "./calculatorLogic";
import "./calculator.css";

interface HistoryEntry {
  equation: string;
  result: string;
}

const displaySize = (length: number) =>
  length > 19 ? 22 : length > 14 ? 28 : length > 11 ? 34 : 42;

export const CalculatorApp: React.FC<{ winId?: string }> = ({ winId }) => {
  const { activeWindowId } = useWindow();
  const [calc, setCalc] = useState<CalcState>(initialCalc);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const press = (step: (s: CalcState) => CalcState) => () => setCalc(step);
  const digit = (d: string) => press((s) => inputDigit(s, d));
  const display = toDisplay(calc.entry);
  const equation = equationToDisplay(calc.equation);

  const pressEquals = () => {
    const next = equals(calc);
    setCalc(next);
    if (next.equation.endsWith("=")) {
      const entry = { equation: next.equation, result: next.entry };
      setHistory((list) => [entry, ...list].slice(0, 30));
    }
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as Element | null)?.closest?.("input, textarea, select")) return;
    const { key } = e;
    if (/^[0-9]$/.test(key)) setCalc((s) => inputDigit(s, key));
    else if (key === "," || key === ".") setCalc((s) => inputDigit(s, "."));
    else if (/^[-+*/]$/.test(key)) setCalc((s) => chooseOp(s, key as Op));
    else if (key === "%") setCalc(percent);
    else if (key === "Enter" || key === "=") pressEquals();
    else if (key === "Backspace") setCalc(backspace);
    else if (key === "Delete") setCalc(clearEntry);
    else if (key === "Escape") setCalc(initialCalc);
    else return;
    // Enter must not also press whichever key was clicked last.
    e.preventDefault();
  });

  const isActive = activeWindowId === winId;
  useEffect(() => {
    if (!isActive) return;
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isActive]);

  return (
    <div className="calc-container">
      <div className="calc-menubar">
        <span className="calc-mode-label">Standart</span>
        <button
          type="button"
          className="calc-history-btn"
          title="Geçmiş"
          aria-label="Geçmiş"
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((open) => !open)}
        >
          <History size={18} />
        </button>
      </div>

      <div className="calc-screen">
        <div className="calc-equation">{equation || "\u00a0"}</div>
        <div
          className="calc-display"
          title={display}
          style={{ fontSize: displaySize(display.length) }}
        >
          {display}
        </div>
      </div>

      {historyOpen && (
        <div className="calc-history" role="region" aria-label="Geçmiş">
          {history.length === 0 ? (
            <p className="calc-history-empty">Henüz geçmiş yok.</p>
          ) : (
            <>
              <div className="calc-history-list">
                {history.map((item, index) => (
                  <button
                    key={history.length - index}
                    type="button"
                    className="calc-history-item"
                    onClick={() => {
                      setCalc({ ...initialCalc, entry: item.result, mode: "result" });
                      setHistoryOpen(false);
                    }}
                  >
                    <span>{equationToDisplay(item.equation)}</span>
                    <strong>{toDisplay(item.result)}</strong>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="calc-history-btn"
                title="Geçmişi temizle"
                aria-label="Geçmişi temizle"
                onClick={() => setHistory([])}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      )}

      <div className="calc-keys" inert={historyOpen}>
        <button className="calc-btn fn-btn" onClick={press(percent)}>
          %
        </button>
        <button className="calc-btn fn-btn" onClick={press(clearEntry)}>
          CE
        </button>
        <button className="calc-btn fn-btn" onClick={() => setCalc(initialCalc)}>
          C
        </button>
        <button
          className="calc-btn fn-btn"
          onClick={press(backspace)}
          aria-label="Geri sil"
        >
          <Backspace size={18} />
        </button>

        <button
          className="calc-btn fn-btn"
          onClick={press((s) => unary(s, (n) => 1 / n))}
        >
          ¹⁄ₓ
        </button>
        <button
          className="calc-btn fn-btn"
          onClick={press((s) => unary(s, (n) => n * n))}
        >
          x²
        </button>
        <button
          className="calc-btn fn-btn"
          onClick={press((s) => unary(s, Math.sqrt))}
        >
          √x
        </button>
        <button className="calc-btn op-btn" onClick={press((s) => chooseOp(s, "/"))}>
          ÷
        </button>

        <button className="calc-btn digit-btn" onClick={digit("7")}>
          7
        </button>
        <button className="calc-btn digit-btn" onClick={digit("8")}>
          8
        </button>
        <button className="calc-btn digit-btn" onClick={digit("9")}>
          9
        </button>
        <button className="calc-btn op-btn" onClick={press((s) => chooseOp(s, "*"))}>
          ×
        </button>

        <button className="calc-btn digit-btn" onClick={digit("4")}>
          4
        </button>
        <button className="calc-btn digit-btn" onClick={digit("5")}>
          5
        </button>
        <button className="calc-btn digit-btn" onClick={digit("6")}>
          6
        </button>
        <button className="calc-btn op-btn" onClick={press((s) => chooseOp(s, "-"))}>
          −
        </button>

        <button className="calc-btn digit-btn" onClick={digit("1")}>
          1
        </button>
        <button className="calc-btn digit-btn" onClick={digit("2")}>
          2
        </button>
        <button className="calc-btn digit-btn" onClick={digit("3")}>
          3
        </button>
        <button className="calc-btn op-btn" onClick={press((s) => chooseOp(s, "+"))}>
          +
        </button>

        <button className="calc-btn digit-btn" onClick={press(negate)}>
          +/−
        </button>
        <button className="calc-btn digit-btn" onClick={digit("0")}>
          0
        </button>
        <button className="calc-btn digit-btn" onClick={digit(".")}>
          ,
        </button>
        <button className="calc-btn equal-btn" onClick={pressEquals}>
          =
        </button>
      </div>
    </div>
  );
};
export default CalculatorApp;
