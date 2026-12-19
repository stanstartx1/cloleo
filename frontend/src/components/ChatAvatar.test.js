import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ChatAvatar from './ChatAvatar';
import { publishProfilePhoto } from '../utils/profilePhotos';

test('opens a profile photo and updates when the participant changes it', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<ChatAvatar userId="test-participant" name="Awa" photo="https://example.com/first.jpg" />));
  await act(async () => container.querySelector('button').click());
  expect(document.querySelector('[role="dialog"] img').src).toContain('first.jpg');
  await act(async () => document.querySelector('[aria-label="Fermer l’aperçu"]').click());
  await act(async () => publishProfilePhoto('test-participant', 'https://example.com/second.jpg'));
  expect(container.querySelector('img').src).toContain('second.jpg');
  await act(async () => container.querySelector('img').dispatchEvent(new Event('error')));
  expect(container.textContent).toBe('A');
  await act(async () => root.unmount());
  container.remove();
});
