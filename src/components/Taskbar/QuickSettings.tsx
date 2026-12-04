import React, { useState } from "react";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import {
  Wifi,
  WifiOff,
  Bluetooth,
  Volume2,
  VolumeX,
  SunDim,
  Settings,
  Battery,
  ChevronRight,
  Plane,
  Accessibility,
  Leaf,
  Moon,
  Pencil,
} from "../Common/FluentIcons";
import {
  wifiStatusLabel,
  bluetoothStatusLabel,
} from "../../networkState";
import "./quicksettings.css";

export const QuickSettings: React.FC = () => {
  const {
    isQuickSettingsOpen,
    setQuickSettingsOpen,
    wifi,
    setWifi,
    bluetooth,
    setBluetooth,
    volume,
    setVolume,
    brightness,
    setBrightness,
    airplaneMode,
    setAirplaneMode,
    energySaver,
    setEnergySaver,
  } = useSystem();

  const { openApp } = useWindow();
  const [editMode, setEditMode] = useState(false);
  // Night light lives on <html> so it survives the flyout unmounting.
  const [nightLight, setNightLightState] = useState(
    () => document.documentElement.hasAttribute("data-night-light"),
  );
  const setNightLight = (on: boolean) => {
    if (on) document.documentElement.setAttribute("data-night-light", "");
    else document.documentElement.removeAttribute("data-night-light");
    setNightLightState(on);
  };

  if (!isQuickSettingsOpen) return null;

  const openSettings = (tab?: string) => {
    openApp("settings", tab ? { tab } : undefined);
    setQuickSettingsOpen(false);
  };

  const playVolumeBeep = (volLevel: number) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      gain.gain.setValueAtTime((volLevel / 100) * 0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
      osc.addEventListener("ended", () => void ctx.close(), { once: true });
    } catch (e) {
      console.warn("AudioContext failed to beep", e);
    }
  };

  const tiles = [
    {
      id: "wifi",
      label: wifiStatusLabel(wifi, airplaneMode),
      active: wifi && !airplaneMode,
      icon: wifi && !airplaneMode ? <Wifi size={16} /> : <WifiOff size={16} />,
      onToggle: () => setWifi(!wifi),
      onExpand: () => openSettings("network"),
    },
    {
      id: "bt",
      label: bluetoothStatusLabel(bluetooth, airplaneMode),
      active: bluetooth && !airplaneMode,
      icon: <Bluetooth size={16} />,
      onToggle: () => setBluetooth(!bluetooth),
      onExpand: () => openSettings("devices"),
    },
    {
      id: "airplane",
      label: "Uçak modu",
      active: airplaneMode,
      icon: <Plane size={16} />,
      onToggle: () => setAirplaneMode(!airplaneMode),
    },
    {
      id: "energy",
      label: "Enerji tasarrufu",
      active: energySaver,
      icon: <Leaf size={16} />,
      onToggle: () => setEnergySaver(!energySaver),
    },
    {
      id: "nightlight",
      label: "Gece ışığı",
      active: nightLight,
      icon: <Moon size={16} />,
      onToggle: () => setNightLight(!nightLight),
    },
    {
      id: "a11y",
      label: "Erişilebilirlik",
      active: false,
      icon: <Accessibility size={16} />,
      onToggle: () => openSettings("accessibility"),
      onExpand: () => openSettings("accessibility"),
    },
  ];

  return (
    <div
      className="qs-flyout"
      role="dialog"
      aria-label="Hızlı ayarlar"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="qs-body">
        <div className={`qs-tiles ${editMode ? "editing" : ""}`}>
          {tiles.map((tile) => (
            <div key={tile.id} className="qs-tile-cell">
              <div
                className={`qs-tile ${tile.active ? "active" : ""} ${tile.onExpand ? "split" : ""}`}
              >
                <button
                  type="button"
                  className="qs-tile-main"
                  onClick={tile.onToggle}
                  aria-pressed={tile.active}
                  aria-label={tile.label}
                >
                  {tile.icon}
                </button>
                {tile.onExpand && (
                  <button
                    type="button"
                    className="qs-tile-expand"
                    onClick={tile.onExpand}
                    aria-label={`${tile.label} seçenekleri`}
                  >
                    <ChevronRight size={12} />
                  </button>
                )}
              </div>
              <span className="qs-tile-label">{tile.label}</span>
            </div>
          ))}
        </div>

        <div className="qs-sliders">
          <div className="qs-slider-row">
            <span className="qs-slider-icon" aria-hidden>
              <SunDim size={16} />
            </span>
            <input
              type="range"
              min={10}
              max={100}
              value={brightness}
              onChange={(e) => setBrightness(parseInt(e.target.value, 10))}
              className="qs-slider"
              style={{ ["--val" as string]: `${((brightness - 10) / 90) * 100}%` }}
              aria-label="Ekran parlaklığı"
              aria-valuetext={`Yüzde ${brightness}`}
            />
            <span className="qs-slider-trailing" aria-hidden />
          </div>
          <div className="qs-slider-row">
            <button
              type="button"
              className="qs-slider-icon qs-slider-mute"
              onClick={() => setVolume(volume === 0 ? 70 : 0)}
              aria-label={volume === 0 ? "Sesi aç" : "Sesi kapat"}
            >
              {volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => setVolume(parseInt(e.target.value, 10))}
              onMouseUp={() => playVolumeBeep(volume)}
              onTouchEnd={() => playVolumeBeep(volume)}
              className="qs-slider"
              style={{ ["--val" as string]: `${volume}%` }}
              aria-label="Ses düzeyi"
              aria-valuetext={`Yüzde ${volume}`}
            />
            <button
              type="button"
              className="qs-slider-trailing"
              onClick={() => openSettings("system")}
              aria-label="Ses çıkışını seç"
            >
              <ChevronRight size={12} />
            </button>
          </div>
        </div>
      </div>

      <div className="qs-footer">
        <div className="qs-battery">
          <Battery size={16} aria-hidden />
          <span>%100</span>
        </div>
        <div className="qs-footer-actions">
          <button
            type="button"
            className={`qs-footer-btn ${editMode ? "active" : ""}`}
            title="Hızlı ayarları düzenle"
            aria-label="Hızlı ayarları düzenle"
            aria-pressed={editMode}
            onClick={() => setEditMode((v) => !v)}
          >
            <Pencil size={16} />
          </button>
          <button
            type="button"
            className="qs-footer-btn"
            title="Tüm ayarlar"
            aria-label="Tüm ayarlar"
            onClick={() => openSettings()}
          >
            <Settings size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuickSettings;
