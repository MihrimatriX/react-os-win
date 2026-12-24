import React, { useEffect, useRef } from "react";
import { SystemProvider, useSystem } from "./context/SystemContext";
import { FSProvider } from "./context/FSContext";
import { WindowProvider, useWindow } from "./context/WindowContext";
import { AppHost } from "./appRegistry";

// Boot Screens
import { MSIBios } from "./components/Boot/BiosPost";
import LoadingScreen from "./components/Boot/LoadingScreen";
import LoginScreen from "./components/Boot/LoginScreen";

// Desktop & Panels
import Desktop from "./components/Desktop/Desktop";
import Window from "./components/Window/Window";
import Taskbar from "./components/Taskbar/Taskbar";
import StartMenu from "./components/Taskbar/StartMenu";
import QuickSettings from "./components/Taskbar/QuickSettings";
import CalendarPanel from "./components/Taskbar/CalendarPanel";
import WidgetsPanel from "./components/Taskbar/WidgetsPanel";
import TaskView from "./components/Taskbar/TaskView";
import { useMicaSource } from "./hooks/useMicaSource";
import { useNarrator } from "./hooks/useNarrator";
import ToastHost from "./components/Notifications/ToastHost";
import DialogHost from "./components/Common/DialogHost";
import { usePreferences } from "./preferences";
import { notify } from "./notifications";
import SnapAssist from "./components/Window/SnapAssist";
import AltTabSwitcher from "./components/Window/AltTabSwitcher";

