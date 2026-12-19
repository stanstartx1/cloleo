import React from 'react';

export default function ProductBadges({ product, partner = false, origin = null, className = '' }) {
  if (!product) return null;
  const condition = product.condition || product.original_condition;
  const price = Number(product.price_fcfa);
  const promo = Number(product.promo_price_fcfa);
  const discount = price > 0 && promo > 0 && promo < price ? Math.round((1 - promo / price) * 100) : 0;
  const conditions = { neuf: 'Neuf', 'quasi-neuf': 'Quasi-neuf', occasion: 'Occasion' };
  const conditionLabel = conditions[condition];
  if (!partner && !conditionLabel && !product.wholesale_enabled && !discount && !origin?.name) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`} aria-label="Caractéristiques du produit">
      {conditionLabel && <span className={condition === 'neuf' ? 'new-badge' : 'rounded-full bg-blue-600 px-2 py-1 text-xs font-bold text-white'}>{conditionLabel}</span>}
      {origin?.name && <span className="product-origin-badge">
        {origin.flagUrl ? <img src={origin.flagUrl} alt="" /> : <span aria-hidden="true">🌍</span>}
        <span>Origine · {origin.name}</span>
      </span>}
      {product.wholesale_enabled && <span className="rounded-full bg-amber-500 px-2 py-1 text-xs font-bold text-white">En gros{product.wholesale_min_quantity ? ` dès ${product.wholesale_min_quantity}` : ''}</span>}
      {discount > 0 && <span className="promo-badge">-{discount}% PROMO</span>}
      {partner && <span className="rounded-full bg-purple-100 px-2 py-1 text-xs font-bold text-purple-700">Boutique partenaire</span>}
    </div>
  );
}
