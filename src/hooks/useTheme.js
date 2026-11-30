import { useState, useEffect, useCallback } from "react";
import { getFromStorage, setInStorage } from "../utils/storage.js";

const THEME_STORAGE_KEY = "theme";

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    return getFromStorage(THEME_STORAGE_KEY, "dark");
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    setInStorage(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prevTheme) => (prevTheme === "dark" ? "light" : "dark"));
  }, []);

  return { theme, toggleTheme, setTheme };
}
