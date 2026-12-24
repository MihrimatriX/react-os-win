import { describe, expect, it } from "vitest";
import { buildPreview } from "./vscodePreview";

describe("buildPreview", () => {
  it("reports script errors from a separate, earlier script", () => {
    const doc = buildPreview("app.js", "const a = ;");
    const scripts = [...doc.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
    expect(scripts).toHaveLength(2);
    expect(scripts[0]).toContain('addEventListener("error"');
    expect(() => new Function(scripts[0])).not.toThrow();
    expect(scripts[1].trim()).toBe("const a = ;");
  });

  it("starts the user's code on line 1, so error lines match the editor", () => {
    const doc = buildPreview("app.js", "satir1();\nsatir2();");
    expect(doc.split("\n")[0]).toContain("satir1();");
    expect(doc.split("\n")[1]).toBe("satir2();");
  });

  it("keeps code that mentions tags inside its own element", () => {
    expect(buildPreview("a.js", 'log("</script><b>")').match(/<\/script>/g)).toHaveLength(2);
    expect(buildPreview("a.css", "a{content:'</style>'}").match(/<\/style>/g)).toHaveLength(1);
    expect(buildPreview("a.txt", "<b>&</b>")).toContain("<pre>&lt;b&gt;&amp;&lt;/b&gt;</pre>");
  });

  it("shows HTML files as they are", () => {
    expect(buildPreview("SAYFA.HTM", "<p>a</p>")).toBe("<p>a</p>");
  });
});
