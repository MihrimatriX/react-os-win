import React, { useState, useRef, useEffect, useCallback } from "react";
import { X, Plus } from "../Common/FluentIcons";
import {
  CaptionCloseGlyph,
  CaptionMaximizeGlyph,
  CaptionMinimizeGlyph,
  CaptionRestoreGlyph,
} from "../Common/Win11Icons";
import { useFS, type VFSNode } from "../../context/FSContext";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import { AppWindowIcon } from "../Common/Win11Icons";
import { OS_USER, userPath } from "../../osUser";
import { SYSTEM_INFO } from "../../systemInfo";
import { nameProblem } from "../../vfs/vfsOps";
import { formatPath, parseCommand, resolvePath, splitFlags } from "./terminalPath";
import "./terminal.css";

interface ConsoleLine {
  text: string;
  type: "input" | "output" | "error" | "system";
  /** Folder shown in the prompt of an input line. */
  cwd?: string;
  /** Picture drawn in blue in front of the text (neofetch). */
  logo?: string;
}

interface TerminalTab {
  id: string;
  title: string;
  cwd: string[];
  history: ConsoleLine[];
  cmdHistory: string[];
  cmdHistoryIndex: number;
  inputVal: string;
}

const VERSION_LINE = `Microsoft Windows [Sürüm 10.0.${SYSTEM_INFO.build}]`;

const BOOT_LINES = (): ConsoleLine[] => [
  { text: VERSION_LINE, type: "system" },
  { text: "(c) Microsoft Corporation. Tüm hakları saklıdır.", type: "system" },
  { text: "", type: "output" },
  { text: 'Komut listesi için "help" yazın.', type: "system" },
  { text: "", type: "output" },
];

