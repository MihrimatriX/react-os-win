import React, { useEffect, useState } from "react";
import { useWindow } from "../../context/WindowContext";
import { usePreferences } from "../../preferences";
import { Search, Wind, Droplets, Sun, Eye, Location } from "../Common/FluentIcons";
import {
  CITIES,
  conditionAt,
  dayLabel,
  emojiAt,
  findCity,
  hourlyForecast,
  LOCAL_WEATHER,
  uvAt,
  type CityWeather,
} from "./weatherData";
import "./weather.css";

const CityButtons: React.FC<{ onSelect: (city: CityWeather) => void }> = ({ onSelect }) => (
  <div className="weather-cities">
    {CITIES.map((item) => (
      <button key={item.city} type="button" onClick={() => onSelect(item)}>
        {item.city}
      </button>
    ))}
  </div>
);

const CityForecast: React.FC<{ weather: CityWeather; now: Date }> = ({ weather, now }) => {
  const hour = now.getHours();
  const details = [
    { Icon: Wind, label: "Rüzgar", value: `${weather.wind} km/sa` },
    { Icon: Droplets, label: "Nem", value: `%${weather.humidity}` },
    { Icon: Sun, label: "UV İndeksi", value: uvAt(weather.uv, hour) },
    { Icon: Eye, label: "Görüş Mesafesi", value: `${weather.visibility} km` },
  ];

  return (
    <div className="weather-main-panel">
      <section className="weather-current" aria-label={`${weather.city} için hava durumu`}>
        <div className="weather-current-header">
          <h2>
            <Location size={16} />
            {weather.city}
          </h2>
          <span>Şu anda</span>
        </div>

        <div className="weather-current-row">
          <span className="weather-current-emoji" aria-hidden="true">
            {emojiAt(weather.emoji, hour)}
          </span>
          <div>
            <div className="weather-current-temp">{weather.temp}°C</div>
            <div>{conditionAt(weather.condition, hour)}</div>
          </div>
        </div>

        <dl className="weather-details">
          {details.map(({ Icon, label, value }) => (
            <div key={label} className="weather-detail-card">
              <Icon size={16} />
              <div>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      <div className="weather-forecasts">
        <section className="weather-panel" aria-labelledby="weather-hourly-title">
          <h3 id="weather-hourly-title">Saatlik Tahmin</h3>
          <ul className="weather-hourly">
            {hourlyForecast(weather, now).map((entry) => (
              <li key={entry.time}>
                <span className="weather-muted">{entry.time}</span>
                <span className="weather-hourly-emoji" aria-hidden="true">
                  {entry.emoji}
                </span>
                <strong>{entry.temp}°</strong>
              </li>
            ))}
          </ul>
        </section>

        <section className="weather-panel" aria-labelledby="weather-daily-title">
          <h3 id="weather-daily-title">5 Günlük Tahmin</h3>
          <ul className="weather-daily">
            {weather.daily.map((day, index) => (
              <li key={index}>
                <span>{dayLabel(now, index)}</span>
                <span className="weather-daily-emoji" aria-hidden="true">
                  {day.emoji}
                </span>
                <span className="weather-daily-temp">
                  {day.high}° / {day.low}°
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};

export const WeatherApp: React.FC = () => {
  const { openApp } = useWindow();
  const { locationServices } = usePreferences();
  const [chosen, setChosen] = useState<CityWeather | null>(null);
  const weather = chosen ?? (locationServices ? LOCAL_WEATHER : null);
  const [query, setQuery] = useState("");
  const [notFound, setNotFound] = useState("");
  const [now, setNow] = useState(() => new Date());

  // Hours and weekdays follow the clock while the window stays open.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const selectCity = (city: CityWeather) => {
    setChosen(city);
    setNotFound("");
    setQuery("");
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const text = query.trim();
    if (!text) return;
    const match = findCity(text);
    if (match) selectCity(match);
    else setNotFound(text);
  };

  return (
    <div className="weather-container">
      <form className="weather-search-bar" role="search" onSubmit={handleSearch}>
        <div className="weather-search-field">
          <Search size={15} className="weather-search-icon" />
          <input
            type="text"
            placeholder="Şehir arayın (örn. Ankara, Berlin)"
            aria-label="Şehir ara"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setNotFound("");
            }}
          />
        </div>
        <button type="submit" className="weather-search-btn">
          Ara
        </button>
      </form>

      {notFound && (
        <div className="weather-not-found">
          <span role="alert">“{notFound}” bulunamadı. Şu şehirlerden birini seçin:</span>
          {weather && <CityButtons onSelect={selectCity} />}
        </div>
      )}

      {weather ? (
        <CityForecast weather={weather} now={now} />
      ) : (
        <section className="weather-no-location" aria-labelledby="weather-no-location-title">
          <Location size={40} />
          <h2 id="weather-no-location-title">Konum kapalı</h2>
          <p>Bulunduğunuz şehir bilinmiyor. Bir şehir seçin veya konumu açın.</p>
          <CityButtons onSelect={selectCity} />
          <button
            type="button"
            className="weather-search-btn"
            onClick={() => openApp("settings", { tab: "privacy" })}
          >
            Konum ayarlarını aç
          </button>
        </section>
      )}
    </div>
  );
};

export default WeatherApp;
