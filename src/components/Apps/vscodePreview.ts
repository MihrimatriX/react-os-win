const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const page = (head: string, body: string) =>
  `<!doctype html><html lang="tr"><head><meta charset="utf-8">${head}</head><body>${body}`;

const CONSOLE_STYLE =
  "<style>body{margin:12px;font:13px/1.5 Consolas,monospace;color:#1c1c1c;background:#fff}" +
  "#console div{white-space:pre-wrap;overflow-wrap:anywhere}" +
  "#console .error{color:#c42b1c}#console .warn{color:#8a5a00}#console .note{color:#5d5d5d}</style>";

/**
 * Shows console output and errors on the page. It is a script of its own, so it
 * still runs when the user's code cannot even be parsed.
 */
const CONSOLE_SCRIPT = `(() => {
  const box = document.getElementById("console");
  const format = (value) => {
    if (typeof value === "string") return value;
    if (value instanceof Error) return String(value);
    try { return JSON.stringify(value) ?? String(value); } catch { return String(value); }
  };
  const show = (kind, text) => {
    const line = document.createElement("div");
    line.className = kind;
    line.textContent = text;
    box.append(line);
  };
  for (const kind of ["log", "info", "warn", "error"]) {
    const native = console[kind];
    console[kind] = (...values) => { show(kind, values.map(format).join(" ")); native(...values); };
  }
  addEventListener("error", (event) =>
    show("error", "Hata (satır " + event.lineno + "): " + event.message.replace(/^Uncaught /, "")));
  addEventListener("unhandledrejection", (event) => show("error", "Hata: " + format(event.reason)));
  addEventListener("load", () => {
    if (!box.childElementCount) show("note", "Kod çalıştı, konsola bir şey yazılmadı.");
  });
})()`;

/** The document the preview frame shows for a file. */
export const buildPreview = (fileName: string, content: string): string => {
  if (/\.html?$/i.test(fileName)) return content;
  if (/\.css$/i.test(fileName)) {
    return page(
      `<style>${content.replace(/<\/style/gi, "<\\/style")}</style>`,
      "<h1>Başlık</h1><p>Örnek bir paragraf ve <a href='#'>bağlantı</a>.</p>" +
        "<button>Düğme</button><ul><li>Birinci öğe</li><li>İkinci öğe</li></ul></body></html>",
    );
  }
  if (/\.js$/i.test(fileName)) {
    // Everything before the user's code stays on one line, so the line numbers
    // in error messages match the editor.
    const intro = `<div id="console"></div><script>${CONSOLE_SCRIPT}</script>`;
    const code = content.replace(/<\/script/gi, "<\\/script");
    return `${page(CONSOLE_STYLE, intro).replace(/\n\s*/g, " ")}<script>${code}\n</script></body></html>`;
  }
  return page(
    "<style>pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 'Segoe UI',sans-serif}</style>",
    `<pre>${escapeHtml(content)}</pre></body></html>`,
  );
};
