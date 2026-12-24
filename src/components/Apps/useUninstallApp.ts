import { confirmWindowClose, hasGuard } from "../../closeGuards";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import { osConfirm } from "../../dialogs";

/** Asks, closes the app's windows on every desktop, then removes the app. */
export const useUninstallApp = () => {
  const { uninstallApp } = useSystem();
  const { allWindows, closeWindow, focusWindow } = useWindow();

  return async (appId: string, name: string) => {
    const open = allWindows.filter((win) => win.appId === appId);
    const agreed = await osConfirm({
      title: `${name} kaldırılsın mı?`,
      body: open.length
        ? "Uygulama ve ilgili bilgileri kaldırılacak. Açık pencereleri kapatılacak."
        : "Uygulama ve ilgili bilgileri kaldırılacak.",
      confirmLabel: "Kaldır",
    });
    if (!agreed) return false;
    for (const win of open) {
      if (hasGuard(win.id)) focusWindow(win.id);
      // Unsaved work the user wants to keep also keeps the app.
      if (!(await confirmWindowClose(win.id))) return false;
      closeWindow(win.id);
    }
    uninstallApp(appId);
    return true;
  };
};
