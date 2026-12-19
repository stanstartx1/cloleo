import React, { useState } from 'react';
import ChatImagePreview from './ChatImagePreview';
import { useProfilePhoto } from '../utils/profilePhotos';

export default function ChatAvatar({ userId, photo, name, className = 'h-9 w-9' }) {
  const currentPhoto = useProfilePhoto(userId, photo);
  const [failedPhoto, setFailedPhoto] = useState(null);
  const size = `inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`;
  if (!currentPhoto || failedPhoto === currentPhoto) {
    return <span className={`${size} bg-gradient-to-br from-purple-600 to-orange-500 font-semibold text-white`}
      aria-label={name || 'Profil'}>{(name || '?').trim().charAt(0).toUpperCase()}</span>;
  }
  return <span className={size}>
    <ChatImagePreview src={currentPhoto} alt={`Photo de profil de ${name || 'l’interlocuteur'}`}
      avatar onImageError={() => setFailedPhoto(currentPhoto)} />
  </span>;
}
