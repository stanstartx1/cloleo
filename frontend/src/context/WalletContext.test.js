import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { WalletProvider, useWallet } from './WalletContext';

jest.mock('./AuthContext', () => ({ useAuth: () => ({ token: 'test-token' }) }));

function Balance() {
  const { account, status, syncWallet } = useWallet();
  return <>
    <span>{account ? account.balance_fcfa : status}</span>
    <button onClick={syncWallet}>Synchroniser</button>
  </>;
}

const response = balance => ({ ok: true, json: async () => ({ balance_fcfa: balance, wallet_id: 'WAL-test' }) });
let container;
let root;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

test('uses the server balance and refreshes after a wallet operation', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(response(1200)).mockResolvedValueOnce(response(900));
  await act(async () => { root.render(<WalletProvider><Balance /></WalletProvider>); });
  expect(container.querySelector('span').textContent).toBe('1200');
  await act(async () => { container.querySelector('button').click(); });
  expect(container.querySelector('span').textContent).toBe('900');
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

test('refreshes on another tab and shows an error when unavailable', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(response(500)).mockResolvedValueOnce({ ok: false });
  await act(async () => { root.render(<WalletProvider><Balance /></WalletProvider>); });
  expect(container.querySelector('span').textContent).toBe('500');
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'cloleo_wallet_updated' }));
  });
  expect(container.querySelector('span').textContent).toBe('error');
});
