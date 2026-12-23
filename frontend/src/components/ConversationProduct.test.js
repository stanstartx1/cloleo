import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConversationProduct } from './ConversationList';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, className }) => require('react').createElement('a', { href: to, className }, children)
}));

const render = (conversation, userId = 'buyer') => renderToStaticMarkup(
  <ConversationProduct conversation={conversation} userId={userId} />
);

test('offers purchase and shop links to the buyer', () => {
  const html = render({ customer_id: 'buyer', seller_id: 'seller', product_id: 'p1', seller_type: 'enterprise', product_name: 'Téléphone' });
  expect(html).toContain('href="/entreprise/produit/p1"');
  expect(html).toContain('href="/enterprise/shop/seller"');
  expect(html).toContain('Acheter');
  expect(html).toContain('Voir la boutique');
});

test('uses the reseller product page and hides actions for the seller', () => {
  const conversation = { customer_id: 'buyer', seller_id: 'seller', product_id: 'p2', product_type: 'dropshipped', seller_type: 'revendeur', seller_shop_slug: 'shop' };
  expect(render(conversation)).toContain('href="/revendeur-produit/p2"');
  expect(render(conversation)).toContain('href="/boutique/shop"');
  expect(render(conversation, 'seller')).not.toContain('Acheter');
  expect(render({ ...conversation, kind: 'forum_direct' })).toBe('');
});

test('renders a product image in a conversation', () => {
  const html = render({ customer_id: 'buyer', seller_id: 'seller', product_id: 'p1', product_name: 'Téléphone', product_image: '/uploads/phone.jpg' });
  expect(html).toContain('Téléphone');
  expect(html).toContain('phone.jpg');
});
