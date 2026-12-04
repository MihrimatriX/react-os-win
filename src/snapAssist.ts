import type { SnapLayout } from "./context/WindowContext";

/** Ask Snap Assist to offer other windows for the remaining zones. */
export const SNAP_ASSIST_EVENT = "snap-assist";

export interface SnapAssistRequest {
  zones: SnapLayout[];
  /** Windows already placed in this layout */
  placedIds: string[];
}

export function requestSnapAssist(req: SnapAssistRequest): void {
  window.dispatchEvent(new CustomEvent<SnapAssistRequest>(SNAP_ASSIST_EVENT, { detail: req }));
}
