import React from 'react';
import ChatAvatar from './ChatAvatar';
import SupportAvatar from './SupportAvatar';
import { conversationPhoto } from '../utils/profilePhotos';

export default function ChatParticipantAvatar({ conversation, user, senderId, name, fallbackPhoto, className }) {
  const otherIsCustomer = conversation?.seller_id === user?.id || conversation?.is_support_agent;
  const id = senderId || (otherIsCustomer ? conversation?.customer_id : conversation?.seller_id);
  if (conversation?.kind === 'support' && id && id !== conversation?.customer_id) {
    return <SupportAvatar className={className || 'h-9 w-9'} />;
  }
  const displayName = name || (id === user?.id ? user?.name : otherIsCustomer ? conversation?.customer_name : conversation?.seller_name);
  return <ChatAvatar userId={id} photo={conversation?.is_support_agent && id === conversation?.customer_id
      ? conversation.customer_avatar || fallbackPhoto : conversationPhoto(conversation, id, user, fallbackPhoto)}
    name={displayName} className={className} />;
}
