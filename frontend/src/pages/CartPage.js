import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronRight, Loader2, Minus, Package, Plus, ShoppingBag, ShoppingCart, Store, Trash2, Truck, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useCart } from '../context/CartContext';
import { useLanguage } from '../context/LanguageContext';
import { toAbsoluteMediaUrl } from '../utils/media';
import './CartPage.css';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
export const formatCartPrice = value => `${number.format(Number(value) || 0)} FCFA`;

function CartProductImage({ product }) {
  const [failed, setFailed] = useState(false);
  const image = product.images?.[0];
  return image && !failed
    ? <img src={toAbsoluteMediaUrl(image)} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    : <span className="cart-photo-placeholder"><Package size={26} /></span>;
}

function CartItem({ item, loading, onQuantity, onRemove, t }) {
  const product = item.product;
  const path = `/produit/${encodeURIComponent(product.id)}`;
  const attributes = Object.entries(item.selected_attributes || {});
  return <article className="cart-line" data-testid={`cart-item-${product.id}`}>
    <Link to={path} className="cart-photo" aria-label={product.name}>
      <CartProductImage key={product.images?.[0] || 'empty'} product={product} />
    </Link>
    <div className="cart-line-body">
      <Link to={path} className="cart-product-name">{product.name}</Link>
      {(product.seller_name || product.city) && <p className="cart-seller"><Store size={14} />
        {[product.seller_name, product.city].filter(Boolean).join(' · ')}</p>}
      {attributes.length > 0 && <p className="cart-attributes">
        {attributes.map(([key, value]) => `${key.replace(/_/g, ' ')} : ${value}`).join(' · ')}
      </p>}
      <div className="cart-unit-price">
        <strong>{formatCartPrice(item.unit_price_fcfa ?? product.promo_price_fcfa ?? product.price_fcfa)}</strong>
        <span> / unité</span>
        {product.wholesale_enabled && item.unit_price_fcfa === product.wholesale_unit_price_fcfa &&
          <span className="cart-wholesale">{t('commerce.wholesalePrice')}</span>}
      </div>
      <div className="cart-line-controls">
        <div className="cart-stepper" aria-label="Quantité">
          <button type="button" aria-label={`Diminuer la quantité de ${product.name}`} disabled={loading || item.quantity <= 1}
            data-testid={`quantity-minus-${product.id}`} onClick={() => onQuantity(item.id, item.quantity - 1)}><Minus size={16} /></button>
          <span aria-live="polite">{item.quantity}</span>
          <button type="button" aria-label={`Augmenter la quantité de ${product.name}`} disabled={loading}
            data-testid={`quantity-plus-${product.id}`} onClick={() => onQuantity(item.id, item.quantity + 1)}><Plus size={16} /></button>
        </div>
        <button type="button" className="cart-remove" disabled={loading} onClick={() => onRemove(item.id, product.name)}
          data-testid={`remove-item-${product.id}`}><Trash2 size={15} /> {t('commerce.remove')}</button>
      </div>
    </div>
    <div className="cart-line-total"><span>{t('commerce.subtotal')}</span><strong>{formatCartPrice(item.subtotal_fcfa)}</strong></div>
  </article>;
}

