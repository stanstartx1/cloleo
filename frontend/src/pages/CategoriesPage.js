import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { ArrowRight, ChevronDown, Grid3X3 } from 'lucide-react';
import { API_URL } from '../config/api';
import { toAbsoluteMediaUrl } from '../utils/media';
import './CategoriesPage.css';

function CategoryCard({ category, children, expanded, onToggle }) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = category.image || category.banner_images?.[0];
  const panelId = `category-children-${category.slug}`;
  return <article className="category-tile">
    <Link to={`/categories/${encodeURIComponent(category.slug)}`} className="category-tile-link">
      <span className="category-tile-image">
        {image && !imageFailed
          ? <img src={toAbsoluteMediaUrl(image)} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
          : <Grid3X3 size={25} />}
      </span>
      <span className="category-tile-copy">
        <strong>{category.name}</strong>
        {category.description && <span className="category-tile-description">{category.description}</span>}
      </span>
      <ArrowRight size={18} className="category-tile-arrow" />
    </Link>
    {children.length > 0 && <>
      <button type="button" className="category-toggle" aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>
        <Grid3X3 size={14} /> {children.length} sous-catégorie{children.length > 1 ? 's' : ''}
        <ChevronDown size={15} className={expanded ? 'category-chevron-open' : ''} />
      </button>
      {expanded && <div id={panelId} className="category-children">
        {children.filter(child => child.slug).map(child =>
          <Link key={child.slug} to={`/categories/${encodeURIComponent(child.slug)}`}>{child.name} <ArrowRight size={12} /></Link>
        )}
      </div>}
    </>}
  </article>;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [status, setStatus] = useState('loading');
  const [expanded, setExpanded] = useState({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setStatus('loading');
    axios.get(`${API_URL}/categories`).then(({ data }) => {
      if (active) { setCategories(Array.isArray(data) ? data : []); setStatus('ready'); }
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [attempt]);

  const parents = useMemo(() => categories.filter(c => c.slug && !c.parent_slug), [categories]);
  const children = useMemo(() => categories.reduce((result, category) => {
    if (category.parent_slug) (result[category.parent_slug] ||= []).push(category);
    return result;
  }, {}), [categories]);

  return <div className="categories-page" data-testid="categories-page">
    <header className="categories-heading">
      <div className="categories-container">
        <nav aria-label="Fil d’Ariane" className="categories-breadcrumb"><Link to="/">Accueil</Link><span>/</span><span>Catégories</span></nav>
        <div className="categories-heading-row">
          <span className="categories-heading-icon"><Grid3X3 size={24} /></span>
          <div><h1>Toutes les catégories</h1>
            {status === 'ready' && <p>{parents.length} univers à explorer</p>}
          </div>
        </div>
      </div>
    </header>
    <div className="categories-container categories-content">
      {status === 'loading' ? <div className="category-tile-grid" role="status" aria-label="Chargement des catégories">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="category-skeleton"><span /><span /></div>)}
      </div> : status === 'error' ? <div className="categories-empty" role="alert">
        Impossible de charger les catégories. <button type="button" onClick={() => setAttempt(n => n + 1)}>Réessayer</button>
      </div> : !parents.length ? <p className="categories-empty">Aucune catégorie disponible pour le moment.</p> :
        <div className="category-tile-grid">
          {parents.map(category => <CategoryCard key={category.slug} category={category}
            children={children[category.slug] || []} expanded={Boolean(expanded[category.slug])}
            onToggle={() => setExpanded(prev => ({ ...prev, [category.slug]: !prev[category.slug] }))} />)}
        </div>}
    </div>
  </div>;
}
