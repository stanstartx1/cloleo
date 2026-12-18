import { WS_URL } from '../config/api';

// Reconnect after interruptions, including when a phone returns from sleep.
function connectRealtime(url, { onEvent, onStatusChange, onReconnect }) {
  let socket;
  let timer;
  let closed = false;
  let attempts = 0;
  let opened = false;
  const connect = () => {
    if (closed) return;
    try {
      socket = new WebSocket(url);
    } catch (_) {
      retry();
      return;
    }
    const current = socket;
    current.onopen = () => {
      if (closed || current !== socket) return;
      const recovering = opened || attempts > 0;
      opened = true;
      attempts = 0;
      onStatusChange?.(true);
      if (recovering) onReconnect?.();
    };
    current.onmessage = event => {
      if (closed || current !== socket) return;
      let data;
      try { data = JSON.parse(event.data); } catch (_) { return; }
      onEvent?.(data);
    };
    current.onclose = () => {
      if (closed || current !== socket) return;
      onStatusChange?.(false);
      retry();
    };
    current.onerror = () => current.close();
  };
  const retry = () => {
    if (closed) return;
    const delay = Math.min(1000 * (2 ** Math.min(attempts++, 4)), 15000);
    timer = window.setTimeout(connect, delay);
  };
  onStatusChange?.(false);
  connect();
  return () => {
    closed = true;
    window.clearTimeout(timer);
    socket?.close();
  };
}

export const createChatRealtime = ({ conversationId, token, onEvent, onStatusChange, onReconnect, isOrderChat = false }) => {
  if (!conversationId || !token) return () => {};
  const room = isOrderChat ? 'order-chat' : 'chat';
  return connectRealtime(`${WS_URL}/api/ws/${room}/${encodeURIComponent(conversationId)}?token=${encodeURIComponent(token)}`, { onEvent, onStatusChange, onReconnect });
};

export const createGlobalRealtime = ({ token, onEvent, onStatusChange, onReconnect }) => {
  if (!token) return () => {};
  return connectRealtime(`${WS_URL}/api/ws/user?token=${encodeURIComponent(token)}`, { onEvent, onStatusChange, onReconnect });
};
