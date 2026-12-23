import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import AdminSupportInbox from './AdminSupportInbox';

test('filters support conversations and forms without duplicating rows', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => root.render(<AdminSupportInbox conversations={[
    { id: 'c1', customer_name: 'Marie', last_message: 'Bonjour', unread_seller: 1 }
  ]} supportRequests={[
    { _id: 'r1', name: 'Paul', subject: 'Commande', message: 'Bonjour', email: 'paul@example.com' }
  ]} onOpenConversation={() => {}} />));
  expect(container.querySelectorAll('article')).toHaveLength(2);
  const unread = [...container.querySelectorAll('button')].find(button => button.textContent === 'Non lus');
  act(() => Simulate.click(unread));
  expect(container.querySelectorAll('article')).toHaveLength(1);
  expect(container.textContent).toContain('Marie');
  const forms = [...container.querySelectorAll('button')].find(button => button.textContent === 'Formulaires');
  act(() => Simulate.click(forms));
  expect(container.textContent).toContain('Paul');
  act(() => root.unmount());
  delete global.IS_REACT_ACT_ENVIRONMENT;
});
