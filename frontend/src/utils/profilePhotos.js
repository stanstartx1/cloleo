import { useSyncExternalStore } from 'react';

const photos = new Map();
const listeners = new Set();
let revision = 0;
const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const snapshot = () => revision;

export function publishProfilePhoto(id, photo) {
  if (!id || (photos.has(id) && photos.get(id) === photo)) return;
  photos.set(id, photo);
  revision += 1;
  listeners.forEach(listener => listener());
}

export function useProfilePhoto(id, fallback) {
  useSyncExternalStore(subscribe, snapshot, snapshot);
  return photos.has(id) ? photos.get(id) : fallback;
}

export function conversationPhoto(conversation, id, user, fallback) {
  if (id && id === user?.id) return user.profile_photo;
  if (id && id === conversation?.customer_id) return conversation.customer_avatar;
  if (id && id === conversation?.seller_id) return conversation.seller_avatar;
  return fallback;
}

export function publishConversationPhotos(conversations) {
  for (const conversation of conversations || []) {
    for (const role of ['customer', 'seller', 'driver']) {
      if (Object.prototype.hasOwnProperty.call(conversation, `${role}_avatar`)) {
        publishProfilePhoto(conversation[`${role}_id`], conversation[`${role}_avatar`]);
      }
    }
  }
}
