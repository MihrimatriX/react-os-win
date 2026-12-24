/* eslint-disable react-refresh/only-export-components */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from "react";
import { getAppDefinition } from "../appCatalog";
import { confirmWindowClose, hasGuard } from "../closeGuards";
import { taskbarHeight } from "../taskbarMetrics";

const WINDOW_MARGIN = 12;
const MIN_WINDOW_WIDTH = 280;
const MIN_WINDOW_HEIGHT = 200;

export interface WindowParams {
  fileName?: string;
  content?: string;
  filePath?: string[];
  tab?: string;
  initialPath?: string[];
  url?: string;
}

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SnapLayout =
  | "left-half"
  | "right-half"
  | "left-third"
  | "center-third"
  | "right-third"
  | "left-twothird"
  | "right-twothird"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

const SNAP_LAYOUTS: SnapLayout[] = [
  "left-half",
  "right-half",
  "left-third",
  "center-third",
  "right-third",
  "left-twothird",
  "right-twothird",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

/**
 * Windows 11 Snap Layouts flyout (wide screens), each layout listed as its
 * zones in the order Snap Assist fills them.
 */
export const SNAP_LAYOUT_GROUPS: SnapLayout[][] = [
  ["left-half", "right-half"],
  ["left-twothird", "right-third"],
  ["left-third", "center-third", "right-third"],
  ["left-half", "top-right", "bottom-right"],
  ["top-left", "top-right", "bottom-left", "bottom-right"],
];

export interface AppWindow extends WindowBounds {
  id: string;
  title: string;
  appId: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  params?: WindowParams;
  snapLayout?: SnapLayout | null;
  restoreBounds?: WindowBounds;
  /** Documents in the window's other tabs (see documentKey). */
  openDocuments?: string[];
  /** Virtual desktop the window lives on. */
  desktopId: string;
}

export interface VirtualDesktop {
  id: string;
  name: string;
}

interface WorkArea {
  width: number;
  height: number;
}

export interface WindowContextType {
  /** Windows on the current virtual desktop. */
  windows: AppWindow[];
  /** Windows on every virtual desktop. */
  allWindows: AppWindow[];
  desktops: VirtualDesktop[];
  currentDesktopId: string;
  addDesktop: (switchTo?: boolean) => void;
  removeDesktop: (id: string) => void;
  switchDesktop: (id: string) => void;
  switchDesktopBy: (step: 1 | -1) => void;
  renameDesktop: (id: string, name: string) => void;
  moveWindowToDesktop: (windowId: string, desktopId: string) => void;
  activeWindowId: string | null;
  isShowingDesktop: boolean;
  openApp: (appId: string, params?: WindowParams) => void;
  /** Asks the app first when it holds unsaved work. */
  closeWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  maximizeWindow: (id: string) => void;
  restoreWindow: (id: string, x?: number, y?: number) => void;
  focusWindow: (id: string) => void;
  /** Clicking the desktop leaves no window active. */
  deactivateWindows: () => void;
  updateWindowPosition: (id: string, x: number, y: number) => void;
  updateWindowSize: (
    id: string,
    width: number,
    height: number,
    x?: number,
    y?: number,
  ) => void;
  snapWindow: (id: string, layout: SnapLayout) => void;
  minimizeAllWindows: () => void;
  toggleShowDesktop: () => void;
  cycleWindows: (direction?: 1 | -1) => void;
  updateWindowMeta: (
    id: string,
    update: WindowMetaUpdate,
  ) => void;
}

export interface WindowMetaUpdate {
  title?: string;
  params?: WindowParams;
  openDocuments?: string[];
}

export interface WindowState {
  windows: AppWindow[];
  activeWindowId: string | null;
  desktopSnapshot: string[] | null;
  desktops: VirtualDesktop[];
  currentDesktopId: string;
}

export const DEFAULT_DESKTOP_ID = "desktop-1";

export type WindowAction =
  | {
      type: "open";
      appId: string;
      params?: WindowParams;
      id: string;
      area: WorkArea;
    }
  | { type: "close"; id: string }
  | { type: "minimize"; id: string }
  | { type: "maximize"; id: string }
  | { type: "restore"; id: string; x?: number; y?: number }
  | { type: "focus"; id: string }
  | { type: "deactivate" }
  | { type: "move"; id: string; x: number; y: number }
  | {
      type: "resize";
      id: string;
      width: number;
      height: number;
      x?: number;
      y?: number;
    }
  | { type: "snap"; id: string; layout: SnapLayout; area: WorkArea }
  | { type: "minimize-all" }
  | { type: "toggle-desktop" }
  | { type: "cycle"; direction: 1 | -1 }
  | { type: "reconcile"; area: WorkArea }
  | { type: "desktop-add"; id: string; switchTo: boolean }
  | { type: "desktop-remove"; id: string }
  | { type: "desktop-switch"; id: string }
  | { type: "desktop-step"; step: 1 | -1 }
  | { type: "desktop-rename"; id: string; name: string }
  | { type: "desktop-move-window"; windowId: string; desktopId: string }
  | {
      type: "update-meta";
      id: string;
      update: WindowMetaUpdate;
    };

const WindowContext = createContext<WindowContextType | undefined>(undefined);

export const getWorkArea = (): WorkArea => ({
  width: Math.max(
    MIN_WINDOW_WIDTH,
    typeof window === "undefined" ? 1200 : window.innerWidth,
  ),
  height: Math.max(
    MIN_WINDOW_HEIGHT,
    (typeof window === "undefined" ? 800 : window.innerHeight) - taskbarHeight(),
  ),
});

const nextZIndex = (windows: AppWindow[]) =>
  Math.max(9, ...windows.map((item) => item.zIndex)) + 1;

const topVisibleWindowId = (
  windows: AppWindow[],
  desktopId: string,
): string | null => {
  const visible = windows.filter(
    (item) => !item.isMinimized && item.desktopId === desktopId,
  );
  if (visible.length === 0) return null;
  return visible.reduce((top, item) =>
    item.zIndex > top.zIndex ? item : top,
  ).id;
};

const clampBounds = (bounds: WindowBounds, area: WorkArea): WindowBounds => {
  const width = Math.min(
    Math.max(Math.min(MIN_WINDOW_WIDTH, area.width), bounds.width),
    area.width,
  );
  const height = Math.min(
    Math.max(Math.min(MIN_WINDOW_HEIGHT, area.height), bounds.height),
    area.height,
  );
  const minX = 0;
  const maxX = Math.max(0, area.width - width);
  const x = Math.min(maxX, Math.max(minX, bounds.x));
  const y = Math.min(
    Math.max(0, area.height - 36),
    Math.max(0, bounds.y),
  );
  return { x, y, width, height };
};

export const snapBounds = (
  layout: SnapLayout,
  area: WorkArea,
): WindowBounds => {
  const half = Math.round(area.width / 2);
  const third = Math.round(area.width / 3);
  const halfH = Math.round(area.height / 2);

  switch (layout) {
    case "top-left":
      return { x: 0, y: 0, width: half, height: halfH };
    case "top-right":
      return { x: half, y: 0, width: area.width - half, height: halfH };
    case "bottom-left":
      return { x: 0, y: halfH, width: half, height: area.height - halfH };
    case "bottom-right":
      return {
        x: half,
        y: halfH,
        width: area.width - half,
        height: area.height - halfH,
      };
    case "left-half":
      return { x: 0, y: 0, width: half, height: area.height };
    case "right-half":
      return {
        x: half,
        y: 0,
        width: area.width - half,
        height: area.height,
      };
    case "left-third":
      return { x: 0, y: 0, width: third, height: area.height };
    case "center-third":
      return { x: third, y: 0, width: third, height: area.height };
    case "right-third":
      return {
        x: third * 2,
        y: 0,
        width: area.width - third * 2,
        height: area.height,
      };
    case "left-twothird":
      return { x: 0, y: 0, width: third * 2, height: area.height };
    case "right-twothird":
      return {
        x: third,
        y: 0,
        width: area.width - third,
        height: area.height,
      };
  }
};

const makeInitialBounds = (
  width: number,
  height: number,
  area: WorkArea,
  cascadeIndex: number,
): WindowBounds => {
  const fittedWidth = Math.min(width, Math.max(MIN_WINDOW_WIDTH, area.width - 24));
  const fittedHeight = Math.min(
    height,
    Math.max(MIN_WINDOW_HEIGHT, area.height - 24),
  );
  const cascadeX = (cascadeIndex * 28) % 168;
  const cascadeY = (cascadeIndex * 24) % 120;

  return clampBounds(
    {
      width: fittedWidth,
      height: fittedHeight,
      x: Math.max(
        WINDOW_MARGIN,
        Math.floor((area.width - fittedWidth) / 2) + cascadeX,
      ),
      // The cascade never pushes the bottom edge under the taskbar.
      y: Math.min(
        Math.max(0, area.height - fittedHeight),
        Math.max(
          WINDOW_MARGIN,
          Math.floor((area.height - fittedHeight) / 2) + cascadeY,
        ),
      ),
    },
    area,
  );
};

// Exact, case-sensitive like the VFS itself; only compared for equality.
export const documentKey = (filePath: string[] | undefined, fileName: string) =>
  JSON.stringify([...(filePath ?? []), fileName]);

const documentWindowKey = (params?: WindowParams) =>
  params?.fileName ? documentKey(params.filePath, params.fileName) : null;

const normalizeParams = (value: unknown): WindowParams | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as WindowParams;
  const params: WindowParams = {};
  if (typeof candidate.fileName === "string") params.fileName = candidate.fileName;
  if (typeof candidate.content === "string") params.content = candidate.content;
  if (
    Array.isArray(candidate.filePath) &&
    candidate.filePath.every((segment) => typeof segment === "string")
  ) {
    params.filePath = candidate.filePath;
  }
  if (typeof candidate.tab === "string") params.tab = candidate.tab;
  if (
    Array.isArray(candidate.initialPath) &&
    candidate.initialPath.every((segment) => typeof segment === "string")
  ) {
    params.initialPath = candidate.initialPath;
  }
  if (typeof candidate.url === "string") params.url = candidate.url;
  return Object.keys(params).length > 0 ? params : undefined;
};

