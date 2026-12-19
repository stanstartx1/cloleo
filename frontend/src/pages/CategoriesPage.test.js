import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import CategoriesPage from './CategoriesPage';

jest.mock('axios', () => ({ get: jest.fn() }));
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>
}));

test('shows parent categories and expands their subcategories', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  axios.get.mockResolvedValue({ data: [
    { id: 1, slug: 'tech', name: 'Tech' },
    { id: 2, slug: 'audio', name: 'Audio', parent_slug: 'tech' }
  ] });
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(<CategoriesPage />));
  expect(container.querySelector('a[href="/categories/tech"]')).not.toBeNull();
  expect(container.querySelector('a[href="/categories/audio"]')).toBeNull();
  const toggle = container.querySelector('button[aria-expanded]');
  await act(async () => toggle.click());
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(container.querySelector('a[href="/categories/audio"]')).not.toBeNull();
  await act(async () => root.unmount());
});

test('retries a failed category request', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  axios.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: [] });
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(<CategoriesPage />));
  expect(container.querySelector('[role="alert"]')).not.toBeNull();
  await act(async () => container.querySelector('button').click());
  expect(container.textContent).toContain('Aucune catégorie disponible');
  await act(async () => root.unmount());
});
