import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CategoryProductsCarousel from './CategoryProductsCarousel';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>
}));

test('shows products belonging to a category and its children once', () => {
  const html = renderToStaticMarkup(<CategoryProductsCarousel
    categories={[{ id: 1, slug: 'tech', name: 'Tech' }, { id: 2, slug: 'audio', parent_slug: 'tech' }]}
    products={[{ id: 'p1', name: 'Casque', category_slug: 'audio', price_fcfa: 800 }, { id: 'p2', name: 'Autre', category_slug: 'other' }]}
  />);
  expect(html).toContain('/produit/p1');
  expect(html).toContain('800 FCFA');
  expect(html).not.toContain('/produit/p2');
  expect(html.match(/\/produit\/p1/g)).toHaveLength(1);
});
