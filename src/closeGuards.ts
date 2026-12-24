import { useEffect, useEffectEvent } from "react";

/**
 * Lets an app window object to being closed. Every way of closing a window
 * (title bar, Alt+F4, taskbar, Task View…) asks the guard first.
 */
export interface CloseGuard {
  /** True while the window holds work that closing would lose. */
  isDirty: () => boolean;
  /** Asks the user; resolves true when the window may close. */
  confirmClose: () => boolean | Promise<boolean>;
}

const guards = new Map<string, CloseGuard>();
const pending = new Map<string, Promise<boolean>>();

export const registerCloseGuard = (winId: string, guard: CloseGuard) => {
  guards.set(winId, guard);
  return () => {
    if (guards.get(winId) === guard) guards.delete(winId);
  };
};

/**
 * Resolves true when the window may close. Once agreed, the guard is dropped so
 * the close animation can finish without asking twice.
 */
export const confirmWindowClose = (winId: string): Promise<boolean> => {
  const guard = guards.get(winId);
  if (!guard || !guard.isDirty()) return Promise.resolve(true);
  const running = pending.get(winId);
  if (running) return running;
  const question = Promise.resolve(guard.confirmClose())
    .then((allowed) => {
      if (allowed) guards.delete(winId);
      return allowed;
    })
    .finally(() => pending.delete(winId));
  pending.set(winId, question);
  return question;
};

export const hasGuard = (winId: string) => Boolean(guards.get(winId)?.isDirty());

export const hasUnsavedWork = () => [...guards.values()].some((guard) => guard.isDirty());

/** Restart / shut down after the user agreed to lose the changes. */
export const dropCloseGuards = () => guards.clear();

export const useCloseGuard = (winId: string, guard: CloseGuard) => {
  const isDirty = useEffectEvent(() => guard.isDirty());
  const confirmClose = useEffectEvent(() => guard.confirmClose());
  useEffect(
    () => registerCloseGuard(winId, { isDirty: () => isDirty(), confirmClose: () => confirmClose() }),
    [winId],
  );
};
