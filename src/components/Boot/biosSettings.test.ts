import { describe, expect, it } from "vitest";
import { SYSTEM_INFO } from "../../systemInfo";
import {
  DEFAULT_BIOS_SETTINGS,
  fanSpeedAt,
  parseBiosSettings,
  ramSpeedMHz,
  sameBiosSettings,
} from "./biosSettings";

describe("BIOS settings", () => {
  it("reads back what was saved", () => {
    const saved = {
      ...DEFAULT_BIOS_SETTINGS,
      axmp: false,
      fastBoot: true,
      bootOrder: ["usb", "ssd", "cd", "net"],
    };
    const read = parseBiosSettings(JSON.stringify(saved));
    expect(read).toEqual(saved);
    expect(sameBiosSettings(read, saved)).toBe(true);
    expect(sameBiosSettings(read, DEFAULT_BIOS_SETTINGS)).toBe(false);
  });

  it("replaces missing and damaged values with the defaults", () => {
    expect(parseBiosSettings(null)).toEqual(DEFAULT_BIOS_SETTINGS);
    expect(parseBiosSettings("{oops")).toEqual(DEFAULT_BIOS_SETTINGS);
    const damaged = {
      fastBoot: true,
      axmp: "yes",
      fanSpeeds: [1, 2, 300, 4],
      bootOrder: ["ssd", "ssd", "usb", "cd"],
      toString: "x",
    };
    expect(parseBiosSettings(JSON.stringify(damaged))).toEqual({
      ...DEFAULT_BIOS_SETTINGS,
      fastBoot: true,
    });
  });

  it("runs the memory at its rated speed only with A-XMP", () => {
    expect(ramSpeedMHz({ ...DEFAULT_BIOS_SETTINGS, axmp: true })).toBe(SYSTEM_INFO.ramSpeed);
    expect(ramSpeedMHz({ ...DEFAULT_BIOS_SETTINGS, axmp: false })).toBe(SYSTEM_INFO.ramJedecSpeed);
  });

  it("follows the fan curve between its points", () => {
    const speeds = [20, 45, 70, 100];
    expect(fanSpeedAt(10, speeds)).toBe(20);
    expect(fanSpeedAt(45, speeds)).toBe(45);
    expect(fanSpeedAt(55, speeds)).toBe(58);
    expect(fanSpeedAt(99, speeds)).toBe(100);
  });
});
