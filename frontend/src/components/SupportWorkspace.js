import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { ArrowLeft, Headphones, Send, ShieldCheck, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ChatAvatar from './ChatAvatar';
import ThemeToggle from './ThemeToggle';
import './SupportWorkspace.css';
import { API_URL } from '../config/api';
import { createChatRealtime } from '../services/chatRealtime';
import { useConversationActivity } from '../hooks/useConversationActivity';

function AdminAvatar({ conversation, message, size = 'h-9 w-9' }) {
  const name = message?.sender_name || conversation?.seller_name || 'Support Cloléo';
  const photo = message ? message.sender_photo : conversation?.seller_avatar;
  const adminId = message?.sender_id || conversation?.seller_id;
  if (photo) {
    return <ChatAvatar userId={adminId} photo={photo} name={name} className={size} />;
  }
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-purple-600 text-white ${size}`} aria-label="Administrateur">
    <ShieldCheck className="h-5 w-5" />
  </span>;
}

function mergeMessages(current, incoming) {
  const byId = new Map(current.map(message => [message.id, message]));
  for (const message of incoming || []) if (message?.id) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
}

export default function SupportWorkspace({ user, token, categories }) {
  const navigate = useNavigate();
  const [category, setCategory] = useState('general');
  const [subject, setSubject] = useState('');
  const [orderId, setOrderId] = useState('');
  const [contextChanged, setContextChanged] = useState(true);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [connected, setConnected] = useState(false);
  const [typing, setTyping] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const workspaceRef = useRef(null);
  const scrollRef = useRef(null);
  const conversationRef = useRef(null);
  const nearBottom = useRef(true);
  const headers = useCallback(() => ({ headers: { Authorization: `Bearer ${token}` } }), [token]);
  const { notifyTyping, stopTyping } = useConversationActivity(conversation?.id, token);

  // Track the visible viewport and the actual navigation height on phones.
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return undefined;
    const nav = document.querySelector('.mobile-bottom-nav');
    const viewport = window.visualViewport;
    const update = () => {
      workspace.style.setProperty('--support-viewport-height', `${viewport?.height || window.innerHeight}px`);
      workspace.style.setProperty('--support-viewport-top', `${viewport?.offsetTop || 0}px`);
      if (nav) workspace.style.setProperty('--support-nav-height', `${nav.getBoundingClientRect().height}px`);
    };
    update();
    const observer = nav && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (nav) observer?.observe(nav);
    window.addEventListener('resize', update);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setConversation(null);
    setMessages([]);
    const open = async () => {
      try {
        const { data: opened } = await axios.post(`${API_URL}/conversations/support`, {}, headers());
        const { data } = await axios.get(`${API_URL}/conversations/${opened.id}`, headers());
        if (!active) return;
        setConversation(data.conversation || opened);
        setMessages(data.messages || []);
        setContextChanged(!data.messages?.length);
      } catch (err) {
        if (active) setError(err.response?.data?.detail || 'Impossible de charger le support. Réessayez.');
      } finally {
        if (active) setLoading(false);
      }
    };
    open();
    return () => { active = false; };
  }, [token, headers, attempt]);

  // Keep the connection stable when profile details are refreshed.
  const conversationId = conversation?.id;
  useEffect(() => {
    if (!conversationId) return undefined;
    return createChatRealtime({
      conversationId, token, onStatusChange: setConnected,
      onReconnect: () => {
        axios.get(`${API_URL}/conversations/${conversationId}`, headers())
          .then(({ data }) => setMessages(current => mergeMessages(current, data.messages))).catch(() => {});
      },
      onEvent: event => {
        if (event.type === 'new_message' && event.message) {
          setMessages(current => mergeMessages(current, [event.message]));
          if (event.message.sender_id !== user?.id) setTyping(false);
        }
        if (event.type === 'typing_status' && event.user_id !== user?.id) setTyping(Boolean(event.is_typing));
        if (event.type === 'message_deleted') setMessages(current => current.filter(m => m.id !== event.message_id));
      }
    });
  }, [conversationId, token, user?.id, headers]);

  useEffect(() => {
    if (!conversationId || connected) return undefined;
    let pending = false;
    let active = true;
    const poll = async () => {
      if (pending) return;
      pending = true;
      try {
        const { data } = await axios.get(`${API_URL}/conversations/${conversationId}`, headers());
        if (active) setMessages(current => mergeMessages(current, data.messages));
      } catch (_) { /* Retry on the next interval. */ }
      finally { pending = false; }
    };
    const timer = window.setInterval(poll, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [conversationId, connected, headers]);

  useEffect(() => {
    if (scrollRef.current && nearBottom.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading]);

  useEffect(() => {
    if (!typing) return undefined;
    const timer = window.setTimeout(() => setTyping(false), 10000);
    return () => window.clearTimeout(timer);
  }, [typing]);

  const selectCategory = value => {
    setCategory(value);
    setContextChanged(true);
    if (value !== 'order' && value !== 'delivery') setOrderId('');
  };

  const send = async event => {
    event.preventDefault();
    if (!draft.trim() || !conversationId || sending) return;
    const label = categories.find(item => item.id === category)?.label || 'Question générale';
    const context = [`Catégorie : ${label}`, subject.trim() && `Sujet : ${subject.trim()}`,
      orderId.trim() && `Commande : ${orderId.trim()}`].filter(Boolean).join('\n');
    const content = contextChanged ? `${context}\n\n${draft.trim()}` : draft.trim();
    setSending(true);
    setError('');
    stopTyping();
    try {
      const { data } = await axios.post(`${API_URL}/conversations/${conversationId}/messages`, { content }, headers());
      nearBottom.current = true;
      setMessages(current => mergeMessages(current, [data]));
      setDraft('');
      setContextChanged(false);
    } catch (err) {
      setError(err.response?.data?.detail || 'Votre message n’a pas été envoyé. Réessayez.');
    } finally { setSending(false); }
  };

  return <div ref={workspaceRef} className="support-workspace min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-orange-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
    <header className="sticky top-0 z-40 border-b bg-card shadow-sm">
      <div className="support-header mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour" className="rounded-lg p-2 hover:bg-muted"><ArrowLeft size={20} /></button>
        <Headphones className="text-purple-600" />
        <div className="min-w-0 flex-1"><h1 className="text-xl font-bold">Support Cloléo</h1><p className="text-xs text-muted-foreground">Nous sommes là pour vous aider</p></div>
        <ThemeToggle />
      </div>
    </header>
    <main className="support-main mx-auto max-w-6xl px-3 py-5 sm:px-4">
      <div className="support-intro mb-5 text-center">
        <h2 className="text-2xl font-bold sm:text-3xl">Comment pouvons-nous vous aider ?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Choisissez une catégorie et échangez avec l’équipe de support ici.</p>
      </div>
      <div className="support-layout grid items-start gap-4 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2fr)]">
        <section className="support-categories rounded-2xl border bg-card p-4 shadow-sm">
          <button type="button" aria-expanded={categoriesOpen} onClick={() => setCategoriesOpen(open => !open)}
            className="support-category-toggle">
            <span>Catégories d’aide <small>{categories.find(item => item.id === category)?.label}</small></span>
            <span aria-hidden="true">{categoriesOpen ? '−' : '+'}</span>
          </button>
          <h3 className="support-category-title mb-3 font-bold">Catégories d’aide</h3>
          <div className={`support-category-content ${categoriesOpen ? 'is-open' : ''}`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
            {categories.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => selectCategory(id)}
              aria-pressed={category === id}
              className={`flex min-h-16 flex-col items-start gap-1 rounded-xl border p-2.5 text-left text-xs font-medium ${category === id ? 'border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-300' : 'hover:border-purple-400'}`}>
              <Icon size={19} />{label}
            </button>)}
          </div>
          <div className="mt-4 space-y-3">
            <label className="block text-sm font-medium">Sujet (facultatif)
              <input value={subject} onChange={e => { setSubject(e.target.value); setContextChanged(true); }}
                className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" placeholder="Votre sujet" />
            </label>
            {(category === 'order' || category === 'delivery') && <label className="block text-sm font-medium">Numéro de commande (facultatif)
              <input value={orderId} onChange={e => { setOrderId(e.target.value); setContextChanged(true); }}
                className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" placeholder="Numéro de commande" />
            </label>}
            <button type="button" onClick={() => { setCategoriesOpen(false); conversationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }}
              className="w-full rounded-lg bg-purple-600 px-3 py-2 text-sm font-semibold text-white lg:hidden">
              Aller à la conversation
            </button>
          </div>
          </div>
        </section>
        <section ref={conversationRef} className="support-conversation flex h-[min(65dvh,560px)] min-h-[360px] scroll-mt-20 flex-col overflow-hidden rounded-2xl border bg-card shadow-sm lg:h-[min(680px,75vh)]">
          <div className="flex items-center gap-3 border-b p-3">
            <AdminAvatar conversation={conversation} size="h-11 w-11" />
            <div><h3 className="font-bold">Support Cloléo</h3><p className="text-xs text-muted-foreground">Équipe administratrice</p></div>
          </div>
          <div ref={scrollRef} onScroll={e => { const el = e.currentTarget; nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
            className="min-h-48 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4" aria-live="polite">
            {loading && <p role="status" className="text-sm text-muted-foreground">Chargement de la conversation…</p>}
            {!loading && !messages.length && !error && <p className="text-sm text-muted-foreground">Écrivez votre premier message pour démarrer la discussion avec le support.</p>}
            {messages.map(message => {
              const own = message.sender_id === user?.id;
              return <div key={message.id} className={`flex items-end gap-2 ${own ? 'justify-end' : 'justify-start'}`}>
                {!own && <AdminAvatar conversation={conversation} message={message} />}
                <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${own ? 'rounded-br-sm bg-purple-600 text-white' : 'rounded-bl-sm bg-muted text-foreground'}`}>
                  <p>{message.content || message.text}</p>
                  {message.created_at && <time className="mt-1 block text-right text-[10px] opacity-70">{new Date(message.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time>}
                </div>
              </div>;
            })}
          </div>
          {typing && <p className="px-4 pb-2 text-xs text-muted-foreground">L’admin est en train d’écrire…</p>}
          {error && <div role="alert" className="mx-3 mb-2 flex items-center gap-2 text-sm text-red-600">{error}
            {!conversationId && <button type="button" onClick={() => setAttempt(n => n + 1)} className="inline-flex items-center gap-1 underline"><RefreshCw size={14} /> Réessayer</button>}
          </div>}
          <form onSubmit={send} className="support-composer flex shrink-0 items-end gap-2 border-t p-3">
            <textarea value={draft} onChange={e => { setDraft(e.target.value); notifyTyping(e.target.value); }}
              onBlur={stopTyping} rows={2} disabled={!conversationId || loading || sending}
              placeholder="Votre message…" aria-label="Votre message"
              className="min-w-0 flex-1 resize-y rounded-xl border bg-background px-3 py-2 text-sm" />
            <button type="submit" disabled={!conversationId || !draft.trim() || sending} aria-label="Envoyer le message"
              className="rounded-xl bg-purple-600 p-3 text-white disabled:opacity-50"><Send size={19} /></button>
          </form>
        </section>
      </div>
    </main>
  </div>;
}