const isValidBounds = (value: unknown): value is WindowBounds => {
  if (!value || typeof value !== "object") return false;
  const bounds = value as Partial<WindowBounds>;
  return [bounds.x, bounds.y, bounds.width, bounds.height].every((entry) =>
    Number.isFinite(entry),
  );
};

const createWindowId = (appId: string) => {
  const randomPart =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${appId}:${randomPart}`;
};

const normalizeWindows = (
  value: unknown,
  desktopIds: string[] = [DEFAULT_DESKTOP_ID],
): AppWindow[] => {
  if (!Array.isArray(value)) return [];
  const area = getWorkArea();
  const windows = value.flatMap((item): AppWindow[] => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as Partial<AppWindow>;
    if (
      typeof candidate.id !== "string" ||
      typeof candidate.appId !== "string"
    ) {
      return [];
    }

    const definition = getAppDefinition(candidate.appId);
    const bounds = clampBounds(
      {
        x: Number.isFinite(candidate.x) ? Number(candidate.x) : WINDOW_MARGIN,
        y: Number.isFinite(candidate.y) ? Number(candidate.y) : WINDOW_MARGIN,
        width: Number.isFinite(candidate.width)
          ? Number(candidate.width)
          : definition.width,
        height: Number.isFinite(candidate.height)
          ? Number(candidate.height)
          : definition.height,
      },
      area,
    );
    const snapLayout = SNAP_LAYOUTS.includes(candidate.snapLayout as SnapLayout)
      ? (candidate.snapLayout as SnapLayout)
      : null;
    const normalizedBounds = snapLayout ? snapBounds(snapLayout, area) : bounds;

    return [
      {
        ...normalizedBounds,
        id: candidate.id,
        appId: candidate.appId,
        title:
          typeof candidate.title === "string"
            ? candidate.title
            : definition.title,
        isOpen: true,
        isMinimized: Boolean(candidate.isMinimized),
        isMaximized: snapLayout ? false : Boolean(candidate.isMaximized),
        zIndex: Number.isFinite(candidate.zIndex) ? Number(candidate.zIndex) : 0,
        params: normalizeParams(candidate.params),
        snapLayout,
        restoreBounds: isValidBounds(candidate.restoreBounds)
          ? clampBounds(candidate.restoreBounds, area)
          : undefined,
        desktopId: desktopIds.includes(candidate.desktopId as string)
          ? (candidate.desktopId as string)
          : desktopIds[0],
      },
    ];
  });
  // Keep the saved stacking order, but re-base z-indexes so they stay small.
  const byZ = [...windows].sort((a, b) => a.zIndex - b.zIndex);
  return windows.map((item) => ({ ...item, zIndex: 10 + byZ.indexOf(item) }));
};

export const normalizeDesktops = (
  value: unknown,
): { desktops: VirtualDesktop[]; currentDesktopId: string } => {
  const fallback = {
    desktops: [{ id: DEFAULT_DESKTOP_ID, name: "Masaüstü 1" }],
    currentDesktopId: DEFAULT_DESKTOP_ID,
  };
  if (!value || typeof value !== "object") return fallback;
  const candidate = value as { desktops?: unknown; currentDesktopId?: unknown };
  if (!Array.isArray(candidate.desktops)) return fallback;
  const desktops = candidate.desktops.filter(
    (item): item is VirtualDesktop =>
      Boolean(item) &&
      typeof item.id === "string" &&
      typeof item.name === "string",
  );
  if (desktops.length === 0) return fallback;
  const currentDesktopId = desktops.some(
    (item) => item.id === candidate.currentDesktopId,
  )
    ? (candidate.currentDesktopId as string)
    : desktops[0].id;
  return { desktops, currentDesktopId };
};

const loadInitialState = (): WindowState => {
  try {
    const { desktops, currentDesktopId } = normalizeDesktops(
      JSON.parse(localStorage.getItem("win11_desktops") ?? "null"),
    );
    const windows = normalizeWindows(
      JSON.parse(localStorage.getItem("win11_windows") ?? "[]"),
      desktops.map((item) => item.id),
    );
    const requestedActive = localStorage.getItem("win11_active_window_id");
    const activeWindowId = windows.some(
      (item) =>
        item.id === requestedActive &&
        !item.isMinimized &&
        item.desktopId === currentDesktopId,
    )
      ? requestedActive
      : topVisibleWindowId(windows, currentDesktopId);
    return {
      windows,
      activeWindowId,
      desktopSnapshot: null,
      desktops,
      currentDesktopId,
    };
  } catch {
    return createEmptyWindowState();
  }
};

/** Next free "Masaüstü N" name. */
const nextDesktopName = (desktops: VirtualDesktop[]) => {
  let n = desktops.length + 1;
  while (desktops.some((item) => item.name === `Masaüstü ${n}`)) n += 1;
  return `Masaüstü ${n}`;
};

export const windowReducer = (
  state: WindowState,
  action: WindowAction,
): WindowState => {
  switch (action.type) {
    case "open": {
      const definition = getAppDefinition(action.appId);
      const requestedDocument =
        action.appId === "notepad" ? documentWindowKey(action.params) : null;
      const existing = state.windows.find(
        (item) =>
          (definition.singleInstance && item.appId === action.appId) ||
          (requestedDocument !== null &&
            item.appId === "notepad" &&
            (documentWindowKey(item.params) === requestedDocument ||
              item.openDocuments?.includes(requestedDocument))),
      );
      const zIndex = nextZIndex(state.windows);

      if (existing) {
        return {
          ...state,
          // A single-instance app open elsewhere pulls you to its desktop.
          currentDesktopId: existing.desktopId,
          windows: state.windows.map((item) =>
            item.id === existing.id
              ? {
                  ...item,
                  isMinimized: false,
                  zIndex,
                  // A reopened Notepad document keeps its params object, so the
                  // editor doesn't reload and drop unsaved edits; one in
                  // another tab is passed on so the editor selects that tab.
                  params:
                    action.params &&
                    (requestedDocument === null ||
                      documentWindowKey(item.params) !== requestedDocument)
                      ? { ...item.params, ...action.params }
                      : item.params,
                }
              : item,
          ),
          activeWindowId: existing.id,
          desktopSnapshot: null,
        };
      }

      const id = action.id;
      const bounds = makeInitialBounds(
        definition.width,
        definition.height,
        action.area,
        state.windows.filter((item) => item.desktopId === state.currentDesktopId)
          .length,
      );
      const title =
        action.appId === "notepad" && action.params?.fileName
          ? `${action.params.fileName} - Not Defteri`
          : definition.title;
      const created: AppWindow = {
        ...bounds,
        id,
        title,
        appId: action.appId,
        isOpen: true,
        isMinimized: false,
        isMaximized: false,
        zIndex,
        params: action.params,
        snapLayout: null,
        desktopId: state.currentDesktopId,
      };
      return {
        ...state,
        windows: [...state.windows, created],
        activeWindowId: id,
        desktopSnapshot: null,
      };
    }

    case "close": {
      const windows = state.windows.filter((item) => item.id !== action.id);
      return {
        ...state,
        windows,
        activeWindowId:
          state.activeWindowId === action.id
            ? topVisibleWindowId(windows, state.currentDesktopId)
            : state.activeWindowId,
        desktopSnapshot:
          state.desktopSnapshot?.filter((id) => id !== action.id) ?? null,
      };
    }

    case "minimize": {
      if (!state.windows.some((item) => item.id === action.id)) return state;
      const windows = state.windows.map((item) =>
        item.id === action.id ? { ...item, isMinimized: true } : item,
      );
      return {
        ...state,
        windows,
        activeWindowId:
          state.activeWindowId === action.id
            ? topVisibleWindowId(windows, state.currentDesktopId)
            : state.activeWindowId,
      };
    }

    case "focus": {
      const target = state.windows.find((item) => item.id === action.id);
      if (!target) return state;
      const topZ = Math.max(9, ...state.windows.map((item) => item.zIndex));
      const needsRaise = target.isMinimized || target.zIndex < topZ;
      // Already focused & on top: keep same state so inputs (Terminal) keep focus.
      if (
        !needsRaise &&
        state.activeWindowId === action.id &&
        !target.isMinimized &&
        state.desktopSnapshot === null &&
        target.desktopId === state.currentDesktopId
      ) {
        return state;
      }
      return {
        ...state,
        currentDesktopId: target.desktopId,
        windows: state.windows.map((item) =>
          item.id === action.id
            ? {
                ...item,
                isMinimized: false,
                zIndex: needsRaise ? topZ + 1 : item.zIndex,
              }
            : item,
        ),
        activeWindowId: action.id,
        desktopSnapshot: null,
      };
    }

    case "deactivate":
      return state.activeWindowId === null ? state : { ...state, activeWindowId: null };

    case "maximize": {
      const target = state.windows.find((item) => item.id === action.id);
      if (!target) return state;
      const zIndex = nextZIndex(state.windows);
      const windows = state.windows.map((item) => {
        if (item.id !== action.id) return item;
        if (item.isMaximized) {
          const restored = item.restoreBounds ?? item;
          return {
            ...item,
            ...restored,
            isMaximized: false,
            isMinimized: false,
            snapLayout: null,
            restoreBounds: undefined,
            zIndex,
          };
        }
        const restoreBounds =
          item.restoreBounds ??
          ({
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
          } satisfies WindowBounds);
        return {
          ...item,
          isMaximized: true,
          isMinimized: false,
          snapLayout: null,
          restoreBounds,
          zIndex,
        };
      });
      return {
        ...state,
        windows,
        activeWindowId: action.id,
        desktopSnapshot: null,
      };
    }

    case "restore": {
      const target = state.windows.find((item) => item.id === action.id);
      if (!target) return state;
      const base = target.restoreBounds ?? target;
      const zIndex = nextZIndex(state.windows);
      return {
        ...state,
        windows: state.windows.map((item) =>
          item.id === action.id
            ? {
                ...item,
                ...base,
                x: action.x ?? base.x,
                y: action.y ?? base.y,
                isMaximized: false,
                isMinimized: false,
                snapLayout: null,
                restoreBounds: undefined,
                zIndex,
              }
            : item,
        ),
        activeWindowId: action.id,
        desktopSnapshot: null,
      };
    }

    case "move":
      return {
        ...state,
        windows: state.windows.map((item) =>
          item.id === action.id
            ? {
                ...item,
                x: action.x,
                y: action.y,
                isMaximized: false,
                snapLayout: null,
                restoreBounds: undefined,
              }
            : item,
        ),
      };

    case "resize":
      return {
        ...state,
        windows: state.windows.map((item) =>
          item.id === action.id
            ? {
                ...item,
                width: action.width,
                height: action.height,
                x: action.x ?? item.x,
                y: action.y ?? item.y,
                isMaximized: false,
                snapLayout: null,
                restoreBounds: undefined,
              }
            : item,
        ),
      };

    case "snap": {
      const target = state.windows.find((item) => item.id === action.id);
      if (!target) return state;
      const restoreBounds =
        target.restoreBounds ??
        ({
          x: target.x,
          y: target.y,
          width: target.width,
          height: target.height,
        } satisfies WindowBounds);
      const bounds = snapBounds(action.layout, action.area);
      const zIndex = nextZIndex(state.windows);
      return {
        ...state,
        windows: state.windows.map((item) =>
          item.id === action.id
            ? {
                ...item,
                ...bounds,
                isMaximized: false,
                isMinimized: false,
                snapLayout: action.layout,
                restoreBounds,
                zIndex,
              }
            : item,
        ),
        activeWindowId: action.id,
        desktopSnapshot: null,
      };
    }

    case "minimize-all":
      return {
        ...state,
        windows: state.windows.map((item) =>
          item.desktopId === state.currentDesktopId
            ? { ...item, isMinimized: true }
            : item,
        ),
        activeWindowId: null,
        desktopSnapshot: null,
      };

    case "toggle-desktop": {
      if (state.desktopSnapshot) {
        const restorable = state.desktopSnapshot.filter((id) =>
          state.windows.some((item) => item.id === id),
        );
        const topId = restorable.at(-1) ?? null;
        return {
          ...state,
          windows: state.windows.map((item) =>
            restorable.includes(item.id)
              ? { ...item, isMinimized: false }
              : item,
          ),
          activeWindowId: topId,
          desktopSnapshot: null,
        };
      }
      const visible = state.windows
        .filter(
          (item) =>
            !item.isMinimized && item.desktopId === state.currentDesktopId,
        )
        .sort((a, b) => a.zIndex - b.zIndex)
        .map((item) => item.id);
      if (visible.length === 0) return state;
      return {
        ...state,
        windows: state.windows.map((item) =>
          visible.includes(item.id) ? { ...item, isMinimized: true } : item,
        ),
        activeWindowId: null,
        desktopSnapshot: visible,
      };
    }

    case "cycle": {
      const ordered = state.windows
        .filter((item) => item.desktopId === state.currentDesktopId)
        .sort((a, b) => b.zIndex - a.zIndex);
      if (ordered.length === 0) return state;
      const currentIndex = ordered.findIndex(
        (item) => item.id === state.activeWindowId,
      );
      const startIndex = currentIndex < 0 ? -1 : currentIndex;
      const targetIndex =
        (startIndex + action.direction + ordered.length) % ordered.length;
      const target = ordered[targetIndex];
      const zIndex = nextZIndex(state.windows);
      return {
        ...state,
        windows: state.windows.map((item) =>
          item.id === target.id
            ? { ...item, isMinimized: false, zIndex }
            : item,
        ),
        activeWindowId: target.id,
        desktopSnapshot: null,
      };
    }

    case "reconcile":
      return {
        ...state,
        windows: state.windows.map((item) => {
          const restoreBounds = item.restoreBounds
            ? clampBounds(item.restoreBounds, action.area)
            : undefined;
          if (item.snapLayout) {
            return {
              ...item,
              ...snapBounds(item.snapLayout, action.area),
              restoreBounds,
            };
          }
          return {
            ...item,
            ...clampBounds(item, action.area),
            restoreBounds,
          };
        }),
      };

    case "update-meta":
      return {
        ...state,
        windows: state.windows.map((item) =>
          item.id === action.id
            ? {
                ...item,
                title: action.update.title ?? item.title,
                params: action.update.params
                  ? { ...item.params, ...action.update.params }
                  : item.params,
                openDocuments: action.update.openDocuments ?? item.openDocuments,
              }
            : item,
        ),
      };
    case "desktop-add": {
      const desktops = [
        ...state.desktops,
        { id: action.id, name: nextDesktopName(state.desktops) },
      ];
      if (!action.switchTo) return { ...state, desktops };
      return {
        ...state,
        desktops,
        currentDesktopId: action.id,
        activeWindowId: null,
        desktopSnapshot: null,
      };
    }

    case "desktop-remove": {
      const index = state.desktops.findIndex((item) => item.id === action.id);
      if (index < 0 || state.desktops.length < 2) return state;
      const desktops = state.desktops.filter((item) => item.id !== action.id);
      // Like Windows: windows move to the desktop on the left (or the new first).
      const heir = desktops[Math.max(0, index - 1)].id;
      const windows = state.windows.map((item) =>
        item.desktopId === action.id ? { ...item, desktopId: heir } : item,
      );
      const currentDesktopId =
        state.currentDesktopId === action.id ? heir : state.currentDesktopId;
      return {
        ...state,
        desktops,
        windows,
        currentDesktopId,
        activeWindowId:
          currentDesktopId === state.currentDesktopId
            ? state.activeWindowId
            : topVisibleWindowId(windows, currentDesktopId),
        desktopSnapshot: null,
      };
    }

    case "desktop-switch":
    case "desktop-step": {
      let target: string;
      if (action.type === "desktop-switch") {
        if (!state.desktops.some((item) => item.id === action.id)) return state;
        target = action.id;
      } else {
        const index = state.desktops.findIndex(
          (item) => item.id === state.currentDesktopId,
        );
        const next = state.desktops[index + action.step];
        if (!next) return state;
        target = next.id;
      }
      if (target === state.currentDesktopId) return state;
      return {
        ...state,
        currentDesktopId: target,
        activeWindowId: topVisibleWindowId(state.windows, target),
        desktopSnapshot: null,
      };
    }

    case "desktop-rename": {
      const name = action.name.trim();
      if (!name) return state;
      return {
        ...state,
        desktops: state.desktops.map((item) =>
          item.id === action.id ? { ...item, name } : item,
        ),
      };
    }

    case "desktop-move-window": {
      const target = state.windows.find((item) => item.id === action.windowId);
      if (
        !target ||
        target.desktopId === action.desktopId ||
        !state.desktops.some((item) => item.id === action.desktopId)
      ) {
        return state;
      }
      const windows = state.windows.map((item) =>
        item.id === action.windowId
          ? { ...item, desktopId: action.desktopId }
          : item,
      );
      return {
        ...state,
        windows,
        activeWindowId:
          state.activeWindowId === action.windowId
            ? topVisibleWindowId(windows, state.currentDesktopId)
            : state.activeWindowId,
      };
    }

    default:
      return state;
  }
};


/** Test / reset helper - empty desktop session. */
export const createEmptyWindowState = (): WindowState => ({
  windows: [],
  activeWindowId: null,
  desktopSnapshot: null,
  desktops: [{ id: DEFAULT_DESKTOP_ID, name: "Masaüstü 1" }],
  currentDesktopId: DEFAULT_DESKTOP_ID,
});

export const WindowProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, dispatch] = useReducer(
    windowReducer,
    undefined,
    loadInitialState,
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const serializableWindows = state.windows.map((item) => ({
          ...item,
          openDocuments: undefined,
          params: item.params
            ? { ...item.params, content: undefined }
            : undefined,
        }));
        localStorage.setItem(
          "win11_windows",
          JSON.stringify(serializableWindows),
        );
        if (state.activeWindowId) {
          localStorage.setItem(
            "win11_active_window_id",
            state.activeWindowId,
          );
        } else {
          localStorage.removeItem("win11_active_window_id");
        }
      } catch (error) {
        console.warn("Pencere oturumu kaydedilemedi", error);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [state.activeWindowId, state.windows]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "win11_desktops",
        JSON.stringify({
          desktops: state.desktops,
          currentDesktopId: state.currentDesktopId,
        }),
      );
    } catch {
      /* storage unavailable */
    }
  }, [state.desktops, state.currentDesktopId]);

  const openApp = useCallback((appId: string, params?: WindowParams) => {
    dispatch({
      type: "open",
      appId,
      params,
      id: createWindowId(appId),
      area: getWorkArea(),
    });
  }, []);

  const closeWindow = useCallback((id: string) => {
    if (!hasGuard(id)) {
      dispatch({ type: "close", id });
      return;
    }
    // Bring the window up so the question has its context.
    dispatch({ type: "focus", id });
    void confirmWindowClose(id).then((allowed) => {
      if (allowed) dispatch({ type: "close", id });
    });
  }, []);
  const minimizeWindow = useCallback(
    (id: string) => dispatch({ type: "minimize", id }),
    [],
  );
  const maximizeWindow = useCallback(
    (id: string) => dispatch({ type: "maximize", id }),
    [],
  );
  const restoreWindow = useCallback(
    (id: string, x?: number, y?: number) =>
      dispatch({ type: "restore", id, x, y }),
    [],
  );
  const focusWindow = useCallback(
    (id: string) => dispatch({ type: "focus", id }),
    [],
  );
  const deactivateWindows = useCallback(() => dispatch({ type: "deactivate" }), []);
  const updateWindowPosition = useCallback(
    (id: string, x: number, y: number) =>
      dispatch({ type: "move", id, x, y }),
    [],
  );
  const updateWindowSize = useCallback(
    (
      id: string,
      width: number,
      height: number,
      x?: number,
      y?: number,
    ) => dispatch({ type: "resize", id, width, height, x, y }),
    [],
  );
  const snapWindow = useCallback(
    (id: string, layout: SnapLayout) =>
      dispatch({ type: "snap", id, layout, area: getWorkArea() }),
    [],
  );
  const minimizeAllWindows = useCallback(
    () => dispatch({ type: "minimize-all" }),
    [],
  );
  const toggleShowDesktop = useCallback(
    () => dispatch({ type: "toggle-desktop" }),
    [],
  );
  const cycleWindows = useCallback(
    (direction: 1 | -1 = 1) => dispatch({ type: "cycle", direction }),
    [],
  );
  const reconcileWindows = useCallback(
    () => dispatch({ type: "reconcile", area: getWorkArea() }),
    [],
  );
  const updateWindowMeta = useCallback(
    (id: string, update: WindowMetaUpdate) =>
      dispatch({ type: "update-meta", id, update }),
    [],
  );

  useEffect(() => {
    let frame = 0;
    const handleResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reconcileWindows);
    };
    window.addEventListener("resize", handleResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", handleResize);
    };
  }, [reconcileWindows]);

  const addDesktop = useCallback(
    (switchTo = false) =>
      dispatch({
        type: "desktop-add",
        id: `desktop-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        switchTo,
      }),
    [],
  );
  const removeDesktop = useCallback(
    (id: string) => dispatch({ type: "desktop-remove", id }),
    [],
  );
  const switchDesktop = useCallback(
    (id: string) => dispatch({ type: "desktop-switch", id }),
    [],
  );
  const switchDesktopBy = useCallback(
    (step: 1 | -1) => dispatch({ type: "desktop-step", step }),
    [],
  );
  const renameDesktop = useCallback(
    (id: string, name: string) => dispatch({ type: "desktop-rename", id, name }),
    [],
  );
  const moveWindowToDesktop = useCallback(
    (windowId: string, desktopId: string) =>
      dispatch({ type: "desktop-move-window", windowId, desktopId }),
    [],
  );

  const currentWindows = useMemo(
    () =>
      state.windows.filter((item) => item.desktopId === state.currentDesktopId),
    [state.windows, state.currentDesktopId],
  );

  const value = useMemo<WindowContextType>(
    () => ({
      windows: currentWindows,
      allWindows: state.windows,
      desktops: state.desktops,
      currentDesktopId: state.currentDesktopId,
      addDesktop,
      removeDesktop,
      switchDesktop,
      switchDesktopBy,
      renameDesktop,
      moveWindowToDesktop,
      activeWindowId: state.activeWindowId,
      isShowingDesktop: state.desktopSnapshot !== null,
      openApp,
      closeWindow,
      minimizeWindow,
      maximizeWindow,
      restoreWindow,
      focusWindow,
      deactivateWindows,
      updateWindowPosition,
      updateWindowSize,
      snapWindow,
      minimizeAllWindows,
      toggleShowDesktop,
      cycleWindows,
      updateWindowMeta,
    }),
    [
      currentWindows,
      state.desktops,
      state.currentDesktopId,
      addDesktop,
      removeDesktop,
      switchDesktop,
      switchDesktopBy,
      renameDesktop,
      moveWindowToDesktop,
      closeWindow,
      cycleWindows,
      focusWindow,
      deactivateWindows,
      maximizeWindow,
      minimizeAllWindows,
      minimizeWindow,
      openApp,
      restoreWindow,
      snapWindow,
      state.activeWindowId,
      state.desktopSnapshot,
      state.windows,
      toggleShowDesktop,
      updateWindowPosition,
      updateWindowSize,
      updateWindowMeta,
    ],
  );

  return (
    <WindowContext.Provider value={value}>{children}</WindowContext.Provider>
  );
};

export const useWindow = () => {
  const context = useContext(WindowContext);
  if (!context) {
    throw new Error("useWindow must be used within a WindowProvider");
  }
  return context;
};
