import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { API_URL } from '../config/api';

const WalletContext = createContext(null);
const UPDATE_KEY = 'cloleo_wallet_updated';

export function WalletProvider({ children }) {
  const { token } = useAuth();
  const [snapshot, setSnapshot] = useState({ token: null, account: null, status: 'idle' });
  const currentToken = useRef(token);
  const pending = useRef(null);
  currentToken.current = token;

  const refreshWallet = useCallback(async () => {
    if (!token) return null;
    if (pending.current?.token === token) return pending.current.promise;
    const promise = (async () => {
      try {
        const response = await fetch(`${API_URL}/wallet`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        });
        if (!response.ok) throw new Error('Portefeuille indisponible');
        const account = await response.json();
        if (!Number.isSafeInteger(account.balance_fcfa)) throw new Error('Solde indisponible');
        if (currentToken.current === token) setSnapshot({ token, account, status: 'ready' });
        return account;
      } catch {
        if (currentToken.current === token) setSnapshot({ token, account: null, status: 'error' });
        return null;
      }
    })();
    pending.current = { token, promise };
    try { return await promise; }
    finally { if (pending.current?.promise === promise) pending.current = null; }
  }, [token]);

  const refreshFresh = useCallback(async () => {
    const previous = pending.current;
    if (previous?.token === token) {
      await previous.promise;
      if (pending.current === previous) pending.current = null;
    }
    return refreshWallet();
  }, [token, refreshWallet]);

  const syncWallet = useCallback(() => {
    // Notify other tabs without storing the balance locally.
    try { localStorage.setItem(UPDATE_KEY, `${Date.now()}-${Math.random()}`); } catch {}
    return refreshFresh();
  }, [refreshFresh]);

  useEffect(() => {
    if (!token) {
      setSnapshot({ token: null, account: null, status: 'idle' });
      return;
    }
    refreshWallet();
    const onVisible = () => { if (document.visibilityState === 'visible') refreshWallet(); };
    const onStorage = event => { if (event.key === UPDATE_KEY) refreshFresh(); };
    const timer = window.setInterval(onVisible, 15000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('storage', onStorage);
    };
  }, [token, refreshWallet, refreshFresh]);

  const active = snapshot.token === token ? snapshot : { account: null, status: token ? 'loading' : 'idle' };
  return <WalletContext.Provider value={{ account: active.account, status: active.status, refreshWallet, syncWallet }}>
    {children}
  </WalletContext.Provider>;
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) throw new Error('WalletProvider manquant');
  return context;
}
