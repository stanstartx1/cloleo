import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AccountOverview from './AccountOverview';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children }) => <a href={to}>{children}</a>
}));

test.each([
  ['customer', 'Acheteur', '/favoris'],
  ['vendor', 'Vendeur', '/vendeur'],
  ['dropshipper', 'Revendeur', '/revendeur'],
  ['revendeur', 'Revendeur', '/revendeur'],
  ['enterprise', 'Entreprise', '/enterprise'],
  ['driver', 'Livreur', '/livreur/home'],
  ['admin', 'Administrateur', '/admin']
])('shows the account actions for %s', async (role, label, path) => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  const root = createRoot(container);
  const onPhoto = jest.fn();
  const onEdit = jest.fn();
  await act(async () => root.render(<AccountOverview user={{ name: 'Awa', role }} onPhoto={onPhoto} onEdit={onEdit} />));
  expect(container.textContent).toContain(label);
  expect(container.querySelector(`a[href="${path}"]`)).toBeTruthy();
  expect(container.querySelector('a[href="/wallet"]')).toBeTruthy();
  const buttons = [...container.querySelectorAll('button')];
  await act(async () => buttons.find(button => button.textContent.includes('Changer la photo')).click());
  await act(async () => buttons.find(button => button.textContent.includes('Modifier mon profil')).click());
  expect(onPhoto).toHaveBeenCalled();
  expect(onEdit).toHaveBeenCalled();
  await act(async () => root.unmount());
});
