import { createChatRealtime, createGlobalRealtime } from './chatRealtime';

jest.mock('../config/api', () => ({ WS_URL: 'wss://example.test' }));

describe('chat live updates', () => {
  let sockets;
  const OriginalSocket = global.WebSocket;
  beforeEach(() => {
    jest.useFakeTimers();
    sockets = [];
    global.WebSocket = class {
      constructor(url) { this.url = url; sockets.push(this); }
      close() { this.onclose?.(); }
    };
  });
  afterEach(() => {
    global.WebSocket = OriginalSocket;
    jest.useRealTimers();
  });

  test('delivers messages and activity and reconnects after interruption', () => {
    const onEvent = jest.fn();
    const onStatusChange = jest.fn();
    const onReconnect = jest.fn();
    const stop = createChatRealtime({ conversationId: 'conversation', token: 'test', onEvent, onStatusChange, onReconnect });
    sockets[0].onopen();
    for (const event of [{ type: 'new_message', message: { id: '1' } }, { type: 'typing_status', is_typing: true }, { type: 'voice_recording_status', is_recording: true }]) {
      sockets[0].onmessage({ data: JSON.stringify(event) });
      expect(onEvent).toHaveBeenLastCalledWith(event);
    }
    sockets[0].close();
    expect(onStatusChange).toHaveBeenLastCalledWith(false);
    jest.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    sockets[1].onopen();
    expect(onStatusChange).toHaveBeenLastCalledWith(true);
    expect(onReconnect).toHaveBeenCalledTimes(1);
    stop();
    jest.advanceTimersByTime(60000);
    expect(sockets).toHaveLength(2);
  });

  test('keeps retrying global updates after repeated failures', () => {
    const stop = createGlobalRealtime({ token: 'test' });
    for (let i = 0; i < 5; i++) {
      sockets[i].close();
      jest.advanceTimersByTime(15000);
    }
    expect(sockets).toHaveLength(6);
    stop();
  });
});
