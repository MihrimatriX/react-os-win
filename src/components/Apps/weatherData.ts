import { foldForSearch } from "../../turkish";

export interface CityWeather {
  city: string;
  /** Other spelling people search for */
  alias?: string;
  temp: number;
  condition: string;
  emoji: string;
  humidity: number;
  /** km/sa */
  wind: number;
  uv: string;
  /** km */
  visibility: number;
  /** Now and every two hours after that */
  hourly: { temp: number; emoji: string }[];
  /** Today and the following days */
  daily: { high: number; low: number; emoji: string }[];
}

export const CITIES: CityWeather[] = [
  {
    city: "İstanbul",
    temp: 24,
    condition: "Parçalı Bulutlu",
    emoji: "🌤️",
    humidity: 58,
    wind: 14,
    uv: "Orta",
    visibility: 10,
    hourly: [
      { temp: 24, emoji: "🌤️" },
      { temp: 25, emoji: "☀️" },
      { temp: 23, emoji: "🌤️" },
      { temp: 21, emoji: "☁️" },
      { temp: 19, emoji: "🌙" },
    ],
    daily: [
      { high: 25, low: 18, emoji: "🌤️" },
      { high: 21, low: 16, emoji: "🌧️" },
      { high: 26, low: 19, emoji: "☀️" },
      { high: 27, low: 20, emoji: "☀️" },
      { high: 24, low: 17, emoji: "🌤️" },
    ],
  },
  {
    city: "Ankara",
    temp: 20,
    condition: "Güneşli",
    emoji: "☀️",
    humidity: 40,
    wind: 8,
    uv: "Yüksek",
    visibility: 12,
    hourly: [
      { temp: 20, emoji: "☀️" },
      { temp: 22, emoji: "☀️" },
      { temp: 21, emoji: "☀️" },
      { temp: 17, emoji: "🌤️" },
      { temp: 14, emoji: "🌙" },
    ],
    daily: [
      { high: 22, low: 12, emoji: "☀️" },
      { high: 19, low: 9, emoji: "🌤️" },
      { high: 23, low: 11, emoji: "☀️" },
      { high: 25, low: 13, emoji: "☀️" },
      { high: 22, low: 10, emoji: "🌤️" },
    ],
  },
  {
    city: "İzmir",
    temp: 28,
    condition: "Güneşli",
    emoji: "☀️",
    humidity: 50,
    wind: 18,
    uv: "Çok Yüksek",
    visibility: 14,
    hourly: [
      { temp: 28, emoji: "☀️" },
      { temp: 29, emoji: "☀️" },
      { temp: 28, emoji: "☀️" },
      { temp: 25, emoji: "☀️" },
      { temp: 22, emoji: "🌙" },
    ],
    daily: [
      { high: 30, low: 21, emoji: "☀️" },
      { high: 28, low: 19, emoji: "☀️" },
      { high: 29, low: 20, emoji: "☀️" },
      { high: 31, low: 22, emoji: "☀️" },
      { high: 29, low: 20, emoji: "☀️" },
    ],
  },
  {
    city: "Antalya",
    temp: 32,
    condition: "Sıcak ve Güneşli",
    emoji: "🔥",
    humidity: 65,
    wind: 10,
    uv: "Aşırı",
    visibility: 10,
    hourly: [
      { temp: 32, emoji: "🔥" },
      { temp: 34, emoji: "🔥" },
      { temp: 33, emoji: "🔥" },
      { temp: 29, emoji: "☀️" },
      { temp: 26, emoji: "🌙" },
    ],
    daily: [
      { high: 34, low: 25, emoji: "🔥" },
      { high: 32, low: 24, emoji: "☀️" },
      { high: 33, low: 24, emoji: "☀️" },
      { high: 35, low: 26, emoji: "🔥" },
      { high: 31, low: 23, emoji: "☀️" },
    ],
  },
  {
    city: "Berlin",
    temp: 16,
    condition: "Kuvvetli Yağmur",
    emoji: "🌧️",
    humidity: 85,
    wind: 22,
    uv: "Düşük",
    visibility: 8,
    hourly: [
      { temp: 16, emoji: "🌧️" },
      { temp: 15, emoji: "🌧️" },
      { temp: 14, emoji: "🌧️" },
      { temp: 13, emoji: "☁️" },
      { temp: 12, emoji: "☁️" },
    ],
    daily: [
      { high: 16, low: 11, emoji: "🌧️" },
      { high: 14, low: 10, emoji: "🌧️" },
      { high: 18, low: 12, emoji: "🌤️" },
      { high: 20, low: 14, emoji: "☀️" },
      { high: 17, low: 12, emoji: "☁️" },
    ],
  },
  {
    city: "Londra",
    alias: "london",
    temp: 14,
    condition: "Hafif Çisenti",
    emoji: "🌦️",
    humidity: 90,
    wind: 24,
    uv: "Düşük",
    visibility: 7,
    hourly: [
      { temp: 14, emoji: "🌦️" },
      { temp: 14, emoji: "🌧️" },
      { temp: 13, emoji: "☁️" },
      { temp: 12, emoji: "☁️" },
      { temp: 11, emoji: "☁️" },
    ],
    daily: [
      { high: 15, low: 10, emoji: "🌦️" },
      { high: 13, low: 9, emoji: "🌧️" },
      { high: 15, low: 10, emoji: "☁️" },
      { high: 17, low: 11, emoji: "🌤️" },
      { high: 16, low: 11, emoji: "🌤️" },
    ],
  },
  {
    city: "New York",
    temp: 18,
    condition: "Parçalı Bulutlu",
    emoji: "🌤️",
    humidity: 55,
    wind: 12,
    uv: "Orta",
    visibility: 10,
    hourly: [
      { temp: 18, emoji: "🌤️" },
      { temp: 19, emoji: "🌤️" },
      { temp: 20, emoji: "☀️" },
      { temp: 17, emoji: "🌤️" },
      { temp: 15, emoji: "🌙" },
    ],
    daily: [
      { high: 20, low: 14, emoji: "🌤️" },
      { high: 22, low: 16, emoji: "☀️" },
      { high: 19, low: 13, emoji: "🌧️" },
      { high: 17, low: 11, emoji: "🌤️" },
      { high: 21, low: 15, emoji: "☀️" },
    ],
  },
];