const OSContent: React.FC = () => {
  const {
    bootStage,
    isShutdown,
    isLocked,
    lockSystem,
    isStartOpen,
    setStartOpen,
    isQuickSettingsOpen,
    isCalendarOpen,
    isWidgetsOpen,
    isTaskViewOpen,
    setTaskViewOpen,
    closeSystemPanels,
    brightness,
    volume,
    wallpaper,
  } = useSystem();
  const { nightLight, narrator } = usePreferences();
  useMicaSource(wallpaper);
  useNarrator(narrator, volume);
  const {
    windows,
    allWindows,
    currentDesktopId,
    switchDesktopBy,
    addDesktop,
    removeDesktop,
    activeWindowId,
    closeWindow,
    minimizeWindow,
    maximizeWindow,
    restoreWindow,
    snapWindow,
    toggleShowDesktop,
    openApp,
  } = useWindow();
  const metaKeyUsedAsModifier = useRef(false);
  const projectsAutoOpened = useRef(false);
  const chimePlayed = useRef(false);

  // Boot/desktop hazır olunca Projelerim penceresini otomatik aç (sayfa başına bir kez;
  // kilitle → giriş sonrası kullanıcının kapattığı pencere tekrar açılmasın)
  useEffect(() => {
    if (bootStage !== "desktop" || projectsAutoOpened.current) return;
    const timer = window.setTimeout(() => {
      projectsAutoOpened.current = true;
      if (!allWindows.some((w) => w.appId === "projects")) openApp("projects");
    }, 550);
    return () => window.clearTimeout(timer);
  }, [bootStage, openApp, allWindows]);

  // The browser's own menu only belongs on text: to paste, copy or spell-check.
  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const onText =
        target?.closest?.("input, textarea, [contenteditable='true']") ||
        document.getSelection()?.toString();
      if (!onText) event.preventDefault();
    };
    document.addEventListener("contextmenu", onContextMenu);
    return () => document.removeEventListener("contextmenu", onContextMenu);
  }, []);

  useEffect(() => {
    let lastShown = 0;
    const onStorageError = () => {
      if (Date.now() - lastShown < 30_000) return;
      lastShown = Date.now();
      notify({
        appId: "explorer",
        appName: "Depolama",
        title: "Disk alanı yetersiz",
        body: "Son değişiklikler kaydedilemedi. Yer açmak için dosya silin.",
      });
    };
    window.addEventListener("vfs-storage-error", onStorageError);
    return () => window.removeEventListener("vfs-storage-error", onStorageError);
  }, []);

  // Once per boot, not on every unlock; silent when muted.
  useEffect(() => {
    if (bootStage === "bios") chimePlayed.current = false;
    if (bootStage === "desktop" && !chimePlayed.current) {
      const playStartupChime = () => {
        chimePlayed.current = true;
        // Browsers stay silent until the page has been clicked or typed in.
        if (volume === 0 || navigator.userActivation?.hasBeenActive === false) return;
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as Window & { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          const notes = [349.23, 440.0, 523.25, 659.25];
          const delays = [0, 0.08, 0.16, 0.24];

          notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, ctx.currentTime + delays[idx]);
            gain.gain.setValueAtTime(0, ctx.currentTime + delays[idx]);
            gain.gain.linearRampToValueAtTime(
              0.1 * (volume / 100),
              ctx.currentTime + delays[idx] + 0.18,
            );
            gain.gain.exponentialRampToValueAtTime(
              0.001,
              ctx.currentTime + delays[idx] + 1.8,
            );
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + delays[idx]);
            osc.stop(ctx.currentTime + delays[idx] + 1.8);
          });

          window.setTimeout(() => void ctx.close(), 2300);
        } catch (e) {
          console.warn("AudioContext failed to start", e);
        }
      };

      const timer = setTimeout(playStartupChime, 250);
      return () => clearTimeout(timer);
    }
  }, [bootStage, volume]);

  useEffect(() => {
    if (bootStage !== "desktop") return;

    // On a Mac, Cmd+arrows and Cmd+D/E/I belong to the text being edited.
    const isMac = /mac/i.test(navigator.platform);

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === "meta") {
        // A fresh press; an earlier keyup may have been lost to the browser.
        if (!e.repeat) metaKeyUsedAsModifier.current = false;
      } else if (e.metaKey) {
        metaKeyUsedAsModifier.current = true;
      }

      if (e.altKey && e.key === "F4") {
        e.preventDefault();
        if (activeWindowId) closeWindow(activeWindowId);
        return;
      }

      if (e.ctrlKey && e.shiftKey && e.key === "Escape") {
        e.preventDefault();
        closeSystemPanels();
        openApp("taskmgr");
        return;
      }

      if (e.key === "Escape") {
        closeSystemPanels();
        return;
      }

      if (!e.metaKey || e.repeat) return;
      if (
        isMac &&
        (e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable='true']")
      ) {
        return;
      }

      if (e.ctrlKey) {
        if (key === "d") {
          e.preventDefault();
          addDesktop(true);
        } else if (e.key === "F4") {
          e.preventDefault();
          removeDesktop(currentDesktopId);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          switchDesktopBy(e.key === "ArrowRight" ? 1 : -1);
        }
        return;
      }

      if (key === "d") {
        e.preventDefault();
        closeSystemPanels();
        toggleShowDesktop();
      } else if (key === "e") {
        e.preventDefault();
        closeSystemPanels();
        openApp("explorer");
      } else if (key === "i") {
        e.preventDefault();
        closeSystemPanels();
        openApp("settings");
      } else if (key === "l") {
        e.preventDefault();
        lockSystem();
      } else if (e.key === "Tab") {
        e.preventDefault();
        setTaskViewOpen(!isTaskViewOpen);
      } else if (activeWindowId && e.key === "ArrowLeft") {
        e.preventDefault();
        snapWindow(activeWindowId, "left-half");
      } else if (activeWindowId && e.key === "ArrowRight") {
        e.preventDefault();
        snapWindow(activeWindowId, "right-half");
      } else if (activeWindowId && e.key === "ArrowUp") {
        e.preventDefault();
        const activeWindow = windows.find((win) => win.id === activeWindowId);
        if (!activeWindow?.isMaximized) maximizeWindow(activeWindowId);
      } else if (activeWindowId && e.key === "ArrowDown") {
        e.preventDefault();
        const activeWindow = windows.find((win) => win.id === activeWindowId);
        if (activeWindow?.isMaximized || activeWindow?.snapLayout) {
          restoreWindow(activeWindowId);
        } else {
          minimizeWindow(activeWindowId);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key !== "Meta") return;
      if (!metaKeyUsedAsModifier.current) {
        e.preventDefault();
        setStartOpen(!isStartOpen);
      }
      metaKeyUsedAsModifier.current = false;
    };

    // Win/Cmd+click (multi-select) is a modifier use too.
    const handlePointerDown = (e: PointerEvent) => {
      if (e.metaKey) metaKeyUsedAsModifier.current = true;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [
    bootStage,
    activeWindowId,
    windows,
    closeWindow,
    minimizeWindow,
    maximizeWindow,
    restoreWindow,
    snapWindow,
    toggleShowDesktop,
    addDesktop,
    removeDesktop,
    switchDesktopBy,
    currentDesktopId,
    openApp,
    closeSystemPanels,
    lockSystem,
    isTaskViewOpen,
    setTaskViewOpen,
    isStartOpen,
    setStartOpen,
  ]);

  if (isShutdown) {
    return (
      <div
        style={{
          width: "100vw",
          height: "100vh",
          backgroundColor: "#000000",
          color: "#555555",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "sans-serif",
        }}
      >
        <p style={{ fontSize: "14px", letterSpacing: "1px" }}>
          Sistem kapatılıyor…
        </p>
        <p style={{ fontSize: "11px", marginTop: "10px", opacity: 0.7 }}>
          ahmetfuzunkaya.com
        </p>
      </div>
    );
  }

  // Locking keeps the session (and any unsaved work) alive behind the login
  // screen; at boot there is no session yet.
  const isDesktopMounted = bootStage === "desktop" || (bootStage === "login" && isLocked);
  const isPanelOpen =
    isStartOpen || isQuickSettingsOpen || isCalendarOpen || isWidgetsOpen || isTaskViewOpen;

  return (
    <>
      {bootStage === "bios" && <MSIBios />}
      {bootStage === "loading" && <LoadingScreen />}
      {isDesktopMounted && (
        <div
          className={isPanelOpen ? "panel-open" : undefined}
          inert={bootStage !== "desktop"}
          style={{
            position: "relative",
            width: "100vw",
            height: "100dvh",
            overflow: "hidden",
          }}
        >
          <Desktop>
            {allWindows.map((win) => (
              <Window
                key={win.id}
                win={win}
                offDesktop={win.desktopId !== currentDesktopId}
              >
                <AppHost win={win} onClose={closeWindow} />
              </Window>
            ))}
          </Desktop>

          <StartMenu />
          <QuickSettings />
          <CalendarPanel />
          <ToastHost />
          <SnapAssist />
          {bootStage === "desktop" && <AltTabSwitcher />}
          <WidgetsPanel />
          <TaskView />
          <Taskbar />
        </div>
      )}
      {bootStage === "login" && <LoginScreen />}
      {(bootStage === "desktop" || bootStage === "login") && (
        <>
          {nightLight && <div className="night-light-overlay" aria-hidden="true" />}
          <div
            className="screen-brightness-overlay"
            style={{ opacity: ((100 - brightness) / 100) * 0.62 }}
            aria-hidden="true"
          />
        </>
      )}
    </>
  );
};

export const App: React.FC = () => {
  return (
    <SystemProvider>
      <FSProvider>
        <WindowProvider>
          <OSContent />
          <DialogHost />
        </WindowProvider>
      </FSProvider>
    </SystemProvider>
  );
};

export default App;
