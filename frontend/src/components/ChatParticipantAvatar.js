import React from 'react';
import ChatAvatar from './ChatAvatar';
import { conversationPhoto } from '../utils/profilePhotos';

export default function ChatParticipantAvatar({ conversation, user, senderId, name, fallbackPhoto, className }) {
  const otherIsCustomer = conversation?.seller_id === user?.id;
  const id = senderId || (otherIsCustomer ? conversation?.customer_id : conversation?.seller_id);
  const displayName = name || (id === user?.id ? user?.name : otherIsCustomer ? conversation?.customer_name : conversation?.seller_name);
  return <ChatAvatar userId={id} photo={conversationPhoto(conversation, id, user, fallbackPhoto)}
    name={displayName} className={className} />;
}
