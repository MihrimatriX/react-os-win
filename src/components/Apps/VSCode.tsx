import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import { useFS, type VFSNode } from "../../context/FSContext";
import { useWindow } from "../../context/WindowContext";
import { useCloseGuard } from "../../closeGuards";
import { osAskSave, osConfirm } from "../../dialogs";
import { userPath } from "../../osUser";
import { osSaveAs } from "../../saveAs";
import { foldForSearch } from "../../turkish";
import { fileAppId } from "../Desktop/openNode";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  FileCode,
  Files,
  Folder,
  Play,
  Plus,
  Save,
  Search,
  X,
} from "../Common/FluentIcons";
import { MenuBar, type MenuDef } from "./notepad/MenuBar";
import { caretPosition } from "./notepad/textSearch";
import { useWindowShortcuts } from "./useWindowShortcuts";
import { buildPreview } from "./vscodePreview";
import "./notepad.css";
import "./vscode.css";

const APP_NAME = "Visual Studio Code";
/** Must match the line-height in vscode.css. */
const LINE_HEIGHT = 20;

const WORKSPACE = [
  { name: "Masaüstü", path: userPath("Desktop") },
  { name: "Belgeler", path: userPath("Documents") },
];

const fileColor = (name: string) => {
  if (/\.html?$/i.test(name)) return "#e37933";
  if (/\.(css|tsx?|md)$/i.test(name)) return "#519aba";
  if (/\.(jsx?|json)$/i.test(name)) return "#b89b00";
  return undefined;
};

const langLabel = (name: string) => {
  if (/\.html?$/i.test(name)) return "HTML";
  if (/\.css$/i.test(name)) return "CSS";
  if (/\.jsx?$/i.test(name)) return "JavaScript";
  if (/\.tsx?$/i.test(name)) return "TypeScript";
  if (/\.json$/i.test(name)) return "JSON";
  if (/\.md$/i.test(name)) return "Markdown";
  return "Düz Metin";
};

interface VSCodeTab {
  /** Stays the same when the file is saved under another name. */
  id: number;
  fileName: string;
  filePath: string[];
  /** The stored text the draft started from; tells whether another app changed it. */
  base: string;
  /** Unsaved text; null while the tab simply shows the stored file. */
  draft: string | null;
  caret: { line: number; column: number };
}

interface VSCodeProps {
  winId: string;
  params?: {
    fileName?: string;
    content?: string;
    filePath?: string[];
  };
}

const fileKey = (filePath: string[], fileName: string) => JSON.stringify([...filePath, fileName]);
const shows = (tab: VSCodeTab, filePath: string[], fileName: string) =>
  fileKey(tab.filePath, tab.fileName) === fileKey(filePath, fileName);

let lastTabId = 0;
const makeTab = (filePath: string[], fileName: string, base: string): VSCodeTab => ({
  id: ++lastTabId,
  fileName,
  filePath,
  base,
  draft: null,
  caret: { line: 1, column: 1 },
});

interface CodeEditorProps {
  fileName: string;
  value: string;
  hidden: boolean;
  isWindowActive: boolean;
  /** Line to select, from a search result; a new object selects again. */
  reveal: { line: number } | null;
  onChange: (text: string) => void;
  onCaret: (caret: VSCodeTab["caret"]) => void;
}

