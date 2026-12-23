import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ChatMessageContent, { splitSupportMessage } from './ChatMessageContent';

test('separates support category, context and message', () => {
  const content = 'Catégorie : Livraison\nSujet : Retard\nCommande : 123\n\nBonjour\nMerci';
  expect(splitSupportMessage(content)).toEqual({
    category: 'Livraison',
    details: [{ label: 'Sujet', value: 'Retard' }, { label: 'Commande', value: '123' }],
    text: 'Bonjour\nMerci'
  });
  const html = renderToStaticMarkup(<ChatMessageContent content={content} support />);
  expect(html).toContain('chat-message-context');
  expect(html).toContain('chat-message-category');
});

test('leaves ordinary messages unchanged', () => {
  expect(splitSupportMessage('Bonjour')).toEqual({ text: 'Bonjour' });
  const html = renderToStaticMarkup(<ChatMessageContent content={'Catégorie : exemple'} />);
  expect(html).not.toContain('chat-message-category');
});

test('supports category without optional details', () => {
  expect(splitSupportMessage('Catégorie : Question générale\n\nBonjour')).toEqual({
    category: 'Question générale', details: [], text: 'Bonjour'
  });
});
