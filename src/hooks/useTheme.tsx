import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Theme = "light" | "dark";

type Ctx = {
  theme: Theme;
  /** `true` until the user has explicitly picked a theme at least once. */
  needsChoice: boolean;
  setTheme: (t: Theme) => void;
  toggle: () => void;
};

const STORAGE_KEY = "qblink-theme";
const ThemeContext = createContext<Ctx | null>(null);

const readStored = (): Theme | null => {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
};

const applyThemeClass = (t: Theme) => {
  const root = document.documentElement;
  root.classList.toggle("dark", t === "dark");
  root.style.colorScheme = t;
};

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme] = useState<Theme>("dark");
  const needsChoice = false;

  useEffect(() => {
    applyThemeClass("dark");
    try {
      window.localStorage.setItem(STORAGE_KEY, "dark");
    } catch {
      /* ignore */
    }
  }, []);

  const setTheme = useCallback((_t: Theme) => {
    applyThemeClass("dark");
  }, []);

  const toggle = useCallback(() => {
    applyThemeClass("dark");
  }, []);

  const value = useMemo(
    () => ({ theme, needsChoice, setTheme, toggle }),
    [theme, needsChoice, setTheme, toggle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): Ctx => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
};

export const useOptionalTheme = (): Ctx | null => useContext(ThemeContext);