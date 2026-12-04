import React, { useCallback, useEffect, useRef, useState } from "react";
import { onNotify, type OsNotification } from "../../notifications";
import { useSystem } from "../../context/SystemContext";
import { AppWindowIcon } from "../Common/Win11Icons";
import { X } from "../Common/FluentIcons";
import "./toast.css";

const TOAST_MS = 6000;
const MAX_VISIBLE = 3;

type ToastState = OsNotification & { leaving?: boolean };

/** Win11 toast banners: bottom-right above the tray, slide in from the right. */
export const ToastHost: React.FC = () => {
  const { setCalendarOpen } = useSystem();
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const timers = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => {
      setToasts((list) => list.filter((t) => t.id !== id));
    }, 200);
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  useEffect(() => {
    const timerMap = timers.current;
    const off = onNotify((n) => {
      setToasts((list) => [...list, n].slice(-MAX_VISIBLE));
      timerMap.set(n.id, window.setTimeout(() => dismiss(n.id), TOAST_MS));
    });
    return () => {
      off();
      timerMap.forEach((t) => window.clearTimeout(t));
      timerMap.clear();
    };
  }, [dismiss]);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast-card ${toast.leaving ? "leaving" : ""}`}
          role="status"
          onClick={() => {
            dismiss(toast.id);
            setCalendarOpen(true);
          }}
          onMouseEnter={() => {
            const timer = timers.current.get(toast.id);
            if (timer) window.clearTimeout(timer);
          }}
          onMouseLeave={() => {
            timers.current.set(
              toast.id,
              window.setTimeout(() => dismiss(toast.id), TOAST_MS / 2),
            );
          }}
        >
          <div className="toast-header">
            <span className="toast-app-icon">
              {toast.appId ? <AppWindowIcon appId={toast.appId} size={16} /> : null}
            </span>
            <span className="toast-app-name">{toast.appName}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Bildirimi kapat"
              onClick={(e) => {
                e.stopPropagation();
                dismiss(toast.id);
              }}
            >
              <X size={12} />
            </button>
          </div>
          <div className="toast-title">{toast.title}</div>
          {toast.body && <div className="toast-body">{toast.body}</div>}
        </div>
      ))}
    </div>
  );
};

export default ToastHost;
