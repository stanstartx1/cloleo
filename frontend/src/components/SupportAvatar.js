import React from 'react';
import supportImage from '../assets/support-cloleo.jpeg';

export default function SupportAvatar({ className = 'h-9 w-9' }) {
  return <img src={supportImage} alt="" aria-hidden="true" draggable={false}
    className={`inline-block shrink-0 rounded-full object-cover ${className}`} />;
}
