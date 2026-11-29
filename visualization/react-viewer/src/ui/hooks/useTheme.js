import { useEffect, useState } from "react";
import { useServices } from "../services.jsx";

// White or black chrome, remembered between visits and applied to the page through data-theme.
export function useTheme() {
  const { themeStore } = useServices();
  const [dark, setDark] = useState(() => themeStore.get() === "dark");
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    themeStore.set(dark ? "dark" : "light");
  }, [dark, themeStore]);
  return { dark, toggle: () => setDark((d) => !d) };
}
