import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { ConversationList } from './ConversationList';

jest.mock('react-router-dom', () => ({ Link: () => null }));

test('search matches contacts only', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => root.render(<ConversationList userId="buyer" onSelect={() => {}} conversations={[
    { id: '1', customer_id: 'buyer', seller_id: 'seller', seller_name: 'Marie', product_name: 'Téléphone', last_message: 'Bonjour' }
  ]} />));
  const input = container.querySelector('input');
  expect(input.placeholder).toBe('Rechercher un contact…');
  act(() => { input.value = 'Téléphone'; Simulate.change(input); });
  expect(container.textContent).toContain('Aucune conversation');
  act(() => { input.value = 'Marie'; Simulate.change(input); });
  expect(container.textContent).toContain('Marie');
  act(() => root.unmount());
  delete global.IS_REACT_ACT_ENVIRONMENT;
});
