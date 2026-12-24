import { describe, expect, it } from "vitest";
import {
  CITIES,
  conditionAt,
  dayLabel,
  emojiAt,
  findCity,
  hourlyForecast,
} from "./weatherData";

describe("findCity", () => {
  it("ignores Turkish and English letter case", () => {
    for (const query of ["İZMİR", "izmir", "IZMIR", " İzmir "]) {
      expect(findCity(query)?.city).toBe("İzmir");
    }
    expect(findCity("BERLİN")?.city).toBe("Berlin");
    expect(findCity("BERLIN")?.city).toBe("Berlin");
    expect(findCity("London")?.city).toBe("Londra");
    expect(findCity("new")?.city).toBe("New York");
  });

  it("finds nothing for unknown or empty input", () => {
    expect(findCity("Paris")).toBeUndefined();
    expect(findCity("  ")).toBeUndefined();
  });
});

describe("forecast labels", () => {
  it("starts now and wraps past midnight", () => {
    const hours = hourlyForecast(CITIES[0], new Date(2026, 11, 24, 21, 40));
    expect(hours.map((h) => h.time)).toEqual(["Şimdi", "23:00", "01:00", "03:00", "05:00"]);
    expect(hours[0].temp).toBe(CITIES[0].temp);
    expect(hours.some((h) => h.emoji === "☀️")).toBe(false);
  });

  it("matches the sky to the time of day", () => {
    expect(emojiAt("☀️", 23)).toBe("🌙");
    expect(emojiAt("🌙", 10)).toBe("☀️");
    expect(emojiAt("🌧️", 23)).toBe("🌧️");
    expect(conditionAt("Güneşli", 2)).toBe("Açık");
    expect(conditionAt("Parçalı Bulutlu", 2)).toBe("Parçalı Bulutlu");
  });

  it("names the real weekdays", () => {
    const thursday = new Date(2026, 11, 24);
    expect([0, 1, 2].map((d) => dayLabel(thursday, d))).toEqual(["Bugün", "Cuma", "Cumartesi"]);
  });
});
