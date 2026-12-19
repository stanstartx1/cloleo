import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ProductBadges from './ProductBadges';

test('shows origin beside condition and before other badges', () => {
  const html = renderToStaticMarkup(<ProductBadges
    product={{ condition: 'neuf', wholesale_enabled: true }}
    origin={{ name: "Côte d'Ivoire", flagUrl: '/flag.png' }}
  />);
  expect(html.indexOf('Neuf')).toBeLessThan(html.indexOf('Origine'));
  expect(html.indexOf('Origine')).toBeLessThan(html.indexOf('En gros'));
  expect(html).toContain('/flag.png');
});

test('omits origin when the product has no country', () => {
  const html = renderToStaticMarkup(<ProductBadges product={{ condition: 'neuf' }} />);
  expect(html).toContain('Neuf');
  expect(html).not.toContain('Origine');
});
