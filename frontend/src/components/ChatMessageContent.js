import React from 'react';
import './ChatMessageContent.css';

export function splitSupportMessage(content) {
  const text = String(content || '');
  const match = text.match(/^Catégorie\s*:\s*([^\n]+)\n((?:(?:Sujet|Commande)\s*:[^\n]*\n)*)\n([\s\S]*)$/i);
  if (!match) return { text };
  const details = match[2].split('\n').filter(Boolean).map(line => {
    const separator = line.indexOf(':');
    return { label: line.slice(0, separator).trim(), value: line.slice(separator + 1).trim() };
  });
  return { category: match[1].trim(), details, text: match[3] };
}

export default function ChatMessageContent({ content, support = false }) {
  const message = support ? splitSupportMessage(content) : { text: content };
  return <div className="chat-message-content">
    {message.category && <div className="chat-message-context">
      <span className="chat-message-category">{message.category}</span>
      {message.details.map(detail => <span key={detail.label} className="chat-message-detail">
        <strong>{detail.label}</strong> · {detail.value}
      </span>)}
    </div>}
    {message.text && <p>{message.text}</p>}
  </div>;
}
