import { describe, expect, it } from "vitest";
import { caretPosition, findMatch, replaceAll } from "./textSearch";

describe("notepad text helpers", () => {
  it("reports 1-based line and column", () => {
    expect(caretPosition("", 0)).toEqual({ line: 1, column: 1 });
    expect(caretPosition("ab\ncd", 4)).toEqual({ line: 2, column: 2 });
  });

  it("finds forward and wraps around", () => {
    const text = "kedi köpek kedi";
    expect(findMatch(text, "kedi", 1)).toEqual({ start: 11, end: 15 });
    expect(findMatch(text, "kedi", 12)).toEqual({ start: 0, end: 4 });
    expect(findMatch(text, "kuş", 0)).toBeNull();
  });

  it("finds backwards and respects match case", () => {
    const text = "Ali ali ALİ";
    // tr-TR folding: "ALİ" matches "ali".
    expect(findMatch(text, "ali", 11, { backwards: true })).toEqual({ start: 8, end: 11 });
    expect(findMatch(text, "ali", 8, { backwards: true })).toEqual({ start: 4, end: 7 });
    expect(findMatch(text, "Ali", 4, { matchCase: true })).toEqual({ start: 0, end: 3 });
  });

  it("replaces every match literally", () => {
    expect(replaceAll("a.b a.b", "a.b", "$&x", true)).toEqual({ text: "$&x $&x", count: 2 });
    expect(replaceAll("Kedi kedi", "kedi", "kuş", false).text).toBe("kuş kuş");
    expect(replaceAll("aaa", "a", "aa", false)).toEqual({ text: "aaaaaa", count: 3 });
    // Finds what the find box finds: Turkish İ/i and I/ı are pairs.
    expect(replaceAll("İzmir IŞIK", "izmir", "X", false).text).toBe("X IŞIK");
    expect(replaceAll("İzmir IŞIK", "ışık", "Y", false).text).toBe("İzmir Y");
  });
});
