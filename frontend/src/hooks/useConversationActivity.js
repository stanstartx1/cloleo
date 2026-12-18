import { useCallback, useEffect, useRef } from 'react';
import axios from 'axios';
import { API_URL } from '../config/api';

// Refresh activity while it continues, and clear it after inactivity or navigation.
export function useConversationActivity(conversationId, token, recording = false, orderId = null) {
  const timer = useRef(null);
  const lastTyping = useRef(0);
  const send = useCallback((kind, value) => {
    if (!conversationId || !token) return;
    const payload = kind === 'typing' ? { is_typing: value } : { is_recording: value };
    const base = orderId ? `${API_URL}/chat/conversation/${orderId}` : `${API_URL}/conversations/${conversationId}`;
    axios.post(`${base}/${kind}`, payload, {
      headers: { Authorization: `Bearer ${token}` }
    }).catch(() => {});
  }, [conversationId, token, orderId]);
  const stopTyping = useCallback(() => {
    clearTimeout(timer.current);
    if (lastTyping.current) send('typing', false);
    lastTyping.current = 0;
  }, [send]);
  const notifyTyping = useCallback((text) => {
    if (!text?.trim()) { stopTyping(); return; }
    const now = Date.now();
    if (!lastTyping.current || now - lastTyping.current > 2000) {
      send('typing', true);
      lastTyping.current = now;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(stopTyping, 2500);
  }, [send, stopTyping]);
  useEffect(() => () => stopTyping(), [stopTyping]);
  useEffect(() => {
    if (!recording || !conversationId || !token) return undefined;
    send('voice-recording', true);
    const interval = setInterval(() => send('voice-recording', true), 10000);
    return () => { clearInterval(interval); send('voice-recording', false); };
  }, [recording, conversationId, token, send]);
  return { notifyTyping, stopTyping };
}

export function useRemoteActivityExpiry(conversationId, typingUsers, recordingUsers, setTypingUsers, setRecordingUsers) {
  useEffect(() => {
    setTypingUsers([]);
    setRecordingUsers([]);
  }, [conversationId, setTypingUsers, setRecordingUsers]);
  useEffect(() => {
    if (!typingUsers.length) return undefined;
    const timer = setTimeout(() => setTypingUsers([]), 10000);
    return () => clearTimeout(timer);
  }, [typingUsers, setTypingUsers]);
  useEffect(() => {
    if (!recordingUsers.length) return undefined;
    const timer = setTimeout(() => setRecordingUsers([]), 35000);
    return () => clearTimeout(timer);
  }, [recordingUsers, setRecordingUsers]);
}

// Keep activity visible while the live connection is reconnecting.
export function useActivityFallback(conversationId, token, connected, setTypingUsers, setRecordingUsers, orderId = null) {
  useEffect(() => {
    if (!conversationId || !token || connected || orderId) return undefined;
    let cancelled = false;
    let pending = false;
    const poll = async () => {
      if (pending) return;
      pending = true;
      try {
        const options = { headers: { Authorization: `Bearer ${token}` } };
        const results = await Promise.allSettled([
          axios.get(`${API_URL}/conversations/${conversationId}/typing-users`, options),
          axios.get(`${API_URL}/conversations/${conversationId}/voice-recording-users`, options)
        ]);
        if (cancelled) return;
        if (results[0].status === 'fulfilled') setTypingUsers(results[0].value.data?.typing_users || []);
        if (results[1].status === 'fulfilled') setRecordingUsers(results[1].value.data?.recording_users || []);
      } finally {
        pending = false;
      }
    };
    poll();
    const timer = setInterval(poll, 3000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [conversationId, token, connected, setTypingUsers, setRecordingUsers, orderId]);
}
