import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package } from 'lucide-react';
import { toAbsoluteMediaUrl } from '../utils/media';

export default function CategoryProductsCarousel({ categories = [], products = [] }) {
  const selection = useMemo(() => {
    const groups = categories.filter(c => c?.slug && !c.parent_slug && c.is_active !== false).map(category => {
      const children = new Set(categories.filter(c => c.parent_slug === category.slug).map(c => c.slug));
      const items = products.filter(p => p && (p.category_slug === category.slug || (category.id != null && p.category_id === category.id) ||
        children.has(p.category_slug) || children.has(p.subcategory_slug))).slice(0, 24);
      return { category, items };
    }).filter(group => group.items.length);
    return groups.length ? groups[Math.floor(Math.random() * groups.length)] : null;
  }, [categories, products]);

  if (!selection) return null;
  return <section className="home-drop-section">
    <div className="site-container">
      <div className="home-drop-heading">
        <div><span>DROPS</span><h2>{selection.category.name}</h2></div>
        <Link to={`/categories/${encodeURIComponent(selection.category.slug)}`}>Voir la sélection <ArrowRight size={15} /></Link>
      </div>
      <div className="home-product-rail" tabIndex={0} aria-label="Produits de la sélection">
        {selection.items.map(product => {
          const image = product.images?.[0] || product.main_image || product.image;
          const price = product.promo_price_fcfa || product.price_fcfa || product.price;
          return <Link key={product.id} to={`/produit/${encodeURIComponent(product.id)}`} className="home-drop-card">
            <div className="home-drop-image">{image
              ? <img src={toAbsoluteMediaUrl(image)} alt="" loading="lazy" />
              : <Package size={26} />}</div>
            <div className="home-drop-copy"><strong>{product.name}</strong>
              {price != null && <span>{Number(price).toLocaleString('fr-FR')} FCFA</span>}</div>
          </Link>;
        })}
      </div>
    </div>
  </section>;
}