export default function CartPage() {
  const navigate = useNavigate();
  const { cart, loading, cartError, fetchCart, updateQuantity, removeFromCart, clearCart } = useCart();
  const { t } = useLanguage();
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, setPending] = useState(false);
  const actionInProgress = useRef(false);
  const items = cart.items || [];
  const quantity = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const busy = loading || pending;

  const perform = async (action, successMessage, description) => {
    if (busy || actionInProgress.current) return false;
    actionInProgress.current = true;
    setPending(true);
    try {
      const success = await action();
      if (success === false) toast.error('Impossible de mettre à jour le panier. Réessayez.');
      else if (successMessage) toast.success(successMessage, { description });
      return success !== false;
    } catch {
      toast.error('Impossible de mettre à jour le panier. Réessayez.');
      return false;
    } finally {
      actionInProgress.current = false;
      setPending(false);
    }
  };
  const checkout = () => navigate('/checkout');

  return <div className="cart-page" data-testid="cart-page">
    <div className="cart-page-inner">
      <nav className="cart-breadcrumb" aria-label="Fil d’Ariane">
        <Link to="/">{t('commerce.home')}</Link><ChevronRight size={14} /><span>{t('commerce.cart')}</span>
      </nav>
      <header className="cart-hero">
        <span className="cart-hero-icon"><ShoppingCart size={26} /></span>
        <div><h1>{t('commerce.yourCart')}</h1>
          <p>{quantity} {quantity > 1 ? t('commerce.items') : t('commerce.item')}</p></div>
        <Link to="/categories" className="cart-browse" aria-label={t('commerce.continueShopping')}><ShoppingBag size={16} /> <span>{t('commerce.continueShopping')}</span></Link>
      </header>

      {cartError && <div role="alert" className="cart-error">
        Le panier n’a pas pu être actualisé. <button type="button" onClick={fetchCart}>Réessayer</button>
      </div>}

      {loading && !items.length ? (
        <div className="cart-skeleton" role="status" aria-label="Chargement du panier">
          {[0, 1].map(i => <div key={i} />)}
        </div>
      ) : !items.length ? (
        <section className="cart-empty">
          <span className="cart-empty-icon"><ShoppingBag size={34} /></span>
          <h2>{t('commerce.cartEmpty')}</h2><p>{t('commerce.cartEmptyDescription')}</p>
          <Link to="/categories" className="cart-primary" data-testid="continue-shopping-btn">
            {t('commerce.continueShopping')} <ArrowRight size={18} />
          </Link>
        </section>
      ) : (
        <>
          <div className="cart-layout">
            <section className="cart-items" aria-label="Articles du panier">
              <div className="cart-section-heading"><h2>Articles</h2><span>{quantity} {quantity > 1 ? t('commerce.items') : t('commerce.item')}</span></div>
              {items.map(item => <CartItem key={item.id} item={item} loading={busy} t={t}
                onQuantity={(id, next) => perform(() => updateQuantity(id, next))}
                onRemove={(id, name) => perform(() => removeFromCart(id), t('commerce.productRemoved'), name)} />)}
              {confirmClear ? <div className="cart-clear-confirm">
                <span>Vider tous les articles du panier ?</span>
                <button type="button" disabled={busy} onClick={async () => {
                  if (await perform(clearCart, t('commerce.cartCleared'))) setConfirmClear(false);
                }}>Confirmer</button>
                <button type="button" onClick={() => setConfirmClear(false)}>Annuler</button>
              </div> : <button type="button" className="cart-clear" disabled={busy} onClick={() => setConfirmClear(true)}>
                <Trash2 size={15} /> {t('commerce.clearCart')}
              </button>}
            </section>
            <aside className="cart-summary" data-testid="cart-summary">
              <div className="cart-summary-title"><span><Wallet size={19} /></span><h2>{t('commerce.orderSummary')}</h2></div>
              <div className="cart-summary-row"><span>{t('commerce.subtotal')}</span><strong>{formatCartPrice(cart.total_fcfa)}</strong></div>
              <div className="cart-summary-row"><span><Truck size={15} /> {t('commerce.delivery')}</span><span>{t('commerce.deliveryAtCheckout')}</span></div>
              <div className="cart-summary-total"><span>{t('commerce.total')}</span><strong data-testid="cart-total">{formatCartPrice(cart.total_fcfa)}</strong></div>
              <button type="button" className="cart-primary cart-desktop-checkout" onClick={checkout} disabled={busy} data-testid="checkout-btn">
                {busy ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />} {t('commerce.checkout')}
              </button>
              <Link to="/categories" className="cart-continue">{t('commerce.continueShopping')} <ChevronRight size={15} /></Link>
            </aside>
          </div>
          <div className="cart-mobile-checkout">
            <div><span>{t('commerce.total')}</span><strong>{formatCartPrice(cart.total_fcfa)}</strong></div>
            <button type="button" className="cart-primary" onClick={checkout} disabled={busy} data-testid="mobile-checkout-btn">
              {busy ? <Loader2 size={17} className="animate-spin" /> : null}{t('commerce.checkout')} <ArrowRight size={17} />
            </button>
          </div>
        </>
      )}
    </div>
  </div>;
}
