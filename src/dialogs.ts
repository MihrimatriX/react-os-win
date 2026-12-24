/**
 * Promise-based Windows 11 content dialogs. Any module can ask a question;
 * DialogHost renders the queue one dialog at a time.
 */
export interface DialogButton {
  id: string;
  label: string;
  /** Accent-filled default button; Enter triggers it. */
  primary?: boolean;
}

export interface DialogInput {
  label: string;
  value: string;
  /** Preselect the name without its extension, as Explorer does. */
  selectStem?: boolean;
  placeholder?: string;
  /** Returns an error message, or null when the value is acceptable. */
  validate?: (value: string) => string | null;
}

export interface DialogChoice {
  label: string;
  value: string;
  options: { value: string; label: string }[];
}

export interface DialogOptions {
  title: string;
  body?: string;
  input?: DialogInput;
  choice?: DialogChoice;
  buttons: DialogButton[];
  /** Button reported when the dialog is dismissed with Esc. */
  cancelId: string;
}

export interface DialogRequest extends DialogOptions {
  key: number;
  settle: (result: DialogResult) => void;
}

export interface DialogResult {
  button: string;
  value: string;
  choice: string;
}

let queue: readonly DialogRequest[] = [];
let nextKey = 1;
const listeners = new Set<() => void>();

const setQueue = (next: readonly DialogRequest[]) => {
  queue = next;
  listeners.forEach((listener) => listener());
};

export const subscribeDialogs = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const currentDialog = (): DialogRequest | null => queue[0] ?? null;

/** Shows a dialog and resolves with the pressed button and the input value. */
export const osDialog = (options: DialogOptions): Promise<DialogResult> =>
  new Promise((resolve) => {
    const key = nextKey++;
    const request: DialogRequest = {
      ...options,
      key,
      settle: (result) => {
        if (!queue.some((item) => item.key === key)) return;
        setQueue(queue.filter((item) => item.key !== key));
        resolve(result);
      },
    };
    setQueue([...queue, request]);
  });

export const osAlert = async (title: string, body?: string): Promise<void> => {
  await osDialog({
    title,
    body,
    buttons: [{ id: "ok", label: "Tamam", primary: true }],
    cancelId: "ok",
  });
};

export const osConfirm = async (options: {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}): Promise<boolean> => {
  const { button } = await osDialog({
    title: options.title,
    body: options.body,
    buttons: [
      { id: "confirm", label: options.confirmLabel ?? "Evet", primary: true },
      { id: "cancel", label: options.cancelLabel ?? "İptal" },
    ],
    cancelId: "cancel",
  });
  return button === "confirm";
};

/** Resolves with the trimmed text, or null when cancelled. */
export const osPrompt = async (options: {
  title: string;
  body?: string;
  input: DialogInput;
  confirmLabel?: string;
}): Promise<string | null> => {
  const { button, value } = await osDialog({
    title: options.title,
    body: options.body,
    input: options.input,
    buttons: [
      { id: "confirm", label: options.confirmLabel ?? "Tamam", primary: true },
      { id: "cancel", label: "İptal" },
    ],
    cancelId: "cancel",
  });
  return button === "confirm" ? value.trim() : null;
};

/** The "save changes?" question every Windows editor asks before closing. */
export const osAskSave = async (
  appName: string,
  documentName: string,
): Promise<"save" | "discard" | "cancel"> => {
  const { button } = await osDialog({
    title: appName,
    body: `"${documentName}" üzerindeki değişiklikleri kaydetmek istiyor musunuz?`,
    buttons: [
      { id: "save", label: "Kaydet", primary: true },
      { id: "discard", label: "Kaydetme" },
      { id: "cancel", label: "İptal" },
    ],
    cancelId: "cancel",
  });
  return button as "save" | "discard" | "cancel";
};
