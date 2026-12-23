import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Package, Search, Trash2 } from 'lucide-react';
import ChatAvatar from './ChatAvatar';
import SupportAvatar from './SupportAvatar';
import MediaImg from './MediaImg';

const priceLabel = (conversation) => {
  const price = conversation.product_promo_price_fcfa || conversation.product_price_fcfa;
  return price != null ? `${new Intl.NumberFormat('fr-FR').format(price)} FCFA` : '';
};

const dateLabel = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

export const participantName = (conversation, userId) => conversation?.other_party_name ||
  (conversation?.seller_id === userId ? conversation?.customer_name : conversation?.seller_name) ||
  conversation?.customer_name || conversation?.seller_name || 'Interlocuteur';

export function ConversationList({ conversations = [], userId, activeId, onSelect, onDelete, headerAction, loading = false }) {
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [audience, setAudience] = useState('all');
  const unread = conversations.reduce((sum, c) => sum + (Number(c.unread_count) || 0), 0);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('fr');
    return conversations.filter(c => (audience === 'all' || (audience === 'sellers' ? c.customer_id === userId : c.seller_id === userId || c.is_support_agent)) &&
      (!unreadOnly || Number(c.unread_count) > 0) &&
      (!term || [participantName(c, userId)]
        .some(value => String(value || '').toLocaleLowerCase('fr').includes(term))));
  }, [conversations, query, unreadOnly, audience, userId]);
  return (
    <section className="flex h-full min-h-0 flex-col bg-card text-card-foreground">
      <div className="shrink-0 space-y-3 border-b border-border bg-gradient-to-br from-card to-muted p-4">
        <div className="flex items-center justify-between gap-2">
          <div><h2 className="text-xl font-bold">Messagerie</h2><p className="text-sm font-medium text-primary">{unread} non lu{unread > 1 ? 's' : ''}</p></div>
          {headerAction}
        </div>
        {userId && conversations.some(c => c.customer_id === userId || c.seller_id === userId) && (
          <div className="flex gap-1 rounded-xl bg-muted p-1" aria-label="Type de contact">
            {[[ 'all', 'Toutes' ], [ 'sellers', 'Vendeurs' ], [ 'buyers', 'Acheteurs' ]].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={audience === value} onClick={() => setAudience(value)}
                className={`flex-1 rounded-lg px-2 py-2 text-xs font-semibold ${audience === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{label}</button>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2.5 text-muted-foreground">
          <Search className="h-4 w-4 shrink-0" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher un contact…" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        </label>
        <div className="flex gap-2" aria-label="Filtrer les conversations">
          {[[false, 'Tout'], [true, `Non lus (${unread})`]].map(([value, label]) => (
            <button key={label} type="button" aria-pressed={unreadOnly === value} onClick={() => setUnreadOnly(value)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${unreadOnly === value ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-y-contain p-3">
        {loading && conversations.length === 0 && <div role="status" className="space-y-3 p-3 text-sm text-muted-foreground"><p>Chargement des conversations…</p>{[1, 2, 3].map(i => <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />)}</div>}
        {!loading && filtered.length === 0 && <div className="py-10 text-center text-sm text-muted-foreground"><MessageCircle className="mx-auto mb-2 h-8 w-8" />Aucune conversation</div>}
        {filtered.map(c => {
          const name = participantName(c, userId);
          const viewingCustomer = c.seller_id === userId || c.is_support_agent;
          const avatar = viewingCustomer ? c.customer_avatar : c.seller_avatar;
          return <div key={c.id} className={`relative rounded-xl border ${activeId === c.id ? 'border-primary' : 'border-border'} bg-card`}>
            <span className="absolute left-3 top-3 z-10">
              {c.kind === 'support' && !viewingCustomer
                ? <SupportAvatar className="h-11 w-11" />
                : <ChatAvatar userId={viewingCustomer ? c.customer_id : c.seller_id} photo={avatar} name={name} className="h-11 w-11" />}
            </span>
            <button type="button" onClick={() => onSelect(c)} className={`flex w-full items-start gap-3 p-3 pl-[4.25rem] text-left hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400 rounded-xl ${onDelete ? "pr-8" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{name}</span><span className="shrink-0 text-xs text-muted-foreground">{dateLabel(c.last_message_at || c.updated_at || c.created_at)}</span></span>
                {c.kind === 'support' && <span className="mt-1 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">Support</span>}
                {c.product_name && <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Package className="h-3.5 w-3.5 shrink-0 text-primary" /><span className="truncate">{c.product_name}</span>{priceLabel(c) && <span className="shrink-0 font-semibold">· {priceLabel(c)}</span>}</span>}
                <span className="mt-1 flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{c.last_message || 'Démarrer la discussion'}</span>{Number(c.unread_count) > 0 && <span className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-bold text-white">{c.unread_count}</span>}</span>
              </span>
            </button>
            {onDelete && <button type="button" aria-label={`Supprimer la conversation avec ${name}`} onClick={e => onDelete(c.id, e)} className="absolute bottom-2 right-2 rounded bg-card p-1 text-muted-foreground hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>}
          </div>;
        })}
      </div>
    </section>
  );
}

export function ConversationProduct({ conversation, userId, onNavigate }) {
  if (!conversation || conversation.kind === 'forum_direct' ||
    String(conversation.product_id || '').startsWith('admin-chat-') ||
    String(conversation.product_id || '').startsWith('forum-direct:') ||
    (!conversation.product_id && !conversation.product_name)) return null;
  const id = conversation.product_id;
  const productPath = !id ? null : conversation.product_type === 'dropshipped'
    ? `/revendeur-produit/${encodeURIComponent(id)}` : conversation.product_type === 'enterprise' || conversation.seller_type === 'enterprise'
      ? `/entreprise/produit/${encodeURIComponent(id)}` : `/produit/${encodeURIComponent(id)}`;
  const sellerId = conversation.seller_id;
  const shopPath = !sellerId ? null : conversation.seller_type === 'enterprise'
    ? `/enterprise/shop/${encodeURIComponent(sellerId)}`
    : ['revendeur', 'dropshipper'].includes(conversation.seller_type) && conversation.seller_shop_slug
      ? `/boutique/${encodeURIComponent(conversation.seller_shop_slug)}` : `/vendeur-boutique/${encodeURIComponent(sellerId)}`;
  const buyer = Boolean(userId && conversation.customer_id === userId);
  return <div className="mx-3 my-2 rounded-xl border border-border bg-muted/50 p-2.5">
    <div className="flex items-center gap-3">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
        {conversation.product_image ? <MediaImg src={conversation.product_image} alt="" className="h-full w-full object-cover" /> : <Package className="h-5 w-5" />}
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-medium text-muted-foreground">Produit concerné</span>
        {productPath ? <Link to={productPath} onClick={onNavigate} className="block truncate text-sm font-semibold text-foreground hover:underline">{conversation.product_name || 'Voir le produit'}</Link>
          : <span className="block truncate text-sm font-semibold text-foreground">{conversation.product_name}</span>}
        {priceLabel(conversation) && <span className="block text-xs font-bold text-orange-600">{priceLabel(conversation)}</span>}
      </span>
    </div>
    {buyer && (productPath || shopPath) && <div className="mt-2 flex flex-wrap gap-2">
      {productPath && <Link to={productPath} onClick={onNavigate} state={{ resumeIntent: conversation.product_type === 'dropshipped' ? 'order' : 'buyNow' }}
        className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600">Acheter</Link>}
      {shopPath && <Link to={shopPath} onClick={onNavigate} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-muted">Voir la boutique</Link>}
    </div>}
  </div>;
}

export function ConversationActivity({ typingUsers = [], recordingUsers = [] }) {
  if (!typingUsers.length && !recordingUsers.length) return null;
  const names = users => users.map(u => u.name || 'Votre interlocuteur').join(', ');
  return <div role="status" aria-live="polite" className="mx-3 mb-1 space-y-1 text-xs">
    {!!typingUsers.length && <p className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700">{names(typingUsers)} {typingUsers.length > 1 ? 'sont' : 'est'} en train d’écrire…</p>}
    {!!recordingUsers.length && <p className="rounded-lg bg-orange-50 px-3 py-2 text-orange-700">{names(recordingUsers)} {recordingUsers.length > 1 ? 'enregistrent' : 'enregistre'} un message vocal…</p>}
  </div>;
}
