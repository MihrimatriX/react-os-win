/** 1-based line/column of a caret offset, as Notepad's status bar shows. */
export const caretPosition = (text: string, offset: number) => {
  const before = text.slice(0, offset);
  const lastBreak = before.lastIndexOf("\n");
  return {
    line: before.split("\n").length,
    column: offset - lastBreak,
  };
};

const fold = (value: string, matchCase: boolean) =>
  matchCase ? value : value.toLocaleLowerCase("tr-TR");

/**
 * Next (or previous) occurrence of `query` from `from`, wrapping around the
 * document like Notepad does. Returns null when there is no match at all.
 */
export const findMatch = (
  text: string,
  query: string,
  from: number,
  options: { matchCase?: boolean; backwards?: boolean } = {},
): { start: number; end: number } | null => {
  if (!query) return null;
  const haystack = fold(text, Boolean(options.matchCase));
  const needle = fold(query, Boolean(options.matchCase));
  let index: number;
  if (options.backwards) {
    index = from > 0 ? haystack.lastIndexOf(needle, from - 1) : -1;
    if (index < 0) index = haystack.lastIndexOf(needle);
  } else {
    index = haystack.indexOf(needle, from);
    if (index < 0) index = haystack.indexOf(needle);
  }
  return index < 0 ? null : { start: index, end: index + query.length };
};

/** Whether two strings are the same match for the find box. */
export const isMatch = (text: string, query: string, matchCase: boolean) =>
  fold(text, matchCase) === fold(query, matchCase);

export const replaceAll = (
  text: string,
  query: string,
  replacement: string,
  matchCase: boolean,
): { text: string; count: number } => {
  if (!query) return { text, count: 0 };
  const haystack = fold(text, matchCase);
  const needle = fold(query, matchCase);
  let result = "";
  let from = 0;
  let count = 0;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, from)) {
    result += text.slice(from, at) + replacement;
    from = at + query.length;
    count += 1;
  }
  return { text: result + text.slice(from), count };
};
