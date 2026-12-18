import { isOwnMessage } from './messageOwnership';

test('aligns messages by sender identity for every role', () => {
  const message = { sender_id: 'vendor-1', sender_type: 'seller' };
  expect(isOwnMessage(message, 'vendor-1')).toBe(true);
  expect(isOwnMessage(message, 'buyer-1')).toBe(false);
  expect(isOwnMessage(message, 'vendor-2')).toBe(false);
});

test('missing sender or signed-in user never counts as an own message', () => {
  expect(isOwnMessage({}, undefined)).toBe(false);
  expect(isOwnMessage({ sender_id: 'buyer-1' }, null)).toBe(false);
});
