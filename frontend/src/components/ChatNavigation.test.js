import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Link, TestRouter } from 'react-router-dom';
import { ChatProvider, useChat } from './FloatingChat';

jest.mock('react-router-dom', () => {
  const React = require('react');
  const Context = React.createContext(null);
  function TestRouter({ children }) {
    const [key, setKey] = React.useState('initial');
    return React.createElement(Context.Provider, { value: { key, navigate: setKey } }, children);
  }
  function Link({ to, children }) {
    const { navigate } = React.useContext(Context);
    return React.createElement('a', { href: to, onClick: event => { event.preventDefault(); navigate(to); } }, children);
  }
  return { TestRouter, Link, useLocation: () => React.useContext(Context), useNavigate: () => React.useContext(Context).navigate };
});

jest.mock('./ui/button', () => ({ Button: () => null }));
jest.mock('./ui/input', () => ({ Input: () => null }));
jest.mock('./ChatMessageDeleteButton', () => () => null);

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ token: null, user: null })
}));

function Controls() {
  const { isOpen, openChat } = useChat();
  return <>
    <button onClick={openChat}>Ouvrir</button>
    <Link to="/panier">Panier</Link>
    <output>{isOpen ? 'ouverte' : 'fermée'}</output>
  </>;
}

test('closes the floating chat and releases mobile scroll on navigation', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const originalMatchMedia = window.matchMedia;
  const originalScrollTo = window.scrollTo;
  window.matchMedia = () => ({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() });
  window.scrollTo = jest.fn();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<TestRouter><ChatProvider><Controls /></ChatProvider></TestRouter>));
  await act(async () => container.querySelector('button').click());
  expect(container.querySelector('output').textContent).toBe('ouverte');
  expect(document.body.style.position).toBe('fixed');
  await act(async () => container.querySelector('a').click());
  expect(container.querySelector('output').textContent).toBe('fermée');
  expect(document.body.style.position).toBe('');
  await act(async () => root.unmount());
  container.remove();
  window.matchMedia = originalMatchMedia;
  window.scrollTo = originalScrollTo;
});
