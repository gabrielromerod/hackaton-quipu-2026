// ThemeStore in the browser's localStorage. A browser that refuses storage just starts light every time.
const KEY = "quipu-theme";

export function createThemeStore(storage = globalThis.localStorage) {
  return {
    get: () => (storage?.getItem(KEY) === "dark" ? "dark" : "light"),
    set: (theme) => storage?.setItem(KEY, theme),
  };
}
