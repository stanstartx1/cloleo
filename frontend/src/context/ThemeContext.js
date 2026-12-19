import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';

const ThemeContext = createContext(null);
const KEY = 'theme';
const validTheme = value => value === 'light' || value === 'dark';
const systemTheme = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
const savedTheme = () => {
  try { const value = window.localStorage.getItem(KEY); return validTheme(value) ? value : null; }
  catch { return null; }
};

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(savedTheme);
  const [system, setSystem] = useState(systemTheme);
  const theme = preference || system;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#111827' : '#ffffff');
  }, [theme]);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSystem = () => setSystem(systemTheme());
    const onStorage = event => {
      if (event.key === KEY || event.key === null) setPreference(savedTheme());
    };
    media?.addEventListener?.('change', onSystem);
    window.addEventListener('storage', onStorage);
    return () => {
      media?.removeEventListener?.('change', onSystem);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setTheme = useCallback(value => {
    if (value !== 'system' && !validTheme(value)) return;
    const next = value === 'system' ? null : value;
    setPreference(next);
    try {
      if (next) window.localStorage.setItem(KEY, next);
      else window.localStorage.removeItem(KEY);
    } catch { /* Preference remains available in this tab. */ }
  }, []);
  const toggleTheme = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme]);
  return <ThemeContext.Provider value={{ theme, preference: preference || 'system', setTheme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
