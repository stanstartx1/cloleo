import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Mail, MessageCircle, RefreshCw, Search } from 'lucide-react';
import SupportAvatar from './SupportAvatar';
import { splitSupportMessage } from './ChatMessageContent';

const dateValue = item => {
  const time = Date.parse(item.last_message_at || item.updated_at || item.created_at || '');
  return Number.isFinite(time) ? time : 0;
};
const dateLabel = item => dateValue(item)
  ? new Date(dateValue(item)).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : 'Date inconnue';

export default function AdminSupportInbox({ supportRequests = [], conversations = [], onOpenConversation, onRefresh }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(null);
  const items = useMemo(() => [
    ...conversations.map(item => ({ ...item, inboxType: 'chat', inboxId: 'chat-' + item.id })),
    ...supportRequests.map(item => ({ ...item, inboxType: 'form', inboxId: 'form-' + item._id }))
  ].sort((a, b) => dateValue(b) - dateValue(a)), [conversations, supportRequests]);
  const visible = items.filter(item => {
    const matchesType = filter === 'all' || filter === item.inboxType ||
      (filter === 'unread' && item.inboxType === 'chat' && Number(item.unread_seller) > 0);
    const term = query.trim().toLocaleLowerCase('fr');
    return matchesType && (!term || [item.customer_name, item.name, item.email, item.category,
      item.subject, item.message, item.last_message].some(value => String(value || '').toLocaleLowerCase('fr').includes(term)));
  });
  const tabs = [
    ['all', 'Tout'], ['unread', 'Non lus'], ['chat', 'Conversations'], ['form', 'Formulaires']
  ];
  return <section className="mx-auto max-w-5xl space-y-4 text-foreground" aria-label="Boîte d’assistance">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <SupportAvatar className="h-12 w-12" />
        <div><h2 className="text-2xl font-bold">Assistance</h2>
          <p className="text-sm text-muted-foreground">Conversations et demandes des utilisateurs</p></div>
      </div>
      <button type="button" onClick={onRefresh} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted">
        <RefreshCw className="h-4 w-4" /> Actualiser
      </button>
    </header>
    <div className="space-y-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap gap-2" aria-label="Filtrer les demandes">
        {tabs.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value}
          onClick={() => setFilter(value)} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${filter === value
            ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}>{label}</button>)}
      </div>
      <label className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher une demande…"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </label>
      <p className="text-xs text-muted-foreground" role="status">{visible.length} résultat{visible.length > 1 ? 's' : ''}</p>
    </div>
    <div className="space-y-2">
      {!visible.length && <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
        Aucune demande à afficher.
      </div>}
      {visible.map(item => {
        const chat = item.inboxType === 'chat';
        const unread = chat && Number(item.unread_seller) > 0;
        const open = expanded === item.inboxId;
        const preview = chat ? item.last_message : item.message;
        const context = chat ? splitSupportMessage(preview) : {};
        return <article key={item.inboxId} className="rounded-2xl border border-border bg-card p-3 sm:p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              {chat ? <MessageCircle className="h-5 w-5" /> : <Mail className="h-5 w-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="break-words font-semibold">{(chat ? item.customer_name : item.name) || 'Utilisateur'}</h3>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{chat ? 'Conversation' : 'Formulaire'}</span>
                {unread && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">À lire</span>}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{dateLabel(item)}</p>
              {(context.category || item.category || item.subject) && <p className="mt-2 text-sm font-medium">
                {[context.category || item.category, !chat && item.subject].filter(Boolean).join(' · ')}
              </p>}
              <p className={`mt-1 break-words text-sm text-muted-foreground ${open ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}>
                {(chat ? context.text : preview) || 'Aucun message pour le moment'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {chat ? <button type="button" onClick={() => onOpenConversation(item)}
                  className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Ouvrir la conversation</button>
                  : <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? null : item.inboxId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted">
                    {open ? 'Réduire' : 'Détails'} {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>}
                {!chat && open && item.email && <a href={`mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent('Re: ' + (item.subject || 'Assistance'))}`}
                  className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Répondre par e-mail</a>}
              </div>
              {!chat && open && <p className="mt-2 break-all text-xs text-muted-foreground">
                {item.email || 'Aucune adresse de réponse fournie'}
              </p>}
            </div>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
