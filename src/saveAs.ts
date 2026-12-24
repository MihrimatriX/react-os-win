import { osConfirm, osDialog } from "./dialogs";
import type { VFSNode } from "./context/FSContext";
import { QUICK_ACCESS, locationTitle, samePath } from "./vfs/places";
import { nameProblem } from "./vfs/vfsOps";

interface SaveAsOptions {
  title?: string;
  name: string;
  folder: string[];
  /** Added when the typed name has no extension, e.g. ".txt". */
  extension: string;
  getNodeByPath: (path: string[]) => VFSNode | null;
}

/**
 * "Farklı kaydet": asks for a name and a folder, and before replacing a file.
 * Resolves with the place to save to, or null when cancelled.
 */
export const osSaveAs = async ({
  title = "Farklı kaydet",
  name,
  folder,
  extension,
  getNodeByPath,
}: SaveAsOptions): Promise<{ path: string[]; name: string; exists: boolean } | null> => {
  const isFolder = getNodeByPath(folder)?.type === "dir";
  const folders = [
    ...(isFolder && !QUICK_ACCESS.some((path) => samePath(path, folder)) ? [folder] : []),
    ...QUICK_ACCESS,
  ].filter((path) => getNodeByPath(path)?.type === "dir");
  if (folders.length === 0) return null;
  const complete = (value: string) => (/\.[^.\s]+$/.test(value) ? value : value + extension);

  const { button, value, choice } = await osDialog({
    title,
    input: {
      label: "Dosya adı",
      value: name,
      selectStem: true,
      // A taken name is a question ("replace it?"), not an error.
      validate: (typed) => nameProblem({ name: "", type: "dir", updatedAt: "" }, [], complete(typed)),
    },
    choice: {
      label: "Konum",
      value: String(isFolder ? folders.findIndex((path) => samePath(path, folder)) : 0),
      options: folders.map((path, index) => ({ value: String(index), label: locationTitle(path) })),
    },
    buttons: [
      { id: "save", label: "Kaydet", primary: true },
      { id: "cancel", label: "İptal" },
    ],
    cancelId: "cancel",
  });
  if (button !== "save") return null;

  const path = folders[Number(choice)];
  const finalName = complete(value.trim());
  const retry = () => osSaveAs({ title, name: finalName, folder: path, extension, getNodeByPath });
  const existing = getNodeByPath([...path, finalName]);
  if (existing && existing.type !== "file") {
    await osConfirm({
      title: "Farklı kaydet",
      body: `"${finalName}" adında bir klasör veya kısayol zaten var. Başka bir ad seçin.`,
      confirmLabel: "Tamam",
    });
    return retry();
  }
  if (existing) {
    const replace = await osConfirm({
      title: "Farklı kaydetmeyi onayla",
      body: `"${finalName}" zaten var. Değiştirilsin mi?`,
      confirmLabel: "Evet",
      cancelLabel: "Hayır",
    });
    if (!replace) return retry();
  }
  return { path, name: finalName, exists: Boolean(existing) };
};
