import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import SupportWorkspace from './SupportWorkspace';

jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }));
jest.mock('./ThemeToggle', () => () => <button aria-label="Changer le thème">Thème</button>);
jest.mock('./ChatAvatar', () => () => <span>Avatar</span>);
jest.mock('../services/chatRealtime', () => ({ createChatRealtime: () => () => {} }));
jest.mock('../hooks/useConversationActivity', () => ({
  useConversationActivity: () => ({ notifyTyping: jest.fn(), stopTyping: jest.fn() })
}));

test('keeps theme and message composer on the support page and sends the chosen category', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  axios.post.mockResolvedValueOnce({ data: { id: 'c1' } })
    .mockResolvedValueOnce({ data: { id: 'm2', sender_id: 'u1', content: 'Bonjour' } });
  axios.get.mockResolvedValue({ data: { conversation: { id: 'c1', seller_id: 'a1' }, messages: [] } });
  const Icon = () => <span />;
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(<SupportWorkspace user={{ id: 'u1' }} token="test"
    categories={[{ id: 'general', label: 'Question générale', icon: Icon }, { id: 'order', label: 'Commande', icon: Icon }]} />));
  expect(container.querySelector('.support-header [aria-label="Changer le thème"]')).not.toBeNull();
  const toggle = container.querySelector('.support-category-toggle');
  await act(async () => toggle.click());
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  await act(async () => [...container.querySelectorAll('button')].find(b => b.textContent === 'Commande').click());
  expect(container.querySelector('.support-composer textarea').disabled).toBe(false);
  const input = container.querySelector('.support-composer textarea');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, 'Bonjour');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => container.querySelector('.support-composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(axios.post.mock.calls[1][1].content).toContain('Catégorie : Commande');
  await act(async () => root.unmount());
});
