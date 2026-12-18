import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BadgeCheck, Bell, Check, Copy, Heart, MapPin, MessageCircle, Package, Share2, Star, Store } from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { API_URL } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useChat } from './FloatingChat';
import { toAbsoluteMediaUrl } from '../utils/media';
import { copyToClipboard, shareOrCopy } from '../utils/share';
import './ShopShowcase.css';

export const isPromotion = p => Number(p.promo_price_fcfa) > 0 && Number(p.promo_price_fcfa) < Number(p.price_fcfa);
const productName = p => p.custom_name || p.original_name || p.name || 'Produit';
const productPrice = p => p.selling_price_fcfa || p.promo_price_fcfa || p.price_fcfa;
const productImage = p => p.custom_images?.[0] || p.custom_image_url || p.original_images?.[0] || p.images?.[0];
const productLink = (p, type) => type === 'revendeur' ? `/revendeur-produit/${p.id}` : type === 'enterprise' ? `/entreprise/produit/${p.id}` : `/produit/${p.id}`;
const format = n => new Intl.NumberFormat('fr-FR', { notation: Number(n) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(Number(n) || 0);

export function ShopShowcase({ shop, sellerId, type = 'vendor', products = [], total, tab, onTabChange }) {
  const { isAuthenticated, token, user } = useAuth();
  const { openConversation } = useChat();
  const navigate = useNavigate();
  const location = useLocation();
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [review, setReview] = useState({ total: 0, rating: 0 });
  const [busy, setBusy] = useState(false);
  const name = shop.shop_name || shop.company_name || shop.name || 'Boutique';
  const locationName = [shop.city || shop.location, shop.country].filter(Boolean).join(', ');
  const cover = shop.shop_cover_photo || shop.cover_photo;
  const avatar = shop.profile_photo || shop.logo;
  useEffect(() => {
    let active = true;
    setFollowers(shop.subscriber_count || 0);
    setFollowing(false);
    setReview({ total: shop.review_count || 0, rating: shop.average_rating || shop.rating || 0 });
    if (sellerId) {
      axios.get(`${API_URL}/reviews/seller/${sellerId}`, { params: { limit: 1 } }).then(({ data }) => {
        if (active) setReview({ total: data.total || 0, rating: data.seller_rating || 0 });
      }).catch(() => {});
      if (isAuthenticated && token) axios.get(`${API_URL}/subscriptions/check/${sellerId}`, {
        headers: { Authorization: `Bearer ${token}` }
      }).then(({ data }) => { if (active) setFollowing(Boolean(data.is_subscribed)); }).catch(() => {});
    }
    return () => { active = false; };
  }, [sellerId, isAuthenticated, token, shop.subscriber_count, shop.review_count, shop.average_rating, shop.rating]);
  const login = () => navigate('/connexion?tab=login', { state: { from: location } });
  const follow = async () => {
    if (!isAuthenticated) { login(); return; }
    if (!sellerId || busy) return;
    setBusy(true);
    try {
      const options = { headers: { Authorization: `Bearer ${token}` } };
      if (following) await axios.delete(`${API_URL}/subscriptions/${sellerId}`, options);
      else await axios.post(`${API_URL}/subscriptions/${sellerId}`, {}, options);
      setFollowers(n => Math.max(0, n + (following ? -1 : 1)));
      setFollowing(!following);
      toast.success(following ? 'Abonnement retiré' : 'Boutique suivie');
    } catch { toast.error('Impossible de modifier le suivi'); }
    finally { setBusy(false); }
  };
  const contact = async () => {
    if (!isAuthenticated) { login(); return; }
    if (!sellerId || busy) return;
    setBusy(true);
    try {
      const { data } = await axios.post(`${API_URL}/conversations/shop/${sellerId}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      openConversation(data.id, data);
    } catch (error) { toast.error(error.response?.data?.detail || 'Impossible d’ouvrir la conversation'); }
    finally { setBusy(false); }
  };
  const share = async () => {
    const result = await shareOrCopy({ title: name, text: `Découvrez ${name} sur Cloléo`, url: window.location.href });
    if (result.copied) toast.success('Lien copié');
  };
  const copy = async () => (await copyToClipboard(window.location.href)) ? toast.success('Lien copié') : toast.error('Copie impossible');
  const tabs = [['home', 'Boutique'], ['products', `Tous les produits (${total ?? products.length})`], ['promotions', 'Promotions'], ['reviews', `Avis clients (${review.total})`], ['about', 'À propos']];
  return <div className="shop-showcase">
    <div className="shop-cover" style={cover ? { backgroundImage: `linear-gradient(0deg, rgba(12,22,34,.8), rgba(12,22,34,.12)), url("${toAbsoluteMediaUrl(cover)}")` } : undefined}>
      {shop.is_verified && <span className="shop-cover-badge"><BadgeCheck size={14} /> Partenaire vérifié</span>}
    </div>
    <div className="shop-identity">
      <div className="shop-avatar-ring"><div className="shop-avatar">{avatar ? <img src={toAbsoluteMediaUrl(avatar)} alt="" /> : <Store size={38} />}</div></div>
      {shop.is_verified && <span className="shop-verified"><BadgeCheck size={14} /> Boutique officielle</span>}
      <h1>{name}</h1>
      {locationName && <p className="shop-location"><span>{shop.business_type && <>{shop.business_type} · </>}{locationName}</span><MapPin size={14} /></p>}
      <p className="shop-member">{shop.is_online === true && <span className="shop-online">● En ligne</span>}{shop.created_at && !Number.isNaN(Date.parse(shop.created_at)) && <>Membre depuis {new Date(shop.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</>}</p>
    </div>
    <div className="shop-header-content">
      <div className="shop-stats">
        {[[<Star size={17} />, review.rating ? Number(review.rating).toFixed(1) : '—', 'Note boutique'],
          [<Heart size={17} />, format(followers), 'Abonnés'],
          [<Package size={17} />, format(total ?? products.length), 'Produits'],
          [<MessageCircle size={17} />, format(review.total), 'Avis clients']].map(([icon, value, label]) =>
          <div className="shop-stat" key={label}>{icon}<strong>{value}</strong><span>{label}</span></div>)}
      </div>
      {user?.id !== sellerId && <div className="shop-actions">
        <button type="button" className="shop-primary" disabled={busy} onClick={follow}>{following ? <Check size={17} /> : <Bell size={17} />}{following ? 'Boutique suivie' : 'Suivre la boutique'}</button>
        <button type="button" disabled={busy} onClick={contact}><MessageCircle size={17} /> Contacter le vendeur</button>
      </div>}
      <div className="shop-tools">
        <button type="button" onClick={copy}><Copy size={14} /> Copier le lien</button>
        <button type="button" onClick={share}><Share2 size={14} /> Partager</button>
      </div>
    </div>
    <nav className="shop-tabs" aria-label="Sections de la boutique">
      <div>{tabs.map(([key, label]) => <button type="button" key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => onTabChange(key)}>{label}</button>)}</div>
    </nav>
    {tab === 'home' && products.length > 0 && <div className="shop-featured">
      <h2>{products.some(p => p.is_featured) ? 'Sélection vedette' : 'Découvrir les produits'}</h2>
      <div className="shop-featured-scroll">{[...products].sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured))).slice(0, 8).map(p =>
        <Link key={p.id} to={productLink(p, type)} className="shop-featured-item">
          {productImage(p) ? <img src={toAbsoluteMediaUrl(productImage(p))} alt="" loading="lazy" /> : <span className="shop-featured-placeholder"><Package size={20} /></span>}
          <span><strong>{productName(p)}</strong>{productPrice(p) != null && <small>{new Intl.NumberFormat('fr-FR').format(productPrice(p))} FCFA</small>}{isPromotion(p) && <em>Promo</em>}</span>
        </Link>)}</div>
    </div>}
  </div>;
}

export function ShopExtraPanel({ tab, sellerId, shop }) {
  const [reviews, setReviews] = useState([]);
  const [status, setStatus] = useState('idle');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  useEffect(() => {
    if (tab !== 'reviews' || !sellerId) return undefined;
    let active = true;
    setStatus('loading');
    axios.get(`${API_URL}/reviews/seller/${sellerId}`, { params: { page, limit: 10 } }).then(({ data }) => {
      if (!active) return;
      setReviews(data.reviews || []); setPages(data.total_pages || 1); setStatus('ready');
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [tab, sellerId, page]);
  if (tab === 'about') return <section className="shop-extra"><h2>À propos de la boutique</h2><p>{shop.shop_description || shop.company_description || shop.description || 'Aucune description renseignée.'}</p><p>{[shop.city || shop.location, shop.country].filter(Boolean).join(', ')}</p></section>;
  if (tab !== 'reviews') return null;
  return <section className="shop-extra"><h2>Avis clients</h2>
    {status === 'loading' && <p>Chargement des avis…</p>}
    {status === 'error' && <p>Impossible de charger les avis pour le moment.</p>}
    {status === 'ready' && !reviews.length && <p>Aucun avis pour le moment.</p>}
    {status === 'ready' && reviews.map(r => <article key={r.id} className="shop-review"><strong>{r.user_name || 'Client'}</strong><span> ★ {r.rating}/5</span><p>{r.comment}</p></article>)}
    {pages > 1 && <div className="shop-tools"><button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Précédent</button><span>{page} / {pages}</span><button disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Suivant</button></div>}
  </section>;
}
