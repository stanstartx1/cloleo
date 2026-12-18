import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Copy, RefreshCw, Send, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';
import { useSearchParams } from 'react-router-dom';
import { API_URL } from '../config/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { toast } from 'sonner';

const money = amount => `${Number(amount || 0).toLocaleString('fr-FR')} FCFA`;
const newId = () => crypto.randomUUID();
const labels = {
  completed: 'Terminé', pending: 'En attente', creating: 'En cours',
  created: 'En cours', debited: 'En cours', unconfirmed: 'À vérifier',
  failed: 'Échoué', cancelled: 'Annulé', expired: 'Expiré'
};

export default function WalletPage() {
  const { token } = useAuth();
  const { account, status: walletStatus, refreshWallet, syncWallet } = useWallet();
  const [searchParams] = useSearchParams();
  const historyRef = useRef(null);
  const [operations, setOperations] = useState([]);
  const [tab, setTab] = useState(() => searchParams.get('tab') === 'transfer' ? 'transfer' : 'deposit');
  const [amount, setAmount] = useState('');
  const [recipient, setRecipient] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);
  const returnSession = useRef(new URLSearchParams(window.location.search).get('wallet_session'));

  const api = useCallback(async (path, body) => {
    const response = await fetch(`${API_URL}/wallet${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Une erreur est survenue.');
    return data;
  }, [token]);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [, history] = await Promise.all([refreshWallet(), api('/operations')]);
      setOperations(history);
    } catch (e) { setError(e.message); }
  }, [api, token, refreshWallet]);

  useEffect(() => {
    const requested = searchParams.get('tab');
    if (requested === 'transfer' || requested === 'deposit') {
      setTab(requested);
      setPreview(null);
      setAmount('');
    }
    if (requested === 'history') historyRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [searchParams]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!token || !returnSession.current) return;
    let cancelled = false;
    let timer;
    let attempts = 0;
    const check = async () => {
      try {
        const result = await api(`/deposits/${encodeURIComponent(returnSession.current)}`);
        if (cancelled) return;
        await refresh();
        if (result.status === 'completed' || ['failed', 'cancelled', 'expired'].includes(result.status)) {
          if (result.status === 'completed') syncWallet();
          toast(result.status === 'completed' ? 'Dépôt confirmé' : 'Dépôt non abouti');
          returnSession.current = null;
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }
        if (++attempts < 10) timer = window.setTimeout(check, 3000);
        else toast.info('Dépôt en attente de confirmation. Consultez votre historique.');
      } catch (e) { if (!cancelled) setError(e.message); }
    };
    check();
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [api, refresh, syncWallet, token]);

  const validAmount = () => {
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 100 || value > 1000000) {
      setError('Saisissez un montant entier entre 100 et 1 000 000 FCFA.');
      return null;
    }
    return value;
  };
  const requestId = payload => {
    const signature = JSON.stringify(payload);
    if (!request.current || request.current.signature !== signature) {
      request.current = { signature, id: newId() };
    }
    return request.current.id;
  };
  const deposit = async e => {
    e.preventDefault();
    const value = validAmount();
    if (!value || busy) return;
    setBusy(true); setError('');
    try {
      const payload = { amount_fcfa: value, origin_url: window.location.origin };
      const result = await api('/deposits', { ...payload, request_id: requestId(payload) });
      window.location.assign(result.checkout_url);
    } catch (err) { await refresh(); setError(err.message); }
    finally { setBusy(false); }
  };
  const prepareTransfer = async e => {
    e.preventDefault();
    const value = validAmount();
    if (!value || busy) return;
    setBusy(true); setError('');
    try { setPreview(await api('/recipient', { recipient_wallet_id: recipient.trim() })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const transfer = async () => {
    const value = validAmount();
    if (!value || !preview || busy) return;
    setBusy(true); setError('');
    try {
      const payload = { amount_fcfa: value, recipient_wallet_id: preview.wallet_id };
      const result = await api('/transfers', { ...payload, request_id: requestId(payload) });
      toast(result.status === 'completed' ? 'Transfert effectué' : 'Transfert en cours');
      syncWallet();
      request.current = null; setPreview(null); setAmount(''); setRecipient('');
      await refresh();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const changeTab = next => {
    setTab(next); setAmount(''); setPreview(null); setError(''); request.current = null;
  };
  const checkDeposit = async id => {
    setBusy(true); setError('');
    try {
      const result = await api(`/deposits/${encodeURIComponent(id)}`);
      if (result.status === 'completed') await syncWallet();
      await refresh();
      if (result.status === 'pending' && result.checkout_url) {
        if (window.confirm('Ce dépôt est en attente. Reprendre le paiement sur SasPay ?')) {
          window.location.assign(result.checkout_url);
        }
      } else {
        toast(labels[result.status] || 'État actualisé');
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(account.wallet_id); toast.success('Identifiant copié'); }
    catch { toast.error('Copie indisponible'); }
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 pb-24 md:px-6">
      <h1 className="mb-5 text-2xl font-bold text-slate-900 md:text-3xl">Mon wallet</h1>
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 p-5 text-white shadow-md md:p-7">
        <div className="flex items-center gap-2 text-sm text-slate-200"><Wallet size={19} /> Solde disponible</div>
        <p className="my-3 text-3xl font-bold md:text-4xl">{account ? money(account.balance_fcfa) : walletStatus === 'error' ? 'Solde indisponible' : '…'}</p>
        {account && <div className="flex items-center gap-2 text-xs text-slate-200">
          <span className="min-w-0 break-all">ID wallet · {account.wallet_id}</span>
          <button type="button" aria-label="Copier l’identifiant" onClick={copy} className="shrink-0 rounded p-2"><Copy size={16} /></button>
        </div>}
      </section>
      <div className="my-5 grid grid-cols-2 gap-3">
        <Button onClick={() => changeTab('deposit')} variant={tab === 'deposit' ? 'default' : 'outline'}><ArrowDownLeft size={18} className="mr-2" /> Déposer</Button>
        <Button onClick={() => changeTab('transfer')} variant={tab === 'transfer' ? 'default' : 'outline'}><Send size={18} className="mr-2" /> Transférer</Button>
      </div>
      {error && <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
        <p>{error}</p>
        <button type="button" onClick={() => { if (window.confirm('Vérifiez votre historique avant de créer une nouvelle demande. Continuer ?')) { request.current = null; setError(''); } }} className="mt-1 underline">Nouvelle demande</button>
      </div>}
      <section className="rounded-2xl border bg-white p-4 shadow-sm md:p-6">
        <h2 className="mb-2 text-lg font-semibold">{tab === 'deposit' ? 'Recharger le wallet' : 'Transfert entre wallets'}</h2>
        <p className="mb-4 text-sm text-slate-600">{tab === 'deposit'
          ? 'Payez avec Mobile Money sur SasPay. Le solde est crédité après confirmation. Des frais peuvent être ajoutés par SasPay.'
          : 'Saisissez l’identifiant du wallet ou le numéro de téléphone du destinataire.'}</p>
        {tab === 'transfer' && preview ? (
          <div className="space-y-3">
            <p>Destinataire · <strong>{preview.name || preview.wallet_id}</strong></p>
            <p>Montant · <strong>{money(amount)}</strong></p>
            <p className="break-all text-xs text-slate-500">{preview.wallet_id}</p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={transfer}>Confirmer le transfert</Button>
              <Button variant="outline" disabled={busy} onClick={() => setPreview(null)}>Modifier</Button>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={tab === 'deposit' ? deposit : prepareTransfer}>
            {tab === 'transfer' && <label className="block text-sm font-medium">Destinataire
              <Input required value={recipient} onChange={e => setRecipient(e.target.value)} placeholder="WAL-… ou téléphone" className="mt-1" />
            </label>}
            <label className="block text-sm font-medium">Montant en FCFA
              <Input required type="number" min="100" max="1000000" step="1" value={amount}
                onChange={e => setAmount(e.target.value)} placeholder="Ex. 5 000" className="mt-1" />
            </label>
            <Button className="w-full" disabled={busy || !account} type="submit">
              {busy ? 'Patientez…' : tab === 'deposit' ? 'Continuer vers SasPay' : 'Vérifier le destinataire'}
            </Button>
          </form>
        )}
      </section>
      <section ref={historyRef} className="mt-6 scroll-mt-24 rounded-2xl border bg-white p-4 md:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Historique</h2>
          <button type="button" onClick={refresh} aria-label="Actualiser" className="rounded p-2 text-slate-600"><RefreshCw size={18} /></button>
        </div>
        {!operations.length && <p className="text-sm text-slate-500">Aucune opération pour le moment.</p>}
        <ul className="divide-y">
          {operations.map(op => <li key={op.id} className="flex items-center gap-3 py-3">
            <span className={`rounded-full p-2 ${op.direction === 'in' ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700'}`}>
              {op.direction === 'in' ? <ArrowDownLeft size={19} /> : <ArrowUpRight size={19} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{op.type === 'deposit' ? 'Dépôt SasPay' : op.direction === 'in' ? 'Transfert reçu' : 'Transfert envoyé'}</p>
              <p className="text-xs text-slate-500">{new Date(op.created_at).toLocaleString('fr-FR')} · {labels[op.status] || op.status}</p>
              {op.counterparty && <p className="truncate text-xs text-slate-500">{op.counterparty}</p>}
              {op.type === 'deposit' && op.status === 'pending' &&
                <button type="button" disabled={busy} onClick={() => checkDeposit(op.id)} className="text-xs font-medium text-orange-700 underline">Vérifier le dépôt</button>}
            </div>
            <span className="text-right text-sm font-semibold">{op.status === 'completed' ? (op.direction === 'in' ? '+' : '−') : ''}{money(op.amount_fcfa)}</span>
          </li>)}
        </ul>
      </section>
    </main>
  );
}
