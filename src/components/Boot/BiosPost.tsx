import React, { lazy, Suspense, useEffect, useState } from "react";
import { useSystem } from "../../context/SystemContext";
import { SYSTEM_INFO } from "../../systemInfo";
import { BiosPasswordPrompt } from "./BiosPasswordPrompt";
import { ramSpeedMHz, readBiosSettings } from "./biosSettings";
import { BIOS_POST_MS } from "./bootTimings";

/** POST with "Hızlı Önyükleme" on: still long enough to press DEL. */
const FAST_BOOT_POST_MS = 1500;

// Only needed after DEL (or from the BIOS app), so it stays out of the main chunk.
const MSIBIOSSetup = lazy(async () => ({
  default: (await import("./MSIBios")).MSIBIOSSetup,
}));

export const MSIBios: React.FC = () => {
  const { setBootStage } = useSystem();
  const [showSetup, setShowSetup] = useState(false);
  const [askPassword, setAskPassword] = useState(false);
  const [dots, setDots] = useState("");
  const bios = readBiosSettings();
  const { fastBoot, userPassword } = bios;

  useEffect(() => {
    if (showSetup || askPassword) return;

    // BIOS POST console typing simulator
    const interval = setInterval(() => {
      setDots((d) => (d.length < 3 ? d + "." : ""));
    }, 500);

    // Auto transition to loading screen after 4.5 seconds if they don't enter BIOS
    const timeout = setTimeout(() => {
      if (userPassword) setAskPassword(true);
      else setBootStage("loading");
    }, fastBoot ? FAST_BOOT_POST_MS : BIOS_POST_MS);

    // Keydown listener for DEL key
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Del") {
        setShowSetup(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showSetup, askPassword, fastBoot, userPassword, setBootStage]);

  if (showSetup) {
    return (
      <Suspense fallback={<div style={{ height: "100vh", background: "#000" }} />}>
        {/* Leaving the setup restarts the PC: POST runs again with the new settings. */}
        <MSIBIOSSetup onExit={() => setShowSetup(false)} />
      </Suspense>
    );
  }

  if (askPassword) {
    return (
      <div className="bios-setup-container" style={{ height: "100dvh" }}>
        <BiosPasswordPrompt
          title="Kullanıcı şifresini girin"
          password={userPassword}
          onUnlock={() => setBootStage("loading")}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundImage:
          `linear-gradient(rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0.72)), url(${import.meta.env.BASE_URL}bbg.jpg)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        color: "#fff",
        width: "100vw",
        height: "100vh",
        fontFamily: "monospace",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* MSI Logo removed - background and text only */}

      {/* POST Information */}
      <div
        style={{
          position: "absolute",
          bottom: "80px",
          left: "50px",
          textAlign: "left",
          fontSize: "13px",
          lineHeight: "1.8",
          color: "#aaaaaa",
        }}
      >
        <div>{SYSTEM_INFO.bios}</div>
        <div>{SYSTEM_INFO.cpu}</div>
        <div>
          DRAM DDR5 Hızı: {ramSpeedMHz(bios)} MHz | Toplam Kapasite:{" "}
          {SYSTEM_INFO.ramGB * 1024} MB ({SYSTEM_INFO.ramGB} GB)
        </div>
        <div>PCIe M.2 NVMe SSD 2 TB algılandı.</div>
        <div
          style={{ color: "#ff3b30", fontWeight: "bold", marginTop: "10px" }}
        >
          BIOS ayarlarına girmek için [DEL] veya [DELETE] tuşuna basın{dots}
        </div>
      </div>
    </div>
  );
};
