import React from "react";
import { createPortal } from "react-dom";
import { useTitlebarSlot } from "../Window/titlebarSlot";
import { Add, Dismiss } from "./FluentIcons";
import "./captionTabs.css";

export interface CaptionTab {
  id: string;
  title: string;
  icon: React.ReactNode;
  /** Unsaved changes: a dot replaces the close glyph until hover (Notepad). */
  dirty?: boolean;
}

interface Props {
  tabs: CaptionTab[];
  activeId: string;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
  newLabel: string;
}

const stop = (event: React.SyntheticEvent) => event.stopPropagation();

/**
 * Windows 11 caption tabs (Notepad, File Explorer), drawn inside the window's
 * own title bar. Empty title-bar space around the tabs still drags the window.
 */
export const CaptionTabs: React.FC<Props> = ({
  tabs,
  activeId,
  onSelect,
  onClose,
  onNew,
  newLabel,
}) => {
  const slot = useTitlebarSlot();
  if (!slot) return null;

  return createPortal(
    <div className="caption-tabs" role="tablist">
      {tabs.map((tab, index) => {
        const active = tab.id === activeId;
        const nextActive = tabs[index + 1]?.id === activeId;
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            className={`caption-tab${active ? " active" : ""}${
              !active && !nextActive && index < tabs.length - 1 ? " separated" : ""
            }${tab.dirty ? " dirty" : ""}`}
            title={tab.title}
            onPointerDown={stop}
            onDoubleClick={stop}
            onClick={() => onSelect(tab.id)}
            onAuxClick={(event) => {
              if (event.button === 1) onClose(tab.id);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                const step = event.key === "ArrowRight" ? 1 : -1;
                const next = tabs[(index + step + tabs.length) % tabs.length];
                onSelect(next.id);
                const strip = event.currentTarget.parentElement;
                (strip?.children[tabs.indexOf(next)] as HTMLElement | undefined)?.focus();
              }
            }}
          >
            <span className="caption-tab-icon">{tab.icon}</span>
            <span className="caption-tab-title">{tab.title}</span>
            <button
              type="button"
              className="caption-tab-close"
              aria-label={`${tab.title} sekmesini kapat`}
              onClick={(event) => {
                event.stopPropagation();
                onClose(tab.id);
              }}
            >
              <Dismiss size={12} />
              <span className="caption-tab-dot" aria-hidden="true" />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="caption-tab-new"
        aria-label={newLabel}
        title={newLabel}
        onPointerDown={stop}
        onDoubleClick={stop}
        onClick={onNew}
      >
        <Add size={16} />
      </button>
    </div>,
    slot,
  );
};

export default CaptionTabs;
