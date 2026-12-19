import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RouteScrollManager from './RouteScrollManager';
import { TestRouter, useTestNavigate } from 'react-router-dom';

jest.mock('react-router-dom', () => {
  const React = require('react');
  const Context = React.createContext(null);
  function TestRouter({ children }) {
    const [route, setRoute] = React.useState({ location: { key: 'home', pathname: '/', search: '', hash: '' }, type: 'POP' });
    return React.createElement(Context.Provider, { value: { ...route, navigate: setRoute } }, children);
  }
  return {
    TestRouter,
    useLocation: () => React.useContext(Context).location,
    useNavigationType: () => React.useContext(Context).type,
    useTestNavigate: () => React.useContext(Context).navigate
  };
});

function Navigate() {
  const navigate = useTestNavigate();
  const categories = { key: 'categories', pathname: '/categories', search: '', hash: '' };
  const home = { key: 'home', pathname: '/', search: '', hash: '' };
  return <>
    <button onClick={() => navigate({ location: categories, type: 'PUSH' })}>Catégories</button>
    <button onClick={() => navigate({ location: home, type: 'POP' })}>Retour</button>
  </>;
}

test('opens a new page at the top and restores the previous position on back', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const originalScrollTo = window.scrollTo;
  const originalY = Object.getOwnPropertyDescriptor(window, 'scrollY');
  let y = 0;
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
  window.scrollTo = jest.fn(({ top }) => { y = top; });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<TestRouter><RouteScrollManager /><Navigate /></TestRouter>));
  y = 840;
  window.dispatchEvent(new Event('scroll'));
  await act(async () => container.querySelectorAll('button')[0].click());
  expect(window.scrollTo).toHaveBeenLastCalledWith({ left: 0, top: 0, behavior: 'instant' });
  await act(async () => container.querySelectorAll('button')[1].click());
  await act(async () => new Promise(resolve => window.requestAnimationFrame(resolve)));
  expect(window.scrollTo).toHaveBeenLastCalledWith({ left: 0, top: 840, behavior: 'instant' });
  await act(async () => root.unmount());
  container.remove();
  window.scrollTo = originalScrollTo;
  if (originalY) Object.defineProperty(window, 'scrollY', originalY);
  else delete window.scrollY;
});
