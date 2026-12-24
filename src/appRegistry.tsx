/* eslint-disable react-refresh/only-export-components */
import {
  Component,
  lazy,
  Suspense,
  type ComponentType,
  type FC,
  type LazyExoticComponent,
  type ReactNode,
} from "react";
import type { AppWindow, WindowParams } from "./context/WindowContext";

export type AppHostProps = {
  winId: string;
  params?: WindowParams;
  onClose: () => void;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each app declares the subset of host props it uses
type AppModule = { default: ComponentType<any> };

function wrapApp(
  loader: () => Promise<AppModule>,
): LazyExoticComponent<ComponentType<AppHostProps>> {
  return lazy(async () => {
    const mod = await loader();
    const Inner = mod.default;
    const Wrapped: ComponentType<AppHostProps> = ({ winId, params }) => (
      <Inner winId={winId} params={params} />
    );
    Wrapped.displayName = `LazyApp(${Inner.displayName || Inner.name || "App"})`;
    return { default: Wrapped };
  });
}

/** appId → lazy-loaded window content. Keeps App.tsx free of per-app if chains. */
export const APP_REGISTRY: Record<
  string,
  LazyExoticComponent<ComponentType<AppHostProps>>
> = {
  explorer: wrapApp(() => import("./components/Apps/FileExplorer")),
  notepad: wrapApp(() => import("./components/Apps/Notepad")),
  settings: wrapApp(() => import("./components/Apps/Settings")),
  calculator: wrapApp(() => import("./components/Apps/Calculator")),
  cmd: wrapApp(() => import("./components/Apps/Terminal")),
  edge: wrapApp(() => import("./components/Apps/Edge")),
  paint: wrapApp(() => import("./components/Apps/Paint")),
  vscode: wrapApp(() => import("./components/Apps/VSCode")),
  minesweeper: wrapApp(() => import("./components/Apps/Minesweeper")),
  camera: wrapApp(() => import("./components/Apps/Camera")),
  imageviewer: wrapApp(() => import("./components/Apps/ImageViewer")),
  store: wrapApp(() => import("./components/Apps/Store")),
  copilot: wrapApp(() => import("./components/Apps/Copilot")),
  taskmgr: wrapApp(() => import("./components/Apps/TaskManager")),
  weather: wrapApp(() => import("./components/Apps/Weather")),
  fdm: wrapApp(() => import("./components/Apps/FreeDownloadManager")),
  torrent: wrapApp(() => import("./components/Apps/TorrentClient")),
  projects: wrapApp(() => import("./components/Apps/Projects")),
  bios: lazy(async () => {
    const mod = await import("./components/Boot/MSIBios");
    const Bios: ComponentType<AppHostProps> = ({ onClose }) => (
      <mod.MSIBIOSSetup isWindowed onExit={onClose} />
    );
    Bios.displayName = "LazyBiosSetup";
    return { default: Bios };
  }),
};

/** Keeps one crashing app (or a failed chunk load) inside its own window
 * instead of unmounting the whole desktop. */
class AppErrorBoundary extends Component<
  { appId: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`Uygulama çöktü: ${this.props.appId}`, error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app-missing" role="alert">
        Uygulama beklenmedik bir hata nedeniyle durdu. Pencereyi kapatıp
        yeniden açabilirsiniz.
      </div>
    );
  }
}

export const AppHost: FC<{
  win: AppWindow;
  onClose: (id: string) => void;
}> = ({ win, onClose }) => {
  const Comp = APP_REGISTRY[win.appId];
  if (!Comp) {
    return (
      <div className="app-missing" role="status">
        Bilinmeyen uygulama: {win.appId}
      </div>
    );
  }
  return (
    <AppErrorBoundary appId={win.appId}>
      <Suspense
        fallback={
          <div className="app-loading-fallback" role="status">
            Yükleniyor…
          </div>
        }
      >
        <Comp
          winId={win.id}
          params={win.params}
          onClose={() => onClose(win.id)}
        />
      </Suspense>
    </AppErrorBoundary>
  );
};

export default AppHost;
