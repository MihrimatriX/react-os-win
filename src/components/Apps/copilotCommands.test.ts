import { describe, expect, it } from "vitest";
import { parseCommand, pickOther } from "./copilotCommands";

const theme = (text: string) => {
  const command = parseCommand(text);
  return command.type === "theme" ? command.theme : command.type;
};

describe("pickOther", () => {
  it("never repeats the current item", () => {
    for (let i = 0; i < 50; i += 1) expect(pickOther(["a", "b", "c"], "b")).not.toBe("b");
  });
});

describe("parseCommand", () => {
  it("sets the theme that was asked for", () => {
    expect(theme("Karanlık moda geç")).toBe("dark");
    expect(theme("KOYU TEMA")).toBe("dark");
    expect(theme("açık mod")).toBe("light");
    expect(theme("Temayı açık yap")).toBe("light");
    expect(theme("dark mode")).toBe("dark");
    expect(theme("karanlıktan açık temaya geç")).toBe("light");
    expect(theme("karanlık modu aç")).toBe("dark");
    expect(theme("karanlık modu kapat")).toBe("light");
  });

  it("toggles only when no theme is named", () => {
    expect(theme("Temayı değiştir")).toBe("toggle");
  });

  it("does not take other words for a theme", () => {
    expect(theme("açık pencereleri küçült")).toBe("minimize");
    expect(theme("modern sanat")).toBe("help");
  });

  it("finds apps in any letter case", () => {
    expect(parseCommand("HESAP MAKİNESİNİ AÇ")).toEqual({ type: "open", appId: "calculator" });
    expect(parseCommand("Microsoft Store'u aç")).toEqual({ type: "open", appId: "store" });
    expect(parseCommand("TARAYICIYI AÇ")).toEqual({ type: "open", appId: "edge" });
  });

  it("recognises the wallpaper request", () => {
    expect(parseCommand("Duvar kağıdını değiştir")).toEqual({ type: "wallpaper" });
  });
});
