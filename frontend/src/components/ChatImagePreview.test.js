import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ChatImagePreview from './ChatImagePreview';

test('opens the image viewer, zooms, resets and closes', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<ChatImagePreview src="https://example.com/photo.jpg" />));
  const trigger = container.querySelector('button');
  expect(trigger.getAttribute('aria-label')).toContain('plein écran');
  await act(async () => trigger.click());
  expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  const click = async label => act(async () => document.querySelector(`button[aria-label="${label}"]`).click());
  await click('Agrandir');
  expect(document.querySelector('[role="dialog"]').textContent).toContain('150 %');
  await act(async () => document.querySelector('[data-chat-image-stage]')
    .dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })));
  expect(document.querySelector('[role="dialog"]').textContent).toContain('180 %');
  await click('Réinitialiser le zoom');
  expect(document.querySelector('[role="dialog"]').textContent).toContain('100 %');
  await click('Fermer l’aperçu');
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  await act(async () => root.unmount());
  container.remove();
});

test('omits previews without an image', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(<ChatImagePreview />));
  expect(container.querySelector('button')).toBeNull();
  await act(async () => root.unmount());
});
