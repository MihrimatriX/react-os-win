import React, { useState, useEffect, useRef } from "react";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import {
  Search,
  Clock,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
} from "../Common/FluentIcons";
import { notify } from "../../notifications";
import { usePreferences } from "../../preferences";
import { conditionAt, emojiAt, LOCAL_WEATHER, uvAt } from "../Apps/weatherData";
import "./widgets.css";

const forecastDay = (today: Date, offset: number) => {
  if (offset === 0) return "Bugün";
  const date = new Date(today);
  date.setDate(date.getDate() + offset);
  return date.toLocaleDateString("tr-TR", { weekday: "short" });
};

/** Three rising double beeps at the system volume. */
const playAlarm = (volume: number) => {
  if (volume === 0) return;
  try {
    const ctx = new AudioContext();
    for (let i = 0; i < 6; i++) {
      const at = ctx.currentTime + Math.floor(i / 2) * 0.7 + (i % 2) * 0.18;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime((volume / 100) * 0.2, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.16);
    }
    window.setTimeout(() => void ctx.close(), 2500);
  } catch {
    /* audio unavailable: the banner still shows */
  }
};

/** Clamp an alarm hour/minute field to 0..max as a two-digit string. */
const clampTimePart = (value: string, max: number) =>
  String(Math.min(max, Math.max(0, Math.trunc(Number(value)) || 0))).padStart(
    2,
    "0",
  );

