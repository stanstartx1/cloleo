import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export default function ThemeToggle({ floating = false }) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === 'dark';
  return <button type="button" onClick={toggleTheme}
    className={floating ? 'theme-floating-toggle' : 'theme-menu-toggle'}
    aria-label={dark ? 'Activer le mode clair' : 'Activer le mode sombre'}
    title={dark ? 'Mode clair' : 'Mode sombre'} aria-pressed={dark}>
    {dark ? <Sun size={20} /> : <Moon size={20} />}
    {floating && <span>{dark ? 'Clair' : 'Sombre'}</span>}
  </button>;
}
