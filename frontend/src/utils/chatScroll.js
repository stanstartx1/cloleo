// Scroll only the conversation viewport. scrollIntoView can also move the page.
export function scrollChatToBottom(end, behavior = 'smooth') {
  const viewport = end?.closest('[data-chat-scroll], [data-radix-scroll-area-viewport]');
  if (!viewport) return;
  if (typeof viewport.scrollTo === 'function') {
    viewport.scrollTo({ top: viewport.scrollHeight, behavior });
  } else {
    viewport.scrollTop = viewport.scrollHeight;
  }
}