export const WidgetsPanel: React.FC = () => {
  const { isWidgetsOpen, setWidgetsOpen } = useSystem();
  const { openApp } = useWindow();
  const { volume, isOnline } = useSystem();
  const { locationServices } = usePreferences();

  // States for clock & alarm
  const [time, setTime] = useState(new Date());
  const [alarmTime, setAlarmTime] = useState({ hour: "08", minute: "00" });
  const [alarmActive, setAlarmActive] = useState(false);
  const [alarmTriggered, setAlarmTriggered] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // States for finance rates simulation
  const [marketRates, setMarketRates] = useState([
    { name: "BIST 100", value: "10.234,40", change: "+%1,42", up: true },
    { name: "USD/TRY", value: "32,45", change: "-%0,12", up: false },
    { name: "EUR/TRY", value: "35,21", change: "+%0,25", up: true },
    { name: "BTC/USD", value: "67.890,00", change: "+%2,85", up: true },
  ]);

  // Click outside detection reference
  const panelRef = useRef<HTMLDivElement>(null);

  // Keep clock running
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setTime(now);

      // Check alarm trigger
      if (alarmActive && !alarmTriggered) {
        const currentHour = now.getHours().toString().padStart(2, "0");
        const currentMinute = now.getMinutes().toString().padStart(2, "0");
        if (
          currentHour === alarmTime.hour &&
          currentMinute === alarmTime.minute
        ) {
          setAlarmTriggered(true);
          playAlarm(volume);
          notify({
            appName: "Alarm ve saat",
            title: "Alarm",
            body: `Saat ${alarmTime.hour}:${alarmTime.minute}`,
          });
          // The banner lives inside the panel; open it so the alarm is seen.
          setWidgetsOpen(true);
        }
      }
      // Reset trigger if minutes passed
      if (alarmTriggered) {
        const currentHour = now.getHours().toString().padStart(2, "0");
        const currentMinute = now.getMinutes().toString().padStart(2, "0");
        if (
          currentHour !== alarmTime.hour ||
          currentMinute !== alarmTime.minute
        ) {
          setAlarmTriggered(false);
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [alarmActive, alarmTime, alarmTriggered, setWidgetsOpen, volume]);

  // Simulate market fluctuation periodically
  useEffect(() => {
    if (!isOnline) return;
    const marketTimer = setInterval(() => {
      setMarketRates((prev) =>
        prev.map((rate) => {
          const rand = Math.random();
          if (rand > 0.6) {
            const changePercent = (Math.random() * 0.5).toFixed(2);
            const valNum = parseFloat(
              rate.value.replace(/\./g, "").replace(",", "."),
            );
            const isUp = Math.random() > 0.45;
            const delta =
              valNum * (parseFloat(changePercent) / 100) * (isUp ? 1 : -1);
            return {
              ...rate,
              value: (valNum + delta).toLocaleString("tr-TR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }),
              change: `${isUp ? "+" : "-"}%${changePercent.replace(".", ",")}`,
              up: isUp,
            };
          }
          return rate;
        }),
      );
    }, 5000);

    return () => clearInterval(marketTimer);
  }, [isOnline]);

  // Handle click outside to close
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        isWidgetsOpen &&
        panelRef.current &&
        !panelRef.current.contains(e.target as Node)
      ) {
        // Exclude widgets button clicks (handled natively)
        const target = e.target as HTMLElement;
        if (!target.closest(".taskbar-left-widgets")) {
          setWidgetsOpen(false);
        }
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isWidgetsOpen, setWidgetsOpen]);

  if (!isWidgetsOpen) return null;

  return (
    <div
      ref={panelRef}
      className="widgets-panel-container glass"
      role="dialog"
      aria-label="Widget'lar"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="widgets-header">
        <span className="widgets-title">Günün özeti</span>
        <span className="widgets-date">
          {time.toLocaleDateString("tr-TR", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </span>
      </div>

      {/* Widget Grid Layout */}
      <div className="widgets-grid-content">
        {/* Search Bar Widget */}
        <form
          className="widget-card search-widget glass"
          onSubmit={(event) => {
            event.preventDefault();
            const query = searchQuery.trim();
            if (!query) return;
            openApp("edge", {
              url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
            });
            setWidgetsOpen(false);
          }}
        >
          <Search size={16} className="search-widget-icon" />
          <input
            type="search"
            placeholder="Web'de ara..."
            className="search-widget-input"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            aria-label="Web'de ara"
          />
        </form>

        {/* Alarm Alert Toast overlay if active and triggered */}
        {alarmTriggered && (
          <div className="alarm-triggered-banner" role="alert">
            <AlertTriangle size={18} className="alarm-alert-icon" />
            <div className="alarm-banner-text">
              <strong>Alarm çalıyor</strong>
              <span>
                Saat: {alarmTime.hour}:{alarmTime.minute}
              </span>
            </div>
            <button
              className="alarm-stop-btn"
              onClick={() => {
                setAlarmActive(false);
                setAlarmTriggered(false);
              }}
            >
              Durdur
            </button>
          </div>
        )}

        {/* Weather Forecast Widget */}
        {!locationServices ? (
          <div className="widget-card weather-widget glass">
            <div className="weather-main-info">
              <span className="weather-city">Hava Durumu</span>
              <span className="weather-status">
                Konum kapalı olduğu için bulunduğunuz şehir bilinmiyor.
              </span>
            </div>
            <button
              type="button"
              className="weather-location-btn"
              onClick={() => {
                openApp("settings", { tab: "privacy" });
                setWidgetsOpen(false);
              }}
            >
              Konum ayarlarını aç
            </button>
          </div>
        ) : (
        <div className="widget-card weather-widget glass">
          <div className="weather-widget-header">
            <div className="weather-main-info">
              <span className="weather-city">{LOCAL_WEATHER.city}</span>
              <span className="weather-status">
                {conditionAt(LOCAL_WEATHER.condition, time.getHours())}
              </span>
            </div>
            <span className="weather-temp">{LOCAL_WEATHER.temp}°</span>
          </div>

          <div className="weather-widget-details">
            <div className="weather-detail-item">
              <span className="detail-label">Nem</span>
              <span className="detail-val">%{LOCAL_WEATHER.humidity}</span>
            </div>
            <div className="weather-detail-item">
              <span className="detail-label">Rüzgar</span>
              <span className="detail-val">{LOCAL_WEATHER.wind} km/sa</span>
            </div>
            <div className="weather-detail-item">
              <span className="detail-label">UV İndeksi</span>
              <span className="detail-val">{uvAt(LOCAL_WEATHER.uv, time.getHours())}</span>
            </div>
          </div>

          <div className="weather-forecast-list">
            {LOCAL_WEATHER.daily.slice(0, 3).map((day, index) => (
              <div className="forecast-day" key={index}>
                <span>{forecastDay(time, index)}</span>
                <span className="forecast-emoji" aria-hidden="true">
                  {emojiAt(day.emoji, 12)}
                </span>
                <span>{day.high}°</span>
              </div>
            ))}
          </div>
        </div>
        )}

        {/* Alarm and Clock Widget */}
        <div className="widget-card alarm-widget glass">
          <div className="alarm-widget-header">
            <Clock size={18} className="alarm-clock-icon" />
            <span className="alarm-widget-title">Alarm ve saat</span>
          </div>

          <div className="alarm-current-time">
            {time.toLocaleTimeString("tr-TR", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </div>

          <div className="alarm-settings-row">
            <div className="alarm-time-inputs">
              <input
                type="number"
                min="0"
                max="23"
                value={alarmTime.hour}
                onChange={(e) =>
                  setAlarmTime((prev) => ({
                    ...prev,
                    hour: clampTimePart(e.target.value, 23),
                  }))
                }
                className="alarm-input"
                aria-label="Alarm saati"
              />
              <span className="alarm-colon">:</span>
              <input
                type="number"
                min="0"
                max="59"
                value={alarmTime.minute}
                onChange={(e) =>
                  setAlarmTime((prev) => ({
                    ...prev,
                    minute: clampTimePart(e.target.value, 59),
                  }))
                }
                className="alarm-input"
                aria-label="Alarm dakikası"
              />
            </div>

            <label className="alarm-switch-label">
              <input
                type="checkbox"
                checked={alarmActive}
                onChange={(e) => {
                  setAlarmActive(e.target.checked);
                  if (!e.target.checked) setAlarmTriggered(false);
                }}
                className="alarm-toggle-checkbox"
              />
              <span className="alarm-toggle-btn">
                {alarmActive ? "Aktif" : "Kapalı"}
              </span>
            </label>
          </div>
        </div>

        {/* Market Stocks / Exchange Rates Widget */}
        <div className="widget-card finance-widget glass">
          <div className="finance-header">
            <TrendingUp size={16} className="finance-icon" />
            <span className="finance-title">Piyasalar · Demo veriler</span>
          </div>
          <div className="finance-rates-grid">
            {marketRates.map((rate) => (
              <div key={rate.name} className="finance-rate-item">
                <div className="finance-rate-name">{rate.name}</div>
                <div className="finance-rate-values">
                  <span className="rate-value">{rate.value}</span>
                  <span className={`rate-change ${rate.up ? "up" : "down"}`}>
                    {rate.up ? (
                      <TrendingUp size={10} style={{ marginRight: "2px" }} />
                    ) : (
                      <TrendingDown size={10} style={{ marginRight: "2px" }} />
                    )}
                    {rate.change}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* News Feed Widget */}
        <div className="widget-card news-widget glass">
          <div className="news-widget-header">
            <span className="news-title">Günün teknoloji gündemi</span>
          </div>
          <div className="news-articles-list">
            <div className="news-item">
              <span className="news-source">React OS</span>
              <span className="news-headline">
                Pencere hizalama ve görev görünümü masaüstüne eklendi.
              </span>
            </div>
            <div className="news-item">
              <span className="news-source">Windows 11</span>
              <span className="news-headline">
                Geri Dönüşüm Kutusu artık silinen dosyaları saklıyor ve geri
                yüklüyor.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WidgetsPanel;
