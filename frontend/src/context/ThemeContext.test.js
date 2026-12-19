import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, useTheme } from './ThemeContext';
import ThemeToggle from '../components/ThemeToggle';

function SystemControl() {
  const { setTheme } = useTheme();
  return <button onClick={() => setTheme('system')}>Automatique</button>;
}

test('shares and persists theme, follows system and other tabs', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  let dark = false;
  let listener;
  window.matchMedia = jest.fn(() => ({
    matches: dark,
    addEventListener: (_, callback) => { listener = callback; },
    removeEventListener: jest.fn()
  }));
  localStorage.clear();
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(<ThemeProvider><ThemeToggle /><SystemControl /></ThemeProvider>));
  expect(document.documentElement.dataset.theme).toBe('light');
  await act(async () => container.querySelector('button').click());
  expect(localStorage.getItem('theme')).toBe('dark');
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  await act(async () => { localStorage.setItem('theme', 'light'); window.dispatchEvent(new StorageEvent('storage', { key: 'theme' })); });
  expect(document.documentElement.dataset.theme).toBe('light');
  await act(async () => container.querySelectorAll('button')[1].click());
  expect(localStorage.getItem('theme')).toBeNull();
  await act(async () => { dark = true; listener(); });
  expect(document.documentElement.dataset.theme).toBe('dark');
  await act(async () => root.unmount());
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});
