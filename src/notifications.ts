/**
 * Minimal Windows-style notification bus. `notify()` shows a toast in the
 * bottom-right corner (ToastHost) and adds the entry to the notification
 * center (CalendarPanel); both subscribe to the same window event.
 */
export interface OsNotification {
  id: string;
  /** App id for the icon (see AppWindowIcon) */
  appId?: string;
  appName: string;
  title: string;
  body?: string;
  time: number;
}

export const NOTIFY_EVENT = "os-notification";

export function notify(
  input: Omit<OsNotification, "id" | "time">,
): OsNotification {
  const detail: OsNotification = {
    ...input,
    id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    time: Date.now(),
  };
  window.dispatchEvent(new CustomEvent<OsNotification>(NOTIFY_EVENT, { detail }));
  return detail;
}

export function onNotify(handler: (n: OsNotification) => void): () => void {
  const listener = (event: Event) =>
    handler((event as CustomEvent<OsNotification>).detail);
  window.addEventListener(NOTIFY_EVENT, listener);
  return () => window.removeEventListener(NOTIFY_EVENT, listener);
}
