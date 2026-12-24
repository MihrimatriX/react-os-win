import React, { useEffect, useState } from "react";
import {
  getWorkArea,
  snapBounds,
  useWindow,
} from "../../context/WindowContext";
import { SNAP_ASSIST_EVENT, type SnapAssistRequest } from "../../snapAssist";
import { AppWindowIcon } from "../Common/Win11Icons";
import WindowThumbnail from "./WindowThumbnail";

/**
 * Win11 Snap Assist: after a window is snapped from the layouts flyout, the
 * next empty zone offers the other open windows; picking one snaps it there
 * and moves on to the following zone. Esc or a click elsewhere dismisses.
 */
export const SnapAssist: React.FC = () => {
  const { windows, snapWindow, focusWindow } = useWindow();
  const [request, setRequest] = useState<SnapAssistRequest | null>(null);

  useEffect(() => {
    const onRequest = (event: Event) =>
      setRequest((event as CustomEvent<SnapAssistRequest>).detail);
    window.addEventListener(SNAP_ASSIST_EVENT, onRequest);
    return () => window.removeEventListener(SNAP_ASSIST_EVENT, onRequest);
  }, []);

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRequest(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [request]);

  const candidates = request
    ? windows.filter((w) => !request.placedIds.includes(w.id))
    : [];
  // Nothing left to place: forget the request, or the next app opened would
  // bring the overlay up out of nowhere.
  if (request && (request.zones.length === 0 || candidates.length === 0)) {
    setRequest(null);
  }
  if (!request || request.zones.length === 0 || candidates.length === 0) return null;

  const zone = request.zones[0];
  const b = snapBounds(zone, getWorkArea());

  const pick = (id: string) => {
    snapWindow(id, zone);
    focusWindow(id);
    setRequest({
      zones: request.zones.slice(1),
      placedIds: [...request.placedIds, id],
    });
  };

  return (
    <div className="snap-assist-backdrop" onMouseDown={() => setRequest(null)}>
      <div
        className="snap-assist-zone"
        style={{ left: b.x + 8, top: b.y + 8, width: b.width - 16, height: b.height - 16 }}
        onMouseDown={(e) => e.stopPropagation()}
        role="listbox"
        aria-label="Bu alana yerleştirilecek pencereyi seçin"
      >
        {candidates.map((w) => (
          <button
            type="button"
            key={w.id}
            className="snap-assist-card"
            onClick={() => pick(w.id)}
            role="option"
            aria-selected={false}
          >
            <span className="snap-assist-card-title">
              <AppWindowIcon appId={w.appId} size={16} />
              <span>{w.title}</span>
            </span>
            <span className="snap-assist-card-thumb">
              <WindowThumbnail win={w} maxWidth={200} maxHeight={120} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

export default SnapAssist;
