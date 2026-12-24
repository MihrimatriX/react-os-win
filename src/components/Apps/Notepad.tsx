import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import { useCloseGuard } from "../../closeGuards";
import { useFS } from "../../context/FSContext";
import { documentKey, useWindow } from "../../context/WindowContext";
import { osAlert, osAskSave, osConfirm } from "../../dialogs";
import { userPath } from "../../osUser";
import { osSaveAs } from "../../saveAs";
import CaptionTabs from "../Common/CaptionTabs";
import { NotepadIcon } from "../Common/Win11Icons";
import { ChevronDown, ChevronUp, Dismiss, Replace } from "../Common/FluentIcons";
import { MenuBar, type MenuDef } from "./notepad/MenuBar";
import { caretPosition, findMatch, isMatch, replaceAll } from "./notepad/textSearch";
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

const docTitle = (doc: Doc) => doc.fileName ?? UNTITLED;
const isDirty = (doc: Doc) => doc.content !== doc.savedContent;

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

  const patchDoc = (id: string, patch: Partial<Doc>) =>
    setDocs((prev) => prev.map((doc) => (doc.id === id ? { ...doc, ...patch } : doc)));

  // A file saved elsewhere (Terminal, VS Code) shows its new text here, unless
  // there are edits to lose; saving those asks first.
  const onDisk = active.fileName ? getNodeByPath([...active.filePath, active.fileName]) : null;
  if (onDisk?.type === "file" && !isDirty(active) && (onDisk.content ?? "") !== active.savedContent) {
    patchDoc(active.id, { content: onDisk.content ?? "", savedContent: onDisk.content ?? "" });
  }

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
  const [findStatus, setFindStatus] = useState<{ text: string; failed: boolean } | null>(null);

  /** The found text while the find box has the focus; browsers hide the
      selection of a text box without it. */
  const [found, setFound] = useState<{
    docId: string;
    start: number;
    end: number;
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [findFocusTick, setFindFocusTick] = useState(0);
  const findInputRef = useRef<HTMLInputElement>(null);

  const title = `${docTitle(active)} - Not Defteri`;
  // Tells the shell which files are open, so opening one finds its tab.
  const openKeys = JSON.stringify(
    docs.flatMap((doc) => (doc.fileName ? [documentKey(doc.filePath, doc.fileName)] : [])),
  );
  useEffect(() => {
    updateWindowMeta(winId, {
      title,
      params: {
        fileName: active.fileName ?? undefined,
        filePath: active.filePath,
      },
      openDocuments: JSON.parse(openKeys),
    });
  }, [winId, title, active.fileName, active.filePath, openKeys, updateWindowMeta]);

  useEffect(() => {
    editorRef.current?.focus();
  }, [activeId]);

  // Ctrl+F / Ctrl+H move focus into the find box once it is rendered.
  useEffect(() => {
    if (findFocusTick === 0) return;
    findInputRef.current?.focus();
    findInputRef.current?.select();
  }, [findFocusTick]);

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

  /** Asks about unsaved changes; true when the document may go. */
  const mayDiscard = async (doc: Doc) => {
    if (!isDirty(doc)) return true;
    setActiveId(doc.id);
    const answer = await osAskSave("Not Defteri", docTitle(doc));
    return answer === "save" ? save(doc) : answer === "discard";
  };

  const closeTab = async (id: string) => {
    const doc = docs.find((item) => item.id === id);
    if (!doc) return;
    if (docs.length === 1) {
      // The window's own guard asks.
      closeWindow(winId);
      return;
    }
    if (!(await mayDiscard(doc))) return;
    const index = docs.indexOf(doc);
    const rest = docs.filter((item) => item !== doc);
    setDocs((prev) => prev.filter((item) => item.id !== id));
    setActiveId((current) => (current === id ? rest[Math.min(index, rest.length - 1)].id : current));
  };

  useCloseGuard(winId, {
    isDirty: () => docs.some(isDirty),
    confirmClose: async () => {
      for (const doc of docs) if (!(await mayDiscard(doc))) return false;
      return true;
    },
  });

  const cycleTab = (step: 1 | -1) => {
    const index = docs.findIndex((doc) => doc.id === activeId);
    setActiveId(docs[(index + step + docs.length) % docs.length].id);
  };

  // ── File ────────────────────────────────────────────────────────────────
  /** Resolves true once the document is on disk. */
  const save = async (doc: Doc = active, saveAs = false): Promise<boolean> => {
    const file = doc.fileName ? getNodeByPath([...doc.filePath, doc.fileName]) : null;
    if (!saveAs && doc.fileName && file?.type === "file") {
      const changedElsewhere = (file.content ?? "") !== doc.savedContent;
      if (
        changedElsewhere &&
        !(await osConfirm({
          title: "Not Defteri",
          body: `"${doc.fileName}" bu sekmede açıldıktan sonra başka bir uygulamada değiştirildi. Üzerine yazılsın mı?`,
          confirmLabel: "Üzerine yaz",
        }))
      ) {
        return false;
      }
      updateFileContent(doc.filePath, doc.fileName, doc.content);
      patchDoc(doc.id, { savedContent: doc.content });
      return true;
    }

    const target = await osSaveAs({
      name: doc.fileName ?? `${UNTITLED}.txt`,
      folder: doc.filePath,
      extension: ".txt",
      getNodeByPath,
    });
    if (!target) return false;
    if (target.exists) updateFileContent(target.path, target.name, doc.content);
    else createFile(target.path, target.name, doc.content);
    patchDoc(doc.id, {
      fileName: target.name,
      filePath: target.path,
      savedContent: doc.content,
    });
    return true;
  };

  const saveAll = async () => {
    for (const doc of docs) {
      if (!isDirty(doc)) continue;
      setActiveId(doc.id);
      if (!(await save(doc))) return;
    }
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
      void osAlert(
        "Yapıştırılamadı",
        "Tarayıcı panoyu okumaya izin vermedi. Ctrl+V ile yapıştırabilirsiniz.",
      );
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
    setFindStatus(null);
    setFindFocusTick((n) => n + 1);
  };

  const closeFind = () => {
    setFind({ open: false, replace: false });
    editorRef.current?.focus();
  };

  const findNext = (backwards = false) => {
    const el = editorRef.current;
    if (!el) return;
    if (!query) return openFind(false);
    const from = backwards ? el.selectionStart : el.selectionEnd;
    const match = findMatch(el.value, query, from, { matchCase, backwards });
    setFindStatus(match ? null : { text: `"${query}" bulunamadı`, failed: true });
    if (!match) return;
    const opener = document.activeElement;
    // Focusing scrolls the match into view and paints the selection.
    el.blur();
    el.setSelectionRange(match.start, match.end);
    el.focus();
    updateCaret();
    // Typing in the find box goes on there: Enter must not replace the match.
    if (opener instanceof HTMLElement && opener.closest(".notepad-find")) {
      opener.focus();
      setFound({
        docId: active.id,
        ...match,
        top: el.scrollTop,
        left: el.scrollLeft,
        width: el.clientWidth,
      });
    }
  };

  const replaceOne = () => {
    const el = editorRef.current;
    if (!el || !query) return;
    const opener = document.activeElement;
    if (isMatch(el.value.slice(el.selectionStart, el.selectionEnd), query, matchCase)) {
      insertText(replacement);
      if (opener instanceof HTMLElement) opener.focus();
    }
    findNext();
  };

  const replaceEverything = () => {
    if (!query) return;
    const { text, count } = replaceAll(active.content, query, replacement, matchCase);
    if (count > 0) {
      withEditor((el) => {
        el.select();
        document.execCommand("insertText", false, text);
      });
    }
    setFindStatus({
      text: count > 0 ? `${count} öğe değiştirildi` : `"${query}" bulunamadı`,
      failed: count === 0,
    });
  };

  const setZoomStep = (step: 1 | -1 | 0) => {
    if (step === 0) return setZoom(100);
    const index = ZOOM_STEPS.indexOf(zoom);
    const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, index + step))];
    setZoom(next);
  };

  // React's wheel listener is passive, so the browser would zoom the page too.
  const onZoomWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    setZoomStep(event.deltaY < 0 ? 1 : -1);
  });
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const listener = (event: WheelEvent) => onZoomWheel(event);
    container.addEventListener("wheel", listener, { passive: false });
    return () => container.removeEventListener("wheel", listener);
  }, []);

  // Shortcuts the browser keeps for itself (Ctrl+N, Ctrl+W…) are not promised.
  const menus: MenuDef[] = [
    {
      label: "Dosya",
      entries: [
        { label: "Yeni sekme", onSelect: newTab },
        { label: "Yeni pencere", onSelect: () => openApp("notepad", {}) },
        "separator",
        { label: "Kaydet", shortcut: "Ctrl+S", onSelect: () => void save() },
        { label: "Farklı kaydet", shortcut: "Ctrl+Shift+S", onSelect: () => void save(active, true) },
        {
          label: "Tümünü kaydet",
          shortcut: "Ctrl+Alt+S",
          disabled: !docs.some(isDirty),
          onSelect: () => void saveAll(),
        },
        "separator",
        { label: "Sekmeyi kapat", onSelect: () => void closeTab(active.id) },
        { label: "Pencereyi kapat", onSelect: () => closeWindow(winId) },
      ],
    },
    {
      label: "Düzen",
      entries: [
        { label: "Geri al", shortcut: "Ctrl+Z", onSelect: () => withEditor(() => document.execCommand("undo")) },
        { label: "Yinele", shortcut: "Ctrl+Y", onSelect: () => withEditor(() => document.execCommand("redo")) },
        "separator",
        { label: "Kes", shortcut: "Ctrl+X", onSelect: () => withEditor(() => document.execCommand("cut")) },
        { label: "Kopyala", shortcut: "Ctrl+C", onSelect: () => withEditor(() => document.execCommand("copy")) },
        { label: "Yapıştır", shortcut: "Ctrl+V", onSelect: () => void pasteText() },
        {
          label: "Sil",
          shortcut: "Del",
          onSelect: () => withEditor(() => document.execCommand("forwardDelete")),
        },
        "separator",
        { label: "Bul", shortcut: "Ctrl+F", onSelect: () => openFind(false) },
        { label: "Sonrakini bul", shortcut: "F3", onSelect: () => findNext() },
        { label: "Öncekini bul", shortcut: "Shift+F3", onSelect: () => findNext(true) },
        { label: "Değiştir", shortcut: "Ctrl+H", onSelect: () => openFind(true) },
        "separator",
        { label: "Tümünü seç", shortcut: "Ctrl+A", onSelect: () => withEditor((el) => el.select()) },
        { label: "Saat/Tarih", shortcut: "F5", onSelect: insertDateTime },
      ],
    },
    {
      label: "Görünüm",
      entries: [
        { label: "Yakınlaştır", shortcut: "Ctrl+Artı", onSelect: () => setZoomStep(1) },
        { label: "Uzaklaştır", shortcut: "Ctrl+Eksi", onSelect: () => setZoomStep(-1) },
        { label: "Varsayılan yakınlaştırma", shortcut: "Ctrl+0", onSelect: () => setZoomStep(0) },
        "separator",
        { label: "Durum çubuğu", checked: statusBar, onSelect: () => setStatusBar((v) => !v) },
        { label: "Sözcük kaydırma", checked: wordWrap, onSelect: () => setWordWrap((v) => !v) },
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
    if (event.key === "Escape" && find.open) return run(closeFind);
    if (!ctrl) return;
    if (key === "s") return run(() => void (event.altKey ? saveAll() : save(active, event.shiftKey)));
    if (key === "n" && event.shiftKey) return run(() => openApp("notepad", {}));
    if (key === "n" || key === "t") return run(newTab);
    if (key === "w") return run(() => (event.shiftKey ? closeWindow(winId) : void closeTab(active.id)));
    if (key === "tab") return run(() => cycleTab(event.shiftKey ? -1 : 1));
    if (key === "f") return run(() => openFind(false));
    if (key === "h") return run(() => openFind(true));
    if (key === "=" || key === "+") return run(() => setZoomStep(1));
    if (key === "-") return run(() => setZoomStep(-1));
    if (key === "0") return run(() => setZoomStep(0));
  };

  return (
    <div className="notepad-container" ref={containerRef} onKeyDown={handleKeyDown}>
      <CaptionTabs
        tabs={docs.map((doc) => ({
          id: doc.id,
          title: docTitle(doc),
          icon: <NotepadIcon size={16} />,
          dirty: isDirty(doc),
        }))}
        activeId={active.id}
        onSelect={setActiveId}
        onClose={(id) => void closeTab(id)}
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
              // Enter on a button presses that button.
              if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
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
                  className={`np-input${findStatus?.failed ? " not-found" : ""}`}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setFindStatus(null);
                    setFound(null);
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
                  aria-label="Büyük/küçük harf eşleştir"
                  onClick={() => setMatchCase((v) => !v)}
                >
                  Aa
                </button>
                <button
                  type="button"
                  className="np-icon-btn"
                  aria-label="Bul'u kapat"
                  onClick={closeFind}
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
              {findStatus && (
                <div className="notepad-find-status" role="status">
                  {findStatus.text}
                </div>
              )}
            </div>
          </div>
        )}

        {found?.docId === active.id && (
          <div className="notepad-found" style={{ width: found.width }} aria-hidden="true">
            <div
              style={{
                fontSize: `${(14.67 * zoom) / 100}px`,
                whiteSpace: wordWrap ? "pre-wrap" : "pre",
                transform: `translate(${-found.left}px, ${-found.top}px)`,
              }}
            >
              {active.content.slice(0, found.start)}
              <mark>{active.content.slice(found.start, found.end)}</mark>
              {active.content.slice(found.end)}
            </div>
          </div>
        )}
        {/* One editor per tab, so each keeps its undo history and scroll position */}
        {docs.map((doc) => (
          <textarea
            key={doc.id}
            ref={doc.id === active.id ? editorRef : undefined}
            hidden={doc.id !== active.id}
            className={`notepad-textarea${wordWrap ? "" : " no-wrap"}`}
            style={{ fontSize: `${(14.67 * zoom) / 100}px` }}
            value={doc.content}
            wrap={wordWrap ? "soft" : "off"}
            spellCheck={false}
            onChange={(event) => {
              patchDoc(doc.id, { content: event.target.value });
              updateCaret();
              setFound(null);
            }}
            onFocus={() => setFound(null)}
            onScroll={(event) => {
              const { scrollTop: top, scrollLeft: left } = event.currentTarget;
              setFound((current) => current && { ...current, top, left });
            }}
            onSelect={updateCaret}
            onKeyUp={updateCaret}
            onClick={updateCaret}
            aria-label={`${docTitle(doc)} içeriği`}
          />
        ))}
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
          {isDirty(active) && <span className="sr-only">Kaydedilmemiş değişiklikler</span>}
        </div>
      )}
    </div>
  );
};

export default NotepadApp;
