import React, { useEffect, useRef, useState } from "react";
import { useFS } from "../../context/FSContext";
import { useWindow } from "../../context/WindowContext";
import { userPath } from "../../osUser";
import CaptionTabs from "../Common/CaptionTabs";
import { NotepadIcon } from "../Common/Win11Icons";
import { ChevronDown, ChevronUp, Dismiss, Replace } from "../Common/FluentIcons";
import { MenuBar, type MenuDef } from "./notepad/MenuBar";
import { caretPosition, findMatch, replaceAll } from "./notepad/textSearch";
import "./notepad.css";

const DEFAULT_DESKTOP_PATH = userPath("Desktop");
const UNTITLED = "Adsız";
const ZOOM_STEPS = [50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500];

interface NotepadProps {
  winId: string;
  params?: {
    fileName?: string;
    content?: string;
    filePath?: string[];
  };
}

interface Doc {
  id: string;
  /** null until the document is saved for the first time. */
  fileName: string | null;
  filePath: string[];
  content: string;
  savedContent: string;
}

let docSeq = 0;
const newDocId = () => `doc-${Date.now().toString(36)}-${docSeq++}`;

const docTitle = (doc: Doc) =>
  doc.fileName ?? UNTITLED;

export const NotepadApp: React.FC<NotepadProps> = ({ winId, params }) => {
  const { createFile, updateFileContent, getNodeByPath } = useFS();
  const { updateWindowMeta, closeWindow, openApp } = useWindow();

  const docFromParams = (p: NotepadProps["params"]): Doc => {
    const filePath = p?.filePath ?? DEFAULT_DESKTOP_PATH;
    const node = p?.fileName ? getNodeByPath([...filePath, p.fileName]) : null;
    const content = node?.content ?? p?.content ?? "";
    return {
      id: newDocId(),
      fileName: p?.fileName ?? null,
      filePath,
      content,
      savedContent: p?.fileName ? content : "",
    };
  };

  const [docs, setDocs] = useState<Doc[]>(() => [docFromParams(params)]);
  const [activeId, setActiveId] = useState(() => docs[0].id);
  const [lastParams, setLastParams] = useState(params);
  const active = docs.find((doc) => doc.id === activeId) ?? docs[0];

  // Opening a file into an existing Notepad window selects or adds its tab.
  if (params !== lastParams) {
    setLastParams(params);
    if (params?.fileName) {
      const path = params.filePath ?? DEFAULT_DESKTOP_PATH;
      const existing = docs.find(
        (doc) =>
          doc.fileName === params.fileName &&
          JSON.stringify(doc.filePath) === JSON.stringify(path),
      );
      if (existing) {
        setActiveId(existing.id);
      } else {
        const doc = docFromParams(params);
        setDocs((prev) => [...prev, doc]);
        setActiveId(doc.id);
      }
    }
  }

  const [wordWrap, setWordWrap] = useState(true);
  const [statusBar, setStatusBar] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  const [find, setFind] = useState<{ open: boolean; replace: boolean }>({
    open: false,
    replace: false,
  });
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [saveAsFor, setSaveAsFor] = useState<string | null>(null);
  const [saveNameInput, setSaveNameInput] = useState("");

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [findFocusTick, setFindFocusTick] = useState(0);
  const findInputRef = useRef<HTMLInputElement>(null);

  const title = `${docTitle(active)} - Not Defteri`;
  useEffect(() => {
    updateWindowMeta(winId, {
      title,
      params: {
        fileName: active.fileName ?? undefined,
        filePath: active.filePath,
      },
    });
  }, [winId, title, active.fileName, active.filePath, updateWindowMeta]);

  useEffect(() => {
    editorRef.current?.focus();
  }, [activeId]);

  // Ctrl+F / Ctrl+H move focus into the find box once it is rendered.
  useEffect(() => {
    if (findFocusTick === 0) return;
    findInputRef.current?.focus();
    findInputRef.current?.select();
  }, [findFocusTick]);

  const patchDoc = (id: string, patch: Partial<Doc>) =>
    setDocs((prev) => prev.map((doc) => (doc.id === id ? { ...doc, ...patch } : doc)));

  const updateCaret = () => {
    const el = editorRef.current;
    if (el) setCaret(caretPosition(el.value, el.selectionStart));
  };

  // ── Tabs ────────────────────────────────────────────────────────────────
  const newTab = () => {
    const doc = docFromParams(undefined);
    setDocs((prev) => [...prev, doc]);
    setActiveId(doc.id);
  };

  const closeTab = (id: string) => {
    const doc = docs.find((item) => item.id === id);
    if (!doc) return;
    if (
      doc.content !== doc.savedContent &&
      !window.confirm(`"${docTitle(doc)}" içindeki değişiklikler kaydedilmedi. Yine de kapatılsın mı?`)
    ) {
      return;
    }
    const rest = docs.filter((item) => item.id !== id);
    if (rest.length === 0) {
      closeWindow(winId);
      return;
    }
    if (id === activeId) {
      const index = docs.findIndex((item) => item.id === id);
      setActiveId(rest[Math.min(index, rest.length - 1)].id);
    }
    setDocs(rest);
  };

  const cycleTab = (step: 1 | -1) => {
    const index = docs.findIndex((doc) => doc.id === activeId);
    setActiveId(docs[(index + step + docs.length) % docs.length].id);
  };

  // ── File ────────────────────────────────────────────────────────────────
  const save = (doc: Doc = active, saveAs = false) => {
    const gone =
      doc.fileName !== null &&
      getNodeByPath([...doc.filePath, doc.fileName])?.type !== "file";
    if (saveAs || doc.fileName === null || gone) {
      if (getNodeByPath(doc.filePath)?.type !== "dir") {
        patchDoc(doc.id, { filePath: DEFAULT_DESKTOP_PATH });
      }
      setSaveNameInput(doc.fileName ?? `${UNTITLED}.txt`);
      setSaveAsFor(doc.id);
      return;
    }
    updateFileContent(doc.filePath, doc.fileName!, doc.content);
    patchDoc(doc.id, { savedContent: doc.content });
  };

  const confirmSaveAs = (event: React.FormEvent) => {
    event.preventDefault();
    const doc = docs.find((item) => item.id === saveAsFor);
    if (!doc || !saveNameInput.trim()) return;
    let finalName = saveNameInput.trim();
    if (!finalName.toLocaleLowerCase("tr-TR").endsWith(".txt")) finalName += ".txt";

    const existing = getNodeByPath([...doc.filePath, finalName]);
    if (existing && existing.type !== "file") {
      window.alert(`"${finalName}" adında bir klasör veya kısayol zaten var.`);
      return;
    }
    if (
      existing &&
      !window.confirm(`"${finalName}" zaten var. Mevcut dosyanın üzerine yazılsın mı?`)
    ) {
      return;
    }
    if (existing) updateFileContent(doc.filePath, finalName, doc.content);
    else createFile(doc.filePath, finalName, doc.content);
    patchDoc(doc.id, { fileName: finalName, savedContent: doc.content });
    setSaveAsFor(null);
  };

  // ── Edit ────────────────────────────────────────────────────────────────
  const withEditor = (fn: (el: HTMLTextAreaElement) => void) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    fn(el);
    updateCaret();
  };

  /** Inserts through the browser so the edit lands on the undo stack. */
  const insertText = (text: string) =>
    withEditor(() => {
      document.execCommand("insertText", false, text);
    });

  const pasteText = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) insertText(text);
    } catch {
      /* clipboard read blocked: nothing to paste */
    }
  };

  const insertDateTime = () => {
    const now = new Date();
    const time = now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    insertText(`${time} ${now.toLocaleDateString("tr-TR")}`);
  };

  const openFind = (replace: boolean) => {
    const el = editorRef.current;
    const selected = el ? el.value.slice(el.selectionStart, el.selectionEnd) : "";
    if (selected && !selected.includes("\n")) setQuery(selected);
    setFind({ open: true, replace });
    setNotFound(false);
    setFindFocusTick((n) => n + 1);
  };

  const findNext = (backwards = false) => {
    const el = editorRef.current;
    if (!el || !query) return;
    const from = backwards ? el.selectionStart : el.selectionEnd;
    const match = findMatch(el.value, query, from, { matchCase, backwards });
    setNotFound(!match);
    if (!match) return;
    el.focus();
    el.setSelectionRange(match.start, match.end);
    updateCaret();
  };

  const replaceOne = () => {
    const el = editorRef.current;
    if (!el || !query) return;
    const selected = el.value.slice(el.selectionStart, el.selectionEnd);
    const same = matchCase
      ? selected === query
      : selected.toLocaleLowerCase("tr-TR") === query.toLocaleLowerCase("tr-TR");
    if (same) insertText(replacement);
    findNext();
  };

  const replaceEverything = () => {
    const next = replaceAll(active.content, query, replacement, matchCase);
    if (next !== active.content) patchDoc(active.id, { content: next });
  };

  const setZoomStep = (step: 1 | -1 | 0) => {
    if (step === 0) return setZoom(100);
    const index = ZOOM_STEPS.indexOf(zoom);
    const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, index + step))];
    setZoom(next);
  };

  const dirty = active.content !== active.savedContent;

  const menus: MenuDef[] = [
    {
      label: "Dosya",
      items: [
        { label: "Yeni sekme", shortcut: "Ctrl+N", onClick: newTab },
        { label: "Yeni pencere", shortcut: "Ctrl+Shift+N", onClick: () => openApp("notepad", {}) },
        { separator: true },
        { label: "Kaydet", shortcut: "Ctrl+S", onClick: () => save() },
        { label: "Farklı kaydet", shortcut: "Ctrl+Shift+S", onClick: () => save(active, true) },
        { label: "Tümünü kaydet", shortcut: "Ctrl+Alt+S", onClick: () => docs.forEach((doc) => save(doc)) },
        { separator: true },
        { label: "Sekmeyi kapat", shortcut: "Ctrl+W", onClick: () => closeTab(active.id) },
        { label: "Pencereyi kapat", shortcut: "Ctrl+Shift+W", onClick: () => closeWindow(winId) },
      ],
    },
    {
      label: "Düzen",
      items: [
        { label: "Geri al", shortcut: "Ctrl+Z", onClick: () => withEditor(() => document.execCommand("undo")) },
        { separator: true },
        { label: "Kes", shortcut: "Ctrl+X", onClick: () => withEditor(() => document.execCommand("cut")) },
        { label: "Kopyala", shortcut: "Ctrl+C", onClick: () => withEditor(() => document.execCommand("copy")) },
        { label: "Yapıştır", shortcut: "Ctrl+V", onClick: () => void pasteText() },
        { label: "Sil", shortcut: "Del", onClick: () => withEditor(() => document.execCommand("delete")) },
        { separator: true },
        { label: "Bul", shortcut: "Ctrl+F", onClick: () => openFind(false) },
        { label: "Sonrakini bul", shortcut: "F3", onClick: () => findNext() },
        { label: "Öncekini bul", shortcut: "Shift+F3", onClick: () => findNext(true) },
        { label: "Değiştir", shortcut: "Ctrl+H", onClick: () => openFind(true) },
        { separator: true },
        { label: "Tümünü seç", shortcut: "Ctrl+A", onClick: () => withEditor((el) => el.select()) },
        { label: "Saat/Tarih", shortcut: "F5", onClick: insertDateTime },
      ],
    },
    {
      label: "Görünüm",
      items: [
        { label: "Yakınlaştır", shortcut: "Ctrl+Artı", onClick: () => setZoomStep(1) },
        { label: "Uzaklaştır", shortcut: "Ctrl+Eksi", onClick: () => setZoomStep(-1) },
        { label: "Varsayılan yakınlaştırmayı geri yükle", shortcut: "Ctrl+0", onClick: () => setZoomStep(0) },
        { separator: true },
        { label: "Durum çubuğu", checked: statusBar, onClick: () => setStatusBar((v) => !v) },
        { label: "Sözcük kaydırma", checked: wordWrap, onClick: () => setWordWrap((v) => !v) },
      ],
    },
  ];

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const key = event.key.toLocaleLowerCase("en-US");
    const ctrl = event.ctrlKey || event.metaKey;
    const run = (fn: () => void) => {
      event.preventDefault();
      event.stopPropagation();
      fn();
    };
    if (event.key === "F3") return run(() => findNext(event.shiftKey));
    if (event.key === "F5") return run(insertDateTime);
    if (event.key === "Escape" && find.open) {
      return run(() => {
        setFind({ open: false, replace: false });
        editorRef.current?.focus();
      });
    }
    if (!ctrl) return;
    if (key === "s") return run(() => (event.altKey ? docs.forEach((doc) => save(doc)) : save(active, event.shiftKey)));
    if (key === "n" && event.shiftKey) return run(() => openApp("notepad", {}));
    if (key === "n" || key === "t") return run(newTab);
    if (key === "w") return run(() => (event.shiftKey ? closeWindow(winId) : closeTab(active.id)));
    if (key === "tab") return run(() => cycleTab(event.shiftKey ? -1 : 1));
    if (key === "f") return run(() => openFind(false));
    if (key === "h") return run(() => openFind(true));
    if (key === "=" || key === "+") return run(() => setZoomStep(1));
    if (key === "-") return run(() => setZoomStep(-1));
    if (key === "0") return run(() => setZoomStep(0));
  };

  const saveAsDoc = docs.find((doc) => doc.id === saveAsFor);

  return (
    <div className="notepad-container" onKeyDown={handleKeyDown}>
      <CaptionTabs
        tabs={docs.map((doc) => ({
          id: doc.id,
          title: docTitle(doc),
          icon: <NotepadIcon size={16} />,
          dirty: doc.content !== doc.savedContent,
        }))}
        activeId={active.id}
        onSelect={setActiveId}
        onClose={closeTab}
        onNew={newTab}
        newLabel="Yeni sekme ekle"
      />

      <MenuBar menus={menus} />

      <div className="notepad-editor">
        {find.open && (
          <div
            className="notepad-find"
            role="search"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                findNext(event.shiftKey);
              }
            }}
          >
            <button
              type="button"
              className="np-icon-btn"
              aria-label={find.replace ? "Değiştir'i gizle" : "Değiştir'i göster"}
              aria-expanded={find.replace}
              onClick={() => setFind((f) => ({ ...f, replace: !f.replace }))}
            >
              {find.replace ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            <div className="notepad-find-rows">
              <div className="notepad-find-row">
                <input
                  ref={findInputRef}
                  className={`np-input${notFound ? " not-found" : ""}`}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setNotFound(false);
                  }}
                  placeholder="Bul"
                  aria-label="Bul"
                />
                <button type="button" className="np-icon-btn" aria-label="Öncekini bul" onClick={() => findNext(true)}>
                  <ChevronUp size={14} />
                </button>
                <button type="button" className="np-icon-btn" aria-label="Sonrakini bul" onClick={() => findNext()}>
                  <ChevronDown size={14} />
                </button>
                <button
                  type="button"
                  className={`np-icon-btn np-text-btn${matchCase ? " on" : ""}`}
                  aria-pressed={matchCase}
                  title="Büyük/küçük harf eşleştir"
                  onClick={() => setMatchCase((v) => !v)}
                >
                  Aa
                </button>
                <button
                  type="button"
                  className="np-icon-btn"
                  aria-label="Bul'u kapat"
                  onClick={() => {
                    setFind({ open: false, replace: false });
                    editorRef.current?.focus();
                  }}
                >
                  <Dismiss size={14} />
                </button>
              </div>
              {find.replace && (
                <div className="notepad-find-row">
                  <input
                    className="np-input"
                    value={replacement}
                    onChange={(event) => setReplacement(event.target.value)}
                    placeholder="Değiştir"
                    aria-label="Şununla değiştir"
                  />
                  <button type="button" className="np-btn" onClick={replaceOne}>
                    <Replace size={14} /> Değiştir
                  </button>
                  <button type="button" className="np-btn" onClick={replaceEverything}>
                    Tümünü değiştir
                  </button>
                </div>
              )}
              {notFound && <div className="notepad-find-status">"{query}" bulunamadı</div>}
            </div>
          </div>
        )}

        <textarea
          key={active.id}
          ref={editorRef}
          className={`notepad-textarea${wordWrap ? "" : " no-wrap"}`}
          style={{ fontSize: `${(14.67 * zoom) / 100}px` }}
          value={active.content}
          wrap={wordWrap ? "soft" : "off"}
          spellCheck={false}
          onChange={(event) => {
            patchDoc(active.id, { content: event.target.value });
            updateCaret();
          }}
          onSelect={updateCaret}
          onKeyUp={updateCaret}
          onClick={updateCaret}
          onWheel={(event) => {
            if (!event.ctrlKey) return;
            setZoomStep(event.deltaY < 0 ? 1 : -1);
          }}
          aria-label={`${docTitle(active)} içeriği`}
        />
      </div>

      {statusBar && (
        <div className="notepad-status" role="status">
          <span>
            Sat {caret.line}, Süt {caret.column}
          </span>
          <span>{active.content.length.toLocaleString("tr-TR")} karakter</span>
          <span className="spacer" />
          <span>%{zoom}</span>
          <span>Windows (CRLF)</span>
          <span>UTF-8</span>
          {dirty && <span className="sr-only">Kaydedilmemiş değişiklikler</span>}
        </div>
      )}

      {saveAsDoc && (
        <div className="save-modal-overlay">
          <div
            className="save-modal glass"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notepad-save-title"
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Escape") setSaveAsFor(null);
            }}
          >
            <div className="save-modal-header">
              <h3 id="notepad-save-title">Farklı kaydet</h3>
              <button
                className="save-modal-close"
                onClick={() => setSaveAsFor(null)}
                aria-label="Farklı kaydet penceresini kapat"
              >
                <Dismiss size={16} />
              </button>
            </div>
            <form onSubmit={confirmSaveAs} className="save-modal-form">
              <div className="save-input-row">
                <label htmlFor="notepad-save-name">Dosya adı:</label>
                <input
                  id="notepad-save-name"
                  type="text"
                  value={saveNameInput}
                  onChange={(event) => setSaveNameInput(event.target.value)}
                  autoFocus
                  required
                />
              </div>
              <div className="save-modal-actions">
                <button type="submit" className="btn-save">
                  Kaydet
                </button>
                <button type="button" className="btn-cancel" onClick={() => setSaveAsFor(null)}>
                  İptal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotepadApp;