const CodeEditor: React.FC<CodeEditorProps> = ({
  fileName,
  value,
  hidden,
  isWindowActive,
  reveal,
  onChange,
  onCaret,
}) => {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLPreElement>(null);

  const reportCaret = () => {
    const text = textRef.current;
    if (text) onCaret(caretPosition(text.value, text.selectionEnd));
  };

  const focusEditor = useEffectEvent(() => {
    if (isWindowActive) textRef.current?.focus({ preventScroll: true });
  });
  useEffect(() => {
    if (!hidden) focusEditor();
  }, [hidden]);

  const showLine = useEffectEvent((line: number) => {
    const text = textRef.current;
    if (!text) return;
    const lines = text.value.split("\n");
    const start = lines.slice(0, line - 1).reduce((sum, item) => sum + item.length + 1, 0);
    text.focus({ preventScroll: true });
    text.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    text.scrollTop = Math.max(0, (line - 4) * LINE_HEIGHT);
    reportCaret();
  });
  useEffect(() => {
    if (reveal) showLine(reveal.line);
  }, [reveal]);

  return (
    <div className="vscode-text-pane" hidden={hidden}>
      <pre className="vscode-line-numbers" ref={gutterRef} aria-hidden="true">
        {Array.from({ length: value.split("\n").length }, (_, index) => index + 1).join("\n")}
      </pre>
      <textarea
        ref={textRef}
        className="vscode-textarea"
        value={value}
        wrap="off"
        spellCheck={false}
        aria-label={`${fileName} içeriği`}
        onScroll={(event) => {
          if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop;
        }}
        onChange={(event) => {
          onChange(event.target.value);
          reportCaret();
        }}
        onSelect={reportCaret}
        onKeyUp={reportCaret}
        onClick={reportCaret}
        onKeyDown={(event) => {
          // Tab indents; Shift+Tab still leaves the editor by keyboard.
          if (event.key !== "Tab" || event.shiftKey || event.ctrlKey || event.altKey) return;
          event.preventDefault();
          document.execCommand("insertText", false, "  ");
        }}
      />
    </div>
  );
};

