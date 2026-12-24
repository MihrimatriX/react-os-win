/**
 * "Windows 11 OS" is a bookmark to this very site, so it can run inside its own
 * browser app. Both copies would then save over each other's files and
 * settings; the inner one keeps its data in memory instead.
 */
const runsInsideItself = (): boolean => {
  try {
    return (
      window.parent !== window &&
      window.parent.location.origin + window.parent.location.pathname ===
        window.location.origin + window.location.pathname
    );
  } catch {
    // Another site embeds this one: storage is not shared.
    return false;
  }
};

const memoryStorage = (): Storage => {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  };
};

if (runsInsideItself()) {
  Object.defineProperty(window, "localStorage", { value: memoryStorage() });
}
