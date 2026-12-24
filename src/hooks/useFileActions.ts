import type React from "react";
import { osAlert, osConfirm, osPrompt } from "../dialogs";
import { useFS } from "../context/FSContext";
import { getFileClipboard, setFileClipboard } from "../fileClipboard";
import { notify } from "../notifications";
import { RECYCLE_BIN, nameProblem, protectionProblem } from "../vfs/vfsOps";

const listNames = (names: string[]) =>
  names.length === 1 ? `"${names[0]}"` : `${names.length} öğe`;

/** Files being dragged; browsers hide the drag data until the drop. */
let dragged: { path: string[]; names: string[] } | null = null;

export const startFileDrag = (event: React.DragEvent, path: string[], names: string[]) => {
  dragged = { path, names };
  event.dataTransfer.effectAllowed = "copyMove";
  event.dataTransfer.setData("text/plain", names.join("\n"));
};

export const endFileDrag = () => {
  dragged = null;
};

/** False for drops that would change nothing or put a folder into itself. */
export const canDropInto = (path: string[], names: string[], destination: string[]) =>
  path.join("/") !== destination.join("/") &&
  !names.some((name) => `${destination.join("/")}/`.startsWith(`${[...path, name].join("/")}/`));

/** File commands shared by the desktop and Explorer, with their questions. */
export const useFileActions = () => {
  const { fs, deleteNode, renameNode, transferNode, emptyRecycleBin } = useFS();

  /** Shows the problems, if any; true when everything went through. */
  const report = (title: string, problems: (string | null)[]) => {
    const found = [...new Set(problems.filter((problem) => problem !== null))];
    if (found.length > 0) void osAlert(title, found.join("\n"));
    return found.length === 0;
  };

  /** Resolves true when the items are gone from `path`. */
  const remove = async (path: string[], names: string[], permanent = false) => {
    if (names.length === 0) return false;
    const problems = names.map((name) => protectionProblem(fs, path, name, "delete"));
    if (!report("Öğe silinemiyor", problems)) return false;
    if (permanent || path[0] === RECYCLE_BIN) {
      const shown = names.map((name) =>
        path[0] === RECYCLE_BIN ? (fs.children?.[RECYCLE_BIN]?.children?.[name]?.trashed?.name ?? name) : name,
      );
      const agreed = await osConfirm({
        title: names.length === 1 ? "Öğeyi sil" : "Birden çok öğeyi sil",
        body: `${listNames(shown)} kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`,
        confirmLabel: "Sil",
      });
      if (!agreed) return false;
    }
    names.forEach((name) => deleteNode(path, name, permanent));
    return true;
  };

  /** Asks for a new name; resolves with it, or null when nothing changed. */
  const renameWithPrompt = async (path: string[], name: string) => {
    if (!canRename(path, name)) return null;
    const next = await osPrompt({
      title: "Yeniden adlandır",
      input: {
        label: "Yeni ad",
        value: name,
        selectStem: true,
        validate: (value) => nameProblem(fs, path, value, name),
      },
      confirmLabel: "Yeniden adlandır",
    });
    if (next === null || next === name) return null;
    return rename(path, name, next) ? next.trim() : null;
  };

  /** Moves (or copies) items to a folder; the recycle bin deletes them. */
  const moveInto = (sourcePath: string[], names: string[], destination: string[], copy = false) => {
    if (destination[0] === RECYCLE_BIN) {
      void remove(sourcePath, names);
      return;
    }
    report(
      copy ? "Öğe kopyalanamıyor" : "Öğe taşınamıyor",
      names.map((name) => transferNode(sourcePath, name, destination, copy ? "copy" : "move")),
    );
  };

  /** Props for an element that files can be dropped on. */
  const dropTarget = (destination: string[]) => ({
    "data-drop-path": JSON.stringify(destination),
    onDragOver: (event: React.DragEvent<HTMLElement>) => {
      if (!dragged) return;
      const intoSame = dragged.path.join("/") === destination.join("/");
      if (!(event.ctrlKey && intoSame) && !canDropInto(dragged.path, dragged.names, destination)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = event.ctrlKey ? "copy" : "move";
      event.currentTarget.dataset.dropOver = "";
    },
    onDragLeave: (event: React.DragEvent<HTMLElement>) => {
      delete event.currentTarget.dataset.dropOver;
    },
    onDrop: (event: React.DragEvent<HTMLElement>) => {
      delete event.currentTarget.dataset.dropOver;
      if (!dragged) return;
      event.preventDefault();
      event.stopPropagation();
      const { path, names } = dragged;
      dragged = null;
      moveInto(path, names, destination, event.ctrlKey);
    },
  });

  const paste = (destination: string[]) => {
    const clipboard = getFileClipboard();
    if (!clipboard) return;
    const { names, sourcePath, action } = clipboard;
    const problems = names.map((name) =>
      transferNode(sourcePath, name, destination, action === "cut" ? "move" : "copy"),
    );
    // Items that could not be moved stay on the clipboard for another try.
    const left = names.filter((_, index) => problems[index] !== null);
    if (action === "cut") setFileClipboard(left.length > 0 ? { ...clipboard, names: left } : null);
    report(action === "cut" ? "Öğe taşınamıyor" : "Öğe kopyalanamıyor", problems);
  };

  /** Copies text and says so, as sharing or "Yol olarak kopyala" does. */
  const copyText = async (title: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify({
        appId: "explorer",
        appName: "Dosya Gezgini",
        title,
        body: text,
      });
    } catch {
      void osAlert("Kopyalanamadı", "Tarayıcı panoya erişime izin vermedi.");
    }
  };

  const copyPaths = (path: string[], names: string[]) =>
    copyText(
      names.length === 1 ? "Yol kopyalandı" : "Yollar kopyalandı",
      names.map((name) => `"${[...path, name].join("\\")}"`).join("\r\n"),
    );

  /** Explains why an item cannot be renamed; true when it can. */
  const canRename = (path: string[], name: string) =>
    report("Öğe yeniden adlandırılamıyor", [protectionProblem(fs, path, name, "rename")]);

  const rename = (path: string[], name: string, next: string) =>
    report("Öğe yeniden adlandırılamıyor", [renameNode(path, name, next)]);

  const emptyBin = async () => {
    const count = Object.keys(fs.children?.[RECYCLE_BIN]?.children ?? {}).length;
    if (count === 0) return;
    const agreed = await osConfirm({
      title: "Geri Dönüşüm Kutusu'nu boşalt",
      body: `${count === 1 ? "1 öğe" : `${count} öğenin tümü`} kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`,
      confirmLabel: "Boşalt",
    });
    if (agreed) emptyRecycleBin();
  };

  return {
    remove,
    canRename,
    rename,
    renameWithPrompt,
    moveInto,
    dropTarget,
    paste,
    copyText,
    copyPaths,
    emptyBin,
  };
};