export const VSCodeApp: React.FC<VSCodeProps> = ({ winId, params }) => {
  const { createFile, updateFileContent, getNodeByPath } = useFS();
  const { activeWindowId, openApp, closeWindow } = useWindow();

  const [tabs, setTabs] = useState<VSCodeTab[]>(() => {
    if (!params?.fileName || !params.filePath) return [];
    const node = getNodeByPath([...params.filePath, params.fileName]);
    return node?.type === "file"
      ? [makeTab(params.filePath, params.fileName, node.content ?? "")]
      : [];
  });
  const [activeId, setActiveId] = useState<number | null>(() => tabs[0]?.id ?? null);
  const [sidePanel, setSidePanel] = useState<"explorer" | "search" | null>("explorer");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [reveal, setReveal] = useState<{ id: number; line: number } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [preview, setPreview] = useState<{ doc: string; run: number } | null>(null);

  const activeTab = tabs.find((tab) => tab.id === activeId) ?? null;

  const storedText = (tab: VSCodeTab): string | null => {
    const node = getNodeByPath([...tab.filePath, tab.fileName]);
    return node?.type === "file" ? (node.content ?? "") : null;
  };
  // A tab without edits follows the file, as VS Code reloads clean files.
  const textOf = (tab: VSCodeTab) => tab.draft ?? storedText(tab) ?? tab.base;
  const isDirty = (tab: VSCodeTab) => tab.draft !== null;

  const patchTab = (id: number, patch: (tab: VSCodeTab) => Partial<VSCodeTab>) =>
    setTabs((prev) => prev.map((tab) => (tab.id === id ? { ...tab, ...patch(tab) } : tab)));

  const editTab = (id: number, text: string) =>
    patchTab(id, (tab) => {
      const base = tab.draft === null ? textOf(tab) : tab.base;
      return { base, draft: text === base ? null : text };
    });

  // ── Files ───────────────────────────────────────────────────────────────
  const filesIn = (path: string[]): VFSNode[] =>
    Object.values(getNodeByPath(path)?.children ?? {})
      .filter((node) => node.type === "file" && fileAppId(node.name) !== "imageviewer")
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));

  const openFile = (filePath: string[], fileName: string, line?: number) => {
    let tab = tabs.find((item) => shows(item, filePath, fileName));
    if (!tab) {
      const node = getNodeByPath([...filePath, fileName]);
      if (node?.type !== "file") return;
      const opened = makeTab(filePath, fileName, node.content ?? "");
      setTabs((prev) => [...prev, opened]);
      tab = opened;
    }
    setActiveId(tab.id);
    if (line !== undefined) setReveal({ id: tab.id, line });
  };

  /** Asks where to store a text; resolves with the tab that now shows it. */
  const storeAs = async (title: string, name: string, folder: string[], text: (name: string) => string) => {
    const target = await osSaveAs({ title, name, folder, extension: ".txt", getNodeByPath });
    if (!target) return null;
    const content = text(target.name);
    if (target.exists) updateFileContent(target.path, target.name, content);
    else createFile(target.path, target.name, content);
    return makeTab(target.path, target.name, content);
  };

  const newFile = async (folder: string[]) => {
    const tab = await storeAs("Yeni dosya", "sayfa.html", folder, (name) =>
      /\.html?$/i.test(name) ? "<!-- Yeni kod dosyası -->\n" : "",
    );
    if (!tab) return;
    setTabs((prev) => [...prev.filter((item) => !shows(item, tab.filePath, tab.fileName)), tab]);
    setActiveId(tab.id);
  };

  const saveTabAs = async (tab: VSCodeTab): Promise<boolean> => {
    const saved = await storeAs("Farklı kaydet", tab.fileName, tab.filePath, () => textOf(tab));
    if (!saved) return false;
    setTabs((prev) =>
      prev
        .filter((item) => item.id === tab.id || !shows(item, saved.filePath, saved.fileName))
        .map((item) => (item.id === tab.id ? { ...saved, id: tab.id, caret: item.caret } : item)),
    );
    setActiveId(tab.id);
    return true;
  };

  /** Resolves true once the text is stored. */
  const saveTab = async (tab: VSCodeTab): Promise<boolean> => {
    const text = textOf(tab);
    const stored = storedText(tab);
    if (stored !== null) {
      if (!isDirty(tab)) return true;
      if (stored !== tab.base && stored !== text) {
        const overwrite = await osConfirm({
          title: `"${tab.fileName}" başka bir uygulamada değiştirildi`,
          body: "Kaydederseniz oradaki değişiklikler kaybolur. Dosyanın üzerine yazılsın mı?",
          confirmLabel: "Üzerine yaz",
        });
        if (!overwrite) return false;
      }
      updateFileContent(tab.filePath, tab.fileName, text);
    } else {
      // Its folder is gone or the name now belongs to something else.
      const isTaken = getNodeByPath([...tab.filePath, tab.fileName]) !== null;
      if (isTaken || getNodeByPath(tab.filePath)?.type !== "dir") return saveTabAs(tab);
      const recreate = await osConfirm({
        title: `"${tab.fileName}" silinmiş veya taşınmış`,
        body: "Dosya aynı konumda yeniden oluşturulsun mu?",
        confirmLabel: "Yeniden oluştur",
      });
      if (!recreate) return false;
      createFile(tab.filePath, tab.fileName, text);
    }
    patchTab(tab.id, () => ({ base: text, draft: null }));
    return true;
  };

  /** Asks about unsaved text; resolves true when the tab may go. */
  const mayDrop = async (tab: VSCodeTab): Promise<boolean> => {
    if (!isDirty(tab)) return true;
    setActiveId(tab.id);
    const answer = await osAskSave(APP_NAME, tab.fileName);
    return answer === "save" ? saveTab(tab) : answer === "discard";
  };

  const closeTab = async (id: number) => {
    const index = tabs.findIndex((tab) => tab.id === id);
    if (index < 0) return;
    // Asking about unsaved text brings its tab to the front.
    const wasShown = id === activeId || isDirty(tabs[index]);
    if (!(await mayDrop(tabs[index]))) return;
    const rest = tabs.filter((tab) => tab.id !== id);
    setTabs((prev) => prev.filter((tab) => tab.id !== id));
    if (wasShown) setActiveId(rest[Math.min(index, rest.length - 1)]?.id ?? null);
    if (rest.length === 0) setPreview(null);
  };

  const saveAll = async () => {
    for (const tab of tabs.filter(isDirty)) {
      if (!(await saveTab(tab))) return;
    }
  };

  useCloseGuard(winId, {
    isDirty: () => tabs.some(isDirty),
    confirmClose: async () => {
      for (const tab of tabs) {
        if (!(await mayDrop(tab))) return false;
      }
      return true;
    },
  });

  // ── Commands ────────────────────────────────────────────────────────────
  const runCode = () => {
    if (!activeTab) return;
    const doc = buildPreview(activeTab.fileName, textOf(activeTab));
    setPreview((prev) => ({ doc, run: (prev?.run ?? 0) + 1 }));
    setPreviewOpen(true);
  };

  const withEditor = (command: (editor: HTMLTextAreaElement) => void) => {
    const editor = document.querySelector<HTMLTextAreaElement>(
      `[data-window-id="${winId}"] .vscode-text-pane:not([hidden]) textarea`,
    );
    if (!editor) return;
    editor.focus({ preventScroll: true });
    command(editor);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) withEditor(() => document.execCommand("insertText", false, text));
    } catch {
      /* clipboard read blocked: nothing to paste */
    }
  };

  const togglePanel = (panel: "explorer" | "search") =>
    setSidePanel((current) => (current === panel ? null : panel));

  const currentFolder = activeTab?.filePath ?? WORKSPACE[0].path;
  const disabled = !activeTab;
  const editorCommand = (label: string, shortcut: string, command: string) => ({
    label,
    shortcut,
    disabled,
    onSelect: () => withEditor(() => document.execCommand(command)),
  });

  const menus: MenuDef[] = [
    {
      label: "Dosya",
      entries: [
        { label: "Yeni Dosya…", onSelect: () => void newFile(currentFolder) },
        "separator",
        {
          label: "Kaydet",
          shortcut: "Ctrl+S",
          disabled,
          onSelect: () => activeTab && void saveTab(activeTab),
        },
        {
          label: "Farklı Kaydet…",
          shortcut: "Ctrl+Shift+S",
          disabled,
          onSelect: () => activeTab && void saveTabAs(activeTab),
        },
        { label: "Tümünü Kaydet", disabled: !tabs.some(isDirty), onSelect: () => void saveAll() },
        "separator",
        {
          label: "Düzenleyiciyi Kapat",
          disabled,
          onSelect: () => activeTab && void closeTab(activeTab.id),
        },
        { label: "Pencereyi Kapat", onSelect: () => closeWindow(winId) },
      ],
    },
    {
      label: "Düzen",
      entries: [
        editorCommand("Geri Al", "Ctrl+Z", "undo"),
        editorCommand("Yinele", "Ctrl+Y", "redo"),
        "separator",
        editorCommand("Kes", "Ctrl+X", "cut"),
        editorCommand("Kopyala", "Ctrl+C", "copy"),
        { label: "Yapıştır", shortcut: "Ctrl+V", disabled, onSelect: () => void paste() },
        "separator",
        editorCommand("Tümünü Seç", "Ctrl+A", "selectAll"),
        { label: "Dosyalarda Bul", shortcut: "Ctrl+Shift+F", onSelect: () => setSidePanel("search") },
      ],
    },
    {
      label: "Görünüm",
      entries: [
        { label: "Gezgin", checked: sidePanel === "explorer", onSelect: () => togglePanel("explorer") },
        { label: "Ara", checked: sidePanel === "search", onSelect: () => togglePanel("search") },
        { label: "Önizleme", checked: previewOpen, onSelect: () => setPreviewOpen((open) => !open) },
      ],
    },
    {
      label: "Çalıştır",
      entries: [{ label: "Kodu Çalıştır", shortcut: "F5", disabled, onSelect: runCode }],
    },
    {
      label: "Terminal",
      entries: [
        { label: "Yeni Terminal", onSelect: () => openApp("cmd", { initialPath: currentFolder }) },
      ],
    },
  ];

  useWindowShortcuts(winId, (event) => {
    const key = event.key.toLowerCase();
    const run = (command: () => void) => {
      event.preventDefault();
      command();
    };
    if (event.key === "F5") return run(runCode);
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (key === "s") {
      return run(() => activeTab && void (event.shiftKey ? saveTabAs : saveTab)(activeTab));
    }
    if (key === "f" && event.shiftKey) return run(() => setSidePanel("search"));
    if (key === "e" && event.shiftKey) return run(() => setSidePanel("explorer"));
    if (key === "b" && !event.shiftKey) {
      return run(() => setSidePanel((panel) => (panel ? null : "explorer")));
    }
  });

  // ── Search ──────────────────────────────────────────────────────────────
  const needle = foldForSearch(query.trim());
  const results =
    sidePanel === "search" && needle
      ? WORKSPACE.flatMap(({ path }) =>
          filesIn(path).map((file) => {
            const open = tabs.find((tab) => shows(tab, path, file.name));
            const lines = (open ? textOf(open) : (file.content ?? ""))
              .split("\n")
              .map((line, index) => ({ line: index + 1, text: line.trim() }))
              .filter((item) => foldForSearch(item.text).includes(needle));
            return { path, name: file.name, lines };
          }),
        ).filter((result) => result.lines.length > 0)
      : [];

  return (
    <div className="vscode-container">
      <div className="vscode-titlebar">
        <MenuBar menus={menus} />
        {activeTab && (
          <div className="vscode-titlebar-actions">
            <button
              type="button"
              className="vscode-tool-btn"
              onClick={() => void saveTab(activeTab)}
              aria-label="Kaydet"
              title="Kaydet (Ctrl+S)"
            >
              <Save size={14} />
            </button>
            <button
              type="button"
              className="vscode-tool-btn run"
              onClick={runCode}
              aria-label="Çalıştır"
              title="Çalıştır (F5)"
            >
              <Play size={13} fill="currentColor" />
              <span>Çalıştır</span>
            </button>
          </div>
        )}
      </div>

      <div className="vscode-body">
        <div className="vscode-actionbar">
          <button
            type="button"
            className={`vscode-actionbar-btn ${sidePanel === "explorer" ? "active" : ""}`}
            aria-pressed={sidePanel === "explorer"}
            aria-label="Gezgin"
            title="Gezgin (Ctrl+Shift+E)"
            onClick={() => togglePanel("explorer")}
          >
            <Files size={22} />
          </button>
          <button
            type="button"
            className={`vscode-actionbar-btn ${sidePanel === "search" ? "active" : ""}`}
            aria-pressed={sidePanel === "search"}
            aria-label="Ara"
            title="Ara (Ctrl+Shift+F)"
            onClick={() => togglePanel("search")}
          >
            <Search size={22} />
          </button>
        </div>

        {sidePanel === "explorer" && (
          <div className="vscode-sidebar">
            <div className="vscode-sidebar-header">Gezgin</div>
            <div className="vscode-file-tree">
              {WORKSPACE.map((folder) => {
                const isOpen = !collapsed.includes(folder.name);
                const files = filesIn(folder.path);
                return (
                  <div key={folder.name} className="tree-folder-group">
                    <div className="tree-folder-header">
                      <button
                        type="button"
                        className="tree-folder-toggle"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setCollapsed((prev) =>
                            isOpen ? [...prev, folder.name] : prev.filter((name) => name !== folder.name),
                          )
                        }
                      >
                        {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        <Folder size={14} className="tree-folder-icon" />
                        <span>{folder.name}</span>
                      </button>
                      <button
                        type="button"
                        className="vscode-sidebar-action-btn"
                        onClick={() => void newFile(folder.path)}
                        aria-label={`${folder.name} klasöründe yeni dosya`}
                        title="Yeni Dosya"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    {isOpen &&
                      files.map((file) => {
                        const isActive = !!activeTab && shows(activeTab, folder.path, file.name);
                        return (
                          <button
                            type="button"
                            key={file.name}
                            className={`tree-file-item ${isActive ? "active" : ""}`}
                            aria-current={isActive || undefined}
                            title={file.name}
                            onClick={() => openFile(folder.path, file.name)}
                          >
                            <FileCode size={14} style={{ color: fileColor(file.name) }} />
                            <span>{file.name}</span>
                          </button>
                        );
                      })}
                    {isOpen && files.length === 0 && (
                      <p className="vscode-sidebar-note">Bu klasörde metin dosyası yok.</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {sidePanel === "search" && (
          <div className="vscode-sidebar">
            <div className="vscode-sidebar-header">Ara</div>
            <input
              type="search"
              className="vscode-search-input"
              autoFocus
              aria-label="Dosyalarda ara"
              placeholder="Dosyalarda ara"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="vscode-file-tree" role="region" aria-label="Arama sonuçları">
              {needle && results.length === 0 && (
                <p className="vscode-sidebar-note" role="status">
                  Sonuç bulunamadı.
                </p>
              )}
              {results.map((result) => (
                <div key={fileKey(result.path, result.name)} className="tree-folder-group">
                  <div className="search-file-name">
                    <FileCode size={14} style={{ color: fileColor(result.name) }} />
                    <span>{result.name}</span>
                    <span className="search-count">{result.lines.length}</span>
                  </div>
                  {result.lines.map((item) => (
                    <button
                      type="button"
                      key={item.line}
                      className="tree-file-item"
                      title={`Satır ${item.line}: ${item.text}`}
                      onClick={() => openFile(result.path, result.name, item.line)}
                    >
                      <span className="search-line">{item.line}</span>
                      <span>{item.text}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="vscode-editor-pane">
          {tabs.length > 0 ? (
            <div className="vscode-tabs-bar" role="tablist" aria-label="Açık dosyalar">
              {tabs.map((tab, index) => (
                <div
                  key={tab.id}
                  role="tab"
                  aria-selected={tab.id === activeId}
                  aria-label={isDirty(tab) ? `${tab.fileName}, kaydedilmedi` : tab.fileName}
                  tabIndex={tab.id === activeId ? 0 : -1}
                  title={[...tab.filePath, tab.fileName].join("\\")}
                  className={`vscode-tab${tab.id === activeId ? " active" : ""}${isDirty(tab) ? " dirty" : ""}`}
                  onClick={() => setActiveId(tab.id)}
                  onAuxClick={(event) => {
                    if (event.button === 1) void closeTab(tab.id);
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                      const step = event.key === "ArrowRight" ? 1 : -1;
                      setActiveId(tabs[(index + step + tabs.length) % tabs.length].id);
                    } else if (event.key === "Delete") {
                      void closeTab(tab.id);
                    }
                  }}
                >
                  <FileCode size={14} style={{ color: fileColor(tab.fileName) }} />
                  <span>{tab.fileName}</span>
                  <button
                    type="button"
                    className="tab-close"
                    aria-label={`${tab.fileName} sekmesini kapat`}
                    onClick={(event) => {
                      event.stopPropagation();
                      void closeTab(tab.id);
                    }}
                  >
                    <X size={12} />
                    <span className="tab-dot" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="vscode-tabs-bar">
              <div className="vscode-tab placeholder">Hoş Geldiniz</div>
            </div>
          )}

          {tabs.map((tab) => (
            <CodeEditor
              key={tab.id}
              fileName={tab.fileName}
              value={textOf(tab)}
              hidden={tab.id !== activeId}
              isWindowActive={activeWindowId === winId}
              reveal={reveal?.id === tab.id ? reveal : null}
              onChange={(text) => editTab(tab.id, text)}
              onCaret={(caret) => patchTab(tab.id, () => ({ caret }))}
            />
          ))}
          {!activeTab && (
            <div className="preview-empty-state editor-welcome">
              <div className="welcome-brand">Visual Studio Code</div>
              <p>Soldaki Gezgin'den bir dosya açın veya yeni bir dosya oluşturun.</p>
              <button
                type="button"
                className="vscode-tool-btn run"
                onClick={() => void newFile(WORKSPACE[0].path)}
              >
                <Plus size={14} />
                <span>Yeni Dosya</span>
              </button>
              <div className="welcome-shortcuts">
                <span>
                  <kbd>Ctrl</kbd> + <kbd>S</kbd> Kaydet
                </span>
                <span>
                  <kbd>F5</kbd> Kodu Çalıştır
                </span>
              </div>
            </div>
          )}
        </div>

        {previewOpen && (
          <div className="vscode-preview-pane">
            <div className="preview-header">
              <span className="preview-title">Önizleme</span>
              <button
                type="button"
                className="vscode-sidebar-action-btn"
                aria-label="Önizlemeyi kapat"
                title="Önizlemeyi kapat"
                onClick={() => setPreviewOpen(false)}
              >
                <X size={14} />
              </button>
            </div>
            {preview ? (
              // Without allow-same-origin the previewed code cannot reach this page.
              <iframe
                key={preview.run}
                className="preview-iframe"
                srcDoc={preview.doc}
                title="Kod önizlemesi"
                sandbox="allow-scripts"
              />
            ) : (
              <div className="preview-empty-state">
                <AlertCircle size={28} className="preview-empty-icon" />
                <p>
                  {activeTab ? (
                    <>
                      Önizleme için <strong>Çalıştır</strong> düğmesine basın.
                    </>
                  ) : (
                    "Önizleme için önce bir dosya açın."
                  )}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="vscode-statusbar">
        {activeTab && (
          <>
            <div className="statusbar-left">
              <span role="status">{isDirty(activeTab) ? "Kaydedilmedi" : "Kaydedildi"}</span>
              <span className="status-path">{activeTab.filePath.join("\\")}</span>
            </div>
            <div className="statusbar-right">
              <span>
                Satır {activeTab.caret.line}, Sütun {activeTab.caret.column}
              </span>
              <span>UTF-8</span>
              <span>{langLabel(activeTab.fileName)}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default VSCodeApp;
