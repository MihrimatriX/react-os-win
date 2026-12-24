import { describe, expect, it } from "vitest";
import {
  formatNetRate,
  formatNumber,
  formatPercent,
  formatUptime,
  processId,
} from "./taskmgrFormat";

describe("taskmgrFormat", () => {
  it("writes numbers and percentages the Turkish way", () => {
    expect(formatNumber(42.5)).toBe("42,5");
    expect(formatPercent(6)).toBe("%6");
    expect(formatPercent(1.44, 1)).toBe("%1,4");
  });

  it("picks one network unit scale for apps and totals", () => {
    expect(formatNetRate(0)).toBe("0 Kbps");
    expect(formatNetRate(999)).toBe("999 Kbps");
    expect(formatNetRate(1300)).toBe("1,3 Mbps");
  });

  it("formats the uptime as days:hours:minutes:seconds", () => {
    expect(formatUptime(324_000)).toBe("0:00:05:24");
    expect(formatUptime(90_061_000)).toBe("1:01:01:01");
  });

  it("gives a window the same process id every time", () => {
    expect(processId("win-1")).toBe(processId("win-1"));
    expect(processId("win-1")).not.toBe(processId("win-2"));
  });
});