/** The city where this computer is. */
export const LOCAL_WEATHER = CITIES[0];

/** Exact name first, then the first city that starts with the query. */
export const findCity = (query: string): CityWeather | undefined => {
  const wanted = foldForSearch(query.trim());
  if (!wanted) return undefined;
  const names = (item: CityWeather) => [item.city, item.alias ?? ""].map(foldForSearch);
  return (
    CITIES.find((item) => names(item).includes(wanted)) ??
    CITIES.find((item) => names(item).some((name) => name.startsWith(wanted)))
  );
};

export const isNight = (hour: number) => hour < 6 || hour >= 20;

/** The sun never shines at night, nor the moon at noon; clouds and rain stay. */
export const emojiAt = (emoji: string, hour: number): string => {
  if (isNight(hour)) return ["☀️", "🌤️", "🔥"].includes(emoji) ? "🌙" : emoji;
  return emoji === "🌙" ? "☀️" : emoji;
};

export const conditionAt = (condition: string, hour: number): string =>
  isNight(hour) ? condition.replace("Güneşli", "Açık") : condition;

export const uvAt = (uv: string, hour: number): string => (isNight(hour) ? "Düşük" : uv);

export const hourlyForecast = (weather: CityWeather, now: Date) =>
  weather.hourly.map((entry, index) => {
    const hour = (now.getHours() + index * 2) % 24;
    return {
      time: index === 0 ? "Şimdi" : `${String(hour).padStart(2, "0")}:00`,
      temp: entry.temp,
      emoji: emojiAt(entry.emoji, hour),
    };
  });

export const dayLabel = (now: Date, offset: number): string => {
  if (offset === 0) return "Bugün";
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return date.toLocaleDateString("tr-TR", { weekday: "long" });
};