const makeTab = (index: number, cwd = userPath()): TerminalTab => ({
  id: `wt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  title: index === 0 ? "Komut İstemi" : `Komut İstemi ${index + 1}`,
  cwd,
  history: BOOT_LINES(),
  cmdHistory: [],
  cmdHistoryIndex: -1,
  inputVal: "",
});

const HELP: [string, string][] = [
  ["help", "Komut listesi"],
  ["dir, ls [klasör]", "Klasör içeriği"],
  ["cd <klasör>", "Klasör değiştir (.. bir üst klasör)"],
  ["pwd", "Bulunulan klasör"],
  ["mkdir, md <klasör>", "Klasör oluştur"],
  ["type, cat <dosya>", "Dosya içeriğini göster"],
  ["del <dosya>", "Dosyayı kalıcı olarak sil"],
  ["rd [/s] <klasör>", "Klasörü sil (/s: içindekilerle)"],
  ["rm [-r] <ad>", "Dosya veya klasör sil"],
  ["echo <metin>", "Metni yaz"],
  ["whoami", "Kullanıcı"],
  ["hostname", "Bilgisayar adı"],
  ["ver", "Windows sürümü"],
  ["neofetch", "Sistem bilgisi"],
  ["theme", "Açık/koyu tema"],
  ["cls, clear", "Ekranı temizle"],
  ["exit", "Sekmeyi kapat"],
];

const WINDOWS_LOGO = Array.from({ length: 9 }, (_, i) => (i === 4 ? " ".repeat(13) : "██████ ██████"));

const PATH_NOT_FOUND = "Sistem belirtilen yolu bulamıyor.";
const BAD_SYNTAX = "Komut sözdizimi yanlış.";

const byteCount = (text = "") => new TextEncoder().encode(text).length;
const formatBytes = (count: number) => count.toLocaleString("tr-TR");

/** A folder listing in the layout of cmd's `dir`. */
const listFolder = (path: string[], nodes: VFSNode[]): string[] => {
  const folders = nodes.filter((node) => node.type === "dir");
  const files = nodes.filter((node) => node.type !== "dir");
  const total = files.reduce((sum, node) => sum + byteCount(node.content), 0);
  const free = (SYSTEM_INFO.diskTotalGB - SYSTEM_INFO.diskUsedGB) * 1024 ** 3;
  return [
    ` ${formatPath(path)} dizini`,
    "",
    ...nodes
      .toSorted((a, b) => a.name.localeCompare(b.name, "tr"))
      .map((node) => {
        const changed = new Date(node.updatedAt);
        const date = changed.toLocaleDateString("tr-TR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
        const time = changed.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
        const kind =
          node.type === "dir"
            ? "    <DIR>          "
            : node.type === "file"
              ? `${formatBytes(byteCount(node.content)).padStart(18)} `
              : "    <LINK>         ";
        return `${date}  ${time}${kind}${node.name}`;
      }),
    `${String(files.length).padStart(16)} Dosya${formatBytes(total).padStart(18)} bayt`,
    `${String(folders.length).padStart(16)} Dizin${formatBytes(free).padStart(18)} bayt boş`,
  ];
};

interface Props {
  winId: string;
  /** Folder to start in ("Terminalde aç"). */
  params?: { initialPath?: string[] };
}

type TermState = { tabs: TerminalTab[]; activeTabId: string };

export const TerminalApp: React.FC<Props> = ({ winId, params }) => {
  const { fs, createDirectory, deleteNode, getNodeByPath } = useFS();
  const { theme, toggleTheme } = useSystem();
  const {
    windows,
    activeWindowId,
    minimizeWindow,
    maximizeWindow,
    closeWindow,
  } = useWindow();
  const win = windows.find((w) => w.id === winId);
  const isMaximized = Boolean(win?.isMaximized);
  const isWindowActive = activeWindowId === winId && !win?.isMinimized;

  // Combined state (same pattern as ChromeBrowser) — avoids StrictMode
  // desync between tabs[] and activeTabId that silently dropped commands.
  const [{ tabs, activeTabId }, setTerm] = useState<TermState>(() => {
    const start = params?.initialPath;
    const first = makeTab(
      0,
      start?.[0] === "C:" && getNodeByPath(start)?.type === "dir" ? start : undefined,
    );
    return { tabs: [first], activeTabId: first.id };
  });

  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeTab =
    tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null;

  const patchTab = useCallback((id: string, patch: Partial<TerminalTab>) => {
    setTerm((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }, []);

  const setActiveTabId = useCallback((id: string) => {
    setTerm((prev) => ({ ...prev, activeTabId: id }));
  }, []);

  useEffect(() => {
    const body = bodyRef.current;
    if (body) body.scrollTop = body.scrollHeight;
  }, [activeTab?.history, activeTabId]);

  // Focus CLI whenever the window/tab becomes active (after Suspense mount too).
  useEffect(() => {
    if (!isWindowActive) return;
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [isWindowActive, activeTabId, winId]);

  const addTab = () => {
    setTerm((prev) => {
      const next = makeTab(prev.tabs.length);
      return { tabs: [...prev.tabs, next], activeTabId: next.id };
    });
  };

  const closeTab = (id: string) => {
    if (tabs.length === 1) {
      closeWindow(winId);
      return;
    }
    setTerm((prev) => {
      if (prev.tabs.length === 1) return prev;
      const idx = prev.tabs.findIndex((t) => t.id === id);
      const remaining = prev.tabs.filter((t) => t.id !== id);
      const nextActive =
        prev.activeTabId === id
          ? (remaining[Math.max(0, idx - 1)] ?? remaining[0]).id
          : prev.activeTabId;
      return { tabs: remaining, activeTabId: nextActive };
    });
  };

  const runCommand = (raw: string, tabId: string) => {
    const command = raw.trim();

    // Side effects (FS, theme) run here, once; the setTerm updater below stays
    // pure because StrictMode invokes updaters twice.
    const tab = tabs.find((t) => t.id === tabId);
    if (!tab) return;

    const { name: cmdName, rest } = parseCommand(command);
    const outputLines: ConsoleLine[] = [];
    const print = (...lines: string[]) =>
      lines.forEach((text) => outputLines.push({ text, type: "output" }));
    const fail = (text: string) => outputLines.push({ text, type: "error" });
    const resolve = (input: string) => resolvePath(fs, tab.cwd, input, userPath());
    let nextCwd = tab.cwd;
    let clearScreen = false;

    const remove = (input: string, only?: "file" | "dir") => {
      const { flags, target } = splitFlags(input);
      if (!target) return fail(BAD_SYNTAX);
      const { path, node } = resolve(target);
      if (!node) return fail(`${formatPath(path)} bulunamadı.`);
      if (only === "dir" && node.type !== "dir") return fail("Dizin adı geçersiz.");
      if (only === "file" && node.type === "dir") {
        return fail(`"${node.name}" bir klasör. Klasörleri silmek için rd komutunu kullanın.`);
      }
      if (path.every((part, index) => tab.cwd[index] === part)) {
        return fail("Bu klasörün içindeyken klasör silinemez. Önce cd .. ile çıkın.");
      }
      const recursive = flags.some((flag) => /^(\/s|-\w*r\w*)$/.test(flag));
      if (node.type === "dir" && Object.keys(node.children ?? {}).length > 0 && !recursive) {
        const example = only === "dir" ? "rd /s" : "rm -r";
        return fail(`Dizin boş değil. İçindekilerle birlikte silmek için: ${example} "${node.name}"`);
      }
      const problem = deleteNode(path.slice(0, -1), path[path.length - 1], true);
      if (problem) fail(problem);
      else print(`"${node.name}" kalıcı olarak silindi.`);
    };

    switch (cmdName) {
      case "":
        break;

      case "clear":
      case "cls":
        clearScreen = true;
        break;

      case "help":
        print(...HELP.map(([usage, text]) => `  ${usage.padEnd(20)}${text}`));
        break;

      case "echo":
        print(rest);
        break;

      case "whoami":
        print(`${OS_USER.hostname}\\${OS_USER.folderName}`.toLowerCase());
        break;

      case "hostname":
        print(OS_USER.hostname);
        break;

      case "ver":
        print(VERSION_LINE);
        break;

      case "pwd":
        print(formatPath(tab.cwd));
        break;

      case "exit":
        closeTab(tabId);
        return;

      case "theme":
        toggleTheme();
        print(`Tema değiştirildi: ${theme === "dark" ? "Açık" : "Koyu"}`);
        break;

      case "ls":
      case "dir": {
        const { path, node } = resolve(splitFlags(rest).target);
        if (!node) fail(rest ? "Dosya Bulunamadı" : PATH_NOT_FOUND);
        else if (node.type === "dir") print(...listFolder(path, Object.values(node.children ?? {})));
        else print(...listFolder(path.slice(0, -1), [node]));
        break;
      }

      case "cd":
      case "chdir": {
        const { target } = splitFlags(rest);
        const { path, node } = resolve(target);
        if (!target) print(formatPath(tab.cwd));
        else if (!node) fail(path.length === 1 ? "Sistem belirtilen sürücüyü bulamıyor." : PATH_NOT_FOUND);
        else if (node.type !== "dir") fail("Dizin adı geçersiz.");
        else nextCwd = path;
        break;
      }

      case "md":
      case "mkdir": {
        const { target } = splitFlags(rest);
        if (!target) {
          fail(BAD_SYNTAX);
          break;
        }
        const { path, node } = resolve(target);
        if (node) {
          fail(`${formatPath(path)} alt dizini veya dosyası zaten var.`);
          break;
        }
        // Like cmd, also creates the missing folders on the way.
        let depth = path.length - 1;
        while (depth > 0 && !getNodeByPath(path.slice(0, depth))) depth -= 1;
        const missing = path.slice(depth);
        const parentPath = path.slice(0, depth);
        const cwdExists = getNodeByPath(tab.cwd)?.type === "dir";
        if (depth === 0 || !cwdExists || getNodeByPath(parentPath)?.type !== "dir") {
          fail(PATH_NOT_FOUND);
          break;
        }
        const problem = missing
          .map((name, index) => nameProblem(fs, path.slice(0, depth + index), name))
          .find(Boolean);
        if (problem) {
          fail(problem);
          break;
        }
        missing.forEach((name, index) => createDirectory(path.slice(0, depth + index), name));
        print(`${formatPath(path)} klasörü oluşturuldu.`);
        break;
      }

      case "del":
      case "erase":
        remove(rest, "file");
        break;

      case "rd":
      case "rmdir":
        remove(rest, "dir");
        break;

      case "rm":
        remove(rest);
        break;

      case "type":
      case "cat": {
        const { node } = resolve(rest);
        if (!rest) fail(BAD_SYNTAX);
        else if (!node) fail("Sistem belirtilen dosyayı bulamıyor.");
        else if (node.type !== "file") fail(`"${node.name}" bir metin dosyası değil.`);
        else if (node.content?.startsWith("data:")) {
          fail(`"${node.name}" bir metin dosyası değil. Açmak için Dosya Gezgini'ni kullanın.`);
        } else print(node.content || "(Boş dosya)");
        break;
      }

      case "neofetch": {
        const info = [
          OS_USER.promptHost,
          "-".repeat(OS_USER.promptHost.length),
          `Sistem: ${SYSTEM_INFO.os} ${SYSTEM_INFO.version}`,
          `Bilgisayar: ${OS_USER.hostname}`,
          `İşlemci: ${SYSTEM_INFO.cpuShort}`,
          `Ekran kartı: ${SYSTEM_INFO.gpuShort}`,
          `Bellek: ${SYSTEM_INFO.ramGB} GB ${SYSTEM_INFO.ramType}`,
          `Çözünürlük: ${window.innerWidth}x${window.innerHeight}`,
          `Tema: ${theme === "dark" ? "Koyu" : "Açık"}`,
        ];
        info.forEach((text, index) =>
          outputLines.push({ text: `   ${text}`, logo: WINDOWS_LOGO[index], type: "output" }),
        );
        break;
      }

      default:
        fail(
          `'${cmdName}' iç ya da dış komut, çalıştırılabilir program ya da toplu iş dosyası olarak tanınmıyor.`,
        );
    }

    setTerm((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              history: clearScreen
                ? []
                : [
                    ...t.history,
                    { text: command, cwd: formatPath(tab.cwd), type: "input" },
                    ...outputLines,
                  ],
              cwd: nextCwd,
              inputVal: "",
              cmdHistory: command ? [...t.cmdHistory, command] : t.cmdHistory,
              cmdHistoryIndex: -1,
            }
          : t,
      ),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    runCommand(activeTab.inputVal, activeTab.id);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!activeTab) return;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const hist = activeTab.cmdHistory;
      if (hist.length === 0) return;
      const next =
        activeTab.cmdHistoryIndex < 0
          ? hist.length - 1
          : Math.max(0, activeTab.cmdHistoryIndex - 1);
      patchTab(activeTab.id, {
        cmdHistoryIndex: next,
        inputVal: hist[next],
      });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const hist = activeTab.cmdHistory;
      if (activeTab.cmdHistoryIndex < 0) return;
      const next = activeTab.cmdHistoryIndex + 1;
      if (next >= hist.length) {
        patchTab(activeTab.id, { cmdHistoryIndex: -1, inputVal: "" });
      } else {
        patchTab(activeTab.id, {
          cmdHistoryIndex: next,
          inputVal: hist[next],
        });
      }
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      patchTab(activeTab.id, { history: [] });
    }
  };

  const handleTabShortcut = (e: React.KeyboardEvent) => {
    if (!e.ctrlKey || !e.shiftKey) return;
    // With Shift held, e.key is the capital letter.
    const key = e.key.toLowerCase();
    if (key === "t") {
      e.preventDefault();
      addTab();
    } else if (key === "w") {
      e.preventDefault();
      closeTab(activeTabId);
    }
  };

  const focusInput = (e?: React.MouseEvent) => {
    // Don't steal focus from tab/window chrome buttons
    const t = e?.target as HTMLElement | undefined;
    if (t?.closest("button, a, input")) return;
    // …nor drop the text the user has just selected in the output.
    if (window.getSelection()?.toString()) return;
    inputRef.current?.focus({ preventScroll: true });
  };

  if (!activeTab) return null;

  return (
    <div
      className="wt-root"
      data-win-id={winId}
      onClick={focusInput}
      onKeyDown={handleTabShortcut}
    >
      <div
        className="wt-tabstrip wt-caption-drag"
        onMouseDown={(e) => {
          // Dragging or clicking the caption leaves the caret in the prompt.
          if (!(e.target as HTMLElement).closest("button")) e.preventDefault();
        }}
      >
        <div className="wt-tabs">
          {tabs.map((tab) => (
            <div key={tab.id} className={`wt-tab ${tab.id === activeTabId ? "active" : ""}`}>
              <button
                type="button"
                className="wt-tab-select"
                aria-current={tab.id === activeTabId}
                onClick={() => setActiveTabId(tab.id)}
                title={tab.title}
              >
                <span className="wt-tab-icon">
                  <AppWindowIcon appId="cmd" size={14} />
                </span>
                <span className="wt-tab-title">{tab.title}</span>
              </button>
              <button
                type="button"
                className="wt-tab-close"
                onClick={() => closeTab(tab.id)}
                aria-label={`${tab.title} sekmesini kapat`}
                title="Sekmeyi kapat"
              >
                <X size={11} strokeWidth={2.25} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="wt-new-tab"
            onClick={addTab}
            aria-label="Yeni sekme"
            title="Yeni sekme"
          >
            <Plus size={14} strokeWidth={2.25} />
          </button>
        </div>

        <div
          className="wt-window-controls"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="wt-win-btn"
            title="Küçült"
            onClick={() => minimizeWindow(winId)}
          >
            <CaptionMinimizeGlyph />
          </button>
          <button
            type="button"
            className="wt-win-btn"
            title={isMaximized ? "Önceki Boyut" : "Ekranı Kapla"}
            onClick={() => maximizeWindow(winId)}
          >
            {isMaximized ? <CaptionRestoreGlyph /> : <CaptionMaximizeGlyph />}
          </button>
          <button
            type="button"
            className="wt-win-btn wt-win-btn--close"
            title="Kapat"
            onClick={() => closeWindow(winId)}
          >
            <CaptionCloseGlyph />
          </button>
        </div>
      </div>

      <div className="wt-body" ref={bodyRef}>
        <div className="wt-history" role="log">
          {activeTab.history.map((line, idx) => (
            <div key={idx} className={`wt-line type-${line.type}`}>
              {line.type === "input" ? (
                <>
                  <Prompt cwd={line.cwd ?? ""} />
                  {line.text}
                </>
              ) : (
                <>
                  {line.logo && <span className="wt-logo">{line.logo}</span>}
                  {line.text}
                </>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="wt-input-row">
          <Prompt cwd={formatPath(activeTab.cwd)} />
          <input
            ref={inputRef}
            type="text"
            value={activeTab.inputVal}
            onChange={(e) =>
              patchTab(activeTab.id, {
                inputVal: e.target.value,
                cmdHistoryIndex: -1,
              })
            }
            onKeyDown={handleKeyDown}
            className="wt-input"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Terminal komut girişi"
          />
        </form>
      </div>
    </div>
  );
};

const Prompt: React.FC<{ cwd: string }> = ({ cwd }) => (
  <span className="wt-prompt">
    <span className="wt-prompt-host">{OS_USER.promptHost}</span>{" "}
    <span className="wt-prompt-path">{cwd}</span>
    <span className="wt-prompt-gt">&gt;</span>
  </span>
);

export default TerminalApp;
