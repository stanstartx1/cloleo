// Message alignment follows the signed-in participant, regardless of their role.
export const isOwnMessage = (message, userId) =>
  Boolean(userId && message?.sender_id && String(message.sender_id) === String(userId));
