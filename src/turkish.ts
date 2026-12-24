/**
 * Lower-cases for searching so that Turkish and English input both match:
 * "MSI", "msi" and "msı" all fold to "msi", "İnternet" to "internet".
 */
export const foldForSearch = (text: string): string =>
  text.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").normalize("NFC");

/** Every word of the query occurs somewhere in the given texts. */
export const matchesSearch = (query: string, ...texts: (string | undefined)[]): boolean => {
  const haystack = foldForSearch(texts.filter(Boolean).join(" "));
  return foldForSearch(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
};
