import { scrollChatToBottom } from './chatScroll';

test('scrolls only the nearest chat viewport', () => {
  const page = document.createElement('div');
  const viewport = document.createElement('div');
  const end = document.createElement('div');
  viewport.setAttribute('data-chat-scroll', '');
  viewport.appendChild(end);
  page.appendChild(viewport);
  viewport.scrollTo = jest.fn();
  page.scrollTo = jest.fn();
  Object.defineProperty(viewport, 'scrollHeight', { value: 900 });
  scrollChatToBottom(end);
  expect(viewport.scrollTo).toHaveBeenCalledWith({ top: 900, behavior: 'smooth' });
  expect(page.scrollTo).not.toHaveBeenCalled();
});

test('does not scroll the page when there is no chat viewport', () => {
  const end = document.createElement('div');
  end.scrollIntoView = jest.fn();
  scrollChatToBottom(end);
  expect(end.scrollIntoView).not.toHaveBeenCalled();
});
