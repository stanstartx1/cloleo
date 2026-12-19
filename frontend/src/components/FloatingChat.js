import { scrollChatToBottom } from '../utils/chatScroll';
import ChatParticipantAvatar from './ChatParticipantAvatar';
import { publishProfilePhoto, publishConversationPhotos } from '../utils/profilePhotos';
import { isOwnMessage } from '../utils/messageOwnership';
import ChatImagePreview from './ChatImagePreview';
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import DraggableSupportButton from "./DraggableSupportButton";
import { MessageCircle, Send, X, Mic, Paperclip, Image as ImageIcon, FileText, Upload, Radio, Play, Pause } from "lucide-react";
import ChatMessageDeleteButton from "./ChatMessageDeleteButton";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";
import { useLocation, useNavigate } from "react-router-dom";

const ChatContext = createContext(null);
import { API_URL, WS_URL } from '../config/api';
import { createChatRealtime, createGlobalRealtime } from '../services/chatRealtime';
import notificationService from '../services/notificationService';
import { ConversationList, ConversationProduct, ConversationActivity, participantName } from './ConversationList';
import { useConversationActivity, useRemoteActivityExpiry, useActivityFallback } from '../hooks/useConversationActivity';
const API = API_URL;
const WS = WS_URL;

// Custom Audio Player Component (WhatsApp-style)
const CustomAudioPlayer = ({ audioUrl, duration }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration || 0);
  const audioRef = useRef(null);

  const handlePlayPause = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setTotalDuration(audioRef.current.duration);
    }
  };

  const handleSeek = (e) => {
    const seekTime = parseFloat(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = seekTime;
      setCurrentTime(seekTime);
    }
  };

  const formatTime = (time) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex items-center gap-2 w-full">
      <audio
        ref={audioRef}
        src={audioUrl}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={() => setIsPlaying(false)}
        className="hidden"
      />
      <button
        onClick={handlePlayPause}
        className="w-8 h-8 rounded-full bg-fuchsia-600 text-white flex items-center justify-center hover:bg-fuchsia-700 transition-colors flex-shrink-0"
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>
      <div className="flex-1 flex items-center gap-2">
        <input
          type="range"
          min="0"
          max={totalDuration || 100}
          value={currentTime}
          onChange={handleSeek}
          className="flex-1 h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
          style={{
            background: `linear-gradient(to right, #d946ef 0%, #d946ef ${(currentTime / (totalDuration || 1)) * 100}%, #e5e7eb ${(currentTime / (totalDuration || 1)) * 100}%, #e5e7eb 100%)`
          }}
        />
        <span className="text-xs text-gray-500 w-12 text-right flex-shrink-0">
          {formatTime(currentTime)} / {formatTime(totalDuration)}
        </span>
      </div>
    </div>
  );
};

export const ChatProvider = ({ children }) => {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const routeKey = useRef(location.key);
  routeKey.current = location.key;
  const previousRoute = useRef(location.key);
  const [isOpen, setIsOpen] = useState(false);
  const [supportOpening, setSupportOpening] = useState(false);
  const supportRequest = useRef(0);
  const conversationsRequest = useRef(null);
  const currentToken = useRef(token);
  currentToken.current = token;
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [authError, setAuthError] = useState(false); // Track auth errors to stop retries
  const [orderConversationId, setOrderConversationId] = useState(null); // For delivery conversations

  const startConversation = useCallback(async (productId, dropshippedProductId = null, metadata = {}) => {
    if (!token) return null;

    const payload = {};
    if (productId) payload.product_id = productId;
    if (dropshippedProductId) payload.dropshipped_product_id = dropshippedProductId;

    const response = await axios.post(`${API}/conversations/start`, payload, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const conversationId = response?.data?.id || response?.data?.conversationId;
    if (conversationId) {
      setIsOpen(true);
      setActiveConversationId(conversationId);
    }

    return {
      conversationId,
      productId,
      dropshippedProductId,
      metadata,
      openedAt: Date.now(),
    };
  }, [token]);

  const openConversation = useCallback((conversationId, conversation = null) => {
    if (!conversationId) return;
    supportRequest.current += 1;
    setSupportOpening(false);
    if (conversation) setConversations(prev => [conversation, ...prev.filter(c => c.id !== conversationId)]);
    setIsOpen(true);
    setActiveConversationId(conversationId);
  }, []);

  // Open delivery conversation for specific order
  const openOrderConversation = useCallback(async (orderId) => {
    if (!token || !orderId) return null;
    try {
      console.log('📱 [FLOATING CHAT] Opening delivery conversation for order:', orderId);
      const response = await axios.get(`${API}/chat/conversation/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const conversation = response.data?.conversation || response.data;
      if (conversation && conversation.id) {
        setOrderConversationId(conversation.id);
        setConversations(prev => [conversation, ...prev.filter(c => c.id !== conversation.id)]);
        setIsOpen(true);
        setActiveConversationId(conversation.id);
        console.log('✅ [FLOATING CHAT] Delivery conversation opened:', conversation.id);
        return conversation;
      }
    } catch (error) {
      console.error('❌ [FLOATING CHAT] Error opening delivery conversation:', error);
    }
    return null;
  }, [token]);

  const openChat = useCallback(() => {
    supportRequest.current += 1;
    setSupportOpening(false);
    setActiveConversationId(null);
    setIsOpen(true);
  }, []);
  const closeChat = useCallback(() => {
    supportRequest.current += 1;
    setSupportOpening(false);
    setIsOpen(false);
  }, []);

  // Navigation always dismisses the floating panel, including browser back/forward.
  useLayoutEffect(() => {
    if (previousRoute.current !== location.key) {
      previousRoute.current = location.key;
      closeChat();
    }
  }, [location.key, closeChat]);

  // On phones the panel owns the viewport. Preserve the page's scroll position
  // when dismissing it, without restoring an old position after navigation.
  useLayoutEffect(() => {
    if (!isOpen || !window.matchMedia) return;
    const media = window.matchMedia('(max-width: 1023px)');
    let unlock;
    const sync = () => {
      if (!media.matches) {
        unlock?.();
        unlock = null;
        return;
      }
      if (unlock) return;
      const body = document.body;
      const openedOn = routeKey.current;
      const y = window.scrollY;
      const previous = {
        position: body.style.position, top: body.style.top, left: body.style.left,
        right: body.style.right, width: body.style.width, overflow: body.style.overflow
      };
      Object.assign(body.style, {
        position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden'
      });
      unlock = () => {
        Object.assign(body.style, previous);
        if (routeKey.current === openedOn) window.scrollTo(0, y);
      };
    };
    sync();
    media.addEventListener('change', sync);
    return () => {
      media.removeEventListener('change', sync);
      unlock?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = event => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) closeChat();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeChat]);

  const openSupport = useCallback(async () => {
    if (!token) { navigate('/support'); return; }
    if (user?.role === 'admin' || user?.role === 'super_admin') {
      closeChat();
      navigate('/mes-messages');
      return;
    }
    const cached = conversations.find(c => c.kind === 'support' && c.customer_id === user?.id);
    if (cached) {
      openConversation(cached.id, cached);
      return;
    }
    const requestId = ++supportRequest.current;
    setActiveConversationId(null);
    setSupportOpening(true);
    setIsOpen(true);
    try {
      const { data } = await axios.post(`${API}/conversations/support`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (requestId !== supportRequest.current) return;
      openConversation(data.id, { ...data, other_party_name: 'Support Cloléo' });
    } catch (error) {
      if (requestId !== supportRequest.current) return;
      setIsOpen(false);
      toast.error(error.response?.data?.detail || 'Impossible d’ouvrir le support');
    } finally {
      if (requestId === supportRequest.current) setSupportOpening(false);
    }
  }, [token, user?.role, user?.id, conversations, navigate, openConversation, closeChat]);

  const fetchConversations = useCallback(async () => {
    if (!token || authError) return null;
    if (conversationsRequest.current?.token === token) return conversationsRequest.current.promise;
    const promise = (async () => {
      try {
        const response = await axios.get(`${API}/conversations`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (currentToken.current !== token) return null;
        const list = Array.isArray(response.data) ? response.data : (response.data?.conversations || []);
        publishConversationPhotos(list);
        setConversations(prev => [...list, ...prev.filter(c => c.order_id && !list.some(item => item.id === c.id))]);
        setUnreadCount(list.reduce((sum, c) => sum + (Number(c.unread_count) || 0), 0));
        return list;
      } catch (error) {
        if (currentToken.current !== token) return null;
        if (error.response?.status === 401) setAuthError(true);
        else console.error('Error loading conversations:', error);
        return null;
      }
    })();
    conversationsRequest.current = { token, promise };
    try { return await promise; }
    finally {
      if (conversationsRequest.current?.promise === promise) conversationsRequest.current = null;
    }
  }, [token, authError]);

  useEffect(() => {
    setConversations([]);
    setUnreadCount(0);
    setAuthError(false);
    closeChat();
  }, [token, closeChat]);

  useEffect(() => {
    if (token) fetchConversations();
  }, [token, fetchConversations]);

  // Fetch delivery conversation for specific order
  const fetchOrderConversation = useCallback(async (orderId) => {
    if (!token || !orderId) return null;
    try {
      console.log('📱 [FLOATING CHAT] Fetching delivery conversation for order:', orderId);
      const response = await axios.get(`${API}/chat/conversation/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const conversation = response.data?.conversation || response.data;
      if (conversation && conversation.id) {
        setOrderConversationId(conversation.id);
        // Add to conversations list if not already there
        setConversations(prev => {
          const exists = prev.find(c => c.id === conversation.id);
          if (!exists) {
            return [conversation, ...prev];
          }
          return prev;
        });
        console.log('✅ [FLOATING CHAT] Delivery conversation fetched:', conversation.id);
        return conversation;
      }
    } catch (error) {
      console.error('❌ [FLOATING CHAT] Error fetching delivery conversation:', error);
    }
    return null;
  }, [token]);

  useEffect(() => {
    if (!isOpen || supportOpening) return;
    fetchConversations();
  }, [isOpen, supportOpening, fetchConversations]);

  // Global WebSocket connection for receiving messages even when chat is closed
  useEffect(() => {
    if (!token || !user?.id) return;
    
    // Try WebSocket connection, fall back to polling if it fails
    let wsCleanup;
    let pollingInterval;
    
    try {
      wsCleanup = createGlobalRealtime({
        token,
        onReconnect: () => fetchConversations(),
        onEvent: (event) => {
          if (event.type === 'profile_photo_updated') {
            publishProfilePhoto(event.user_id, event.profile_photo);
          }
          if (event.type === 'new_message') {
            // Refresh conversations to update unread counts
            fetchConversations();
            
            // Show notification if message is not from current user
            if (event.message?.sender_id !== user.id) {
              const senderName = event.message?.sender_name || event.message?.sender_type === 'seller' ? 'Vendeur' : 'Client';
              
              // Show toast notification
              toast.info(`Nouveau message de ${senderName}`, {
                action: {
                  label: 'Voir',
                  onClick: () => {
                    setIsOpen(true);
                    if (event.conversation_id) {
                      setActiveConversationId(event.conversation_id);
                    } else if (event.order_id) {
                      // For delivery messages, use order_id to open conversation
                      openOrderConversation(event.order_id);
                    }
                  }
                }
              });
              
              // Show browser notification (if permission granted)
              notificationService.showNotification(`Nouveau message de ${senderName}`, {
                body: event.message?.content || event.message?.text || 'Message',
                icon: '/logo192.png',
                badge: '/badge72.png',
                tag: `chat-${event.conversation_id || event.order_id}`,
                requireInteraction: false,
                onClick: () => {
                  setIsOpen(true);
                  if (event.conversation_id) {
                    setActiveConversationId(event.conversation_id);
                  } else if (event.order_id) {
                    openOrderConversation(event.order_id);
                  }
                  window.focus();
                }
              });
            }
          }
          
          // Handle delivery chat messages
          if (event.type === 'chat_notification' && event.message) {
            fetchConversations();
            
            if (event.message?.sender_id !== user.id) {
              const senderName = event.message?.sender_name || 'Livreur';
              
              toast.info(`Nouveau message de ${senderName}`, {
                action: {
                  label: 'Voir',
                  onClick: () => {
                    setIsOpen(true);
                    if (event.order_id) {
                      openOrderConversation(event.order_id);
                    }
                  }
                }
              });
              
              notificationService.showNotification(`Nouveau message de ${senderName}`, {
                body: event.message?.content || 'Message',
                icon: '/logo192.png',
                badge: '/badge72.png',
                tag: `delivery-chat-${event.order_id}`,
                requireInteraction: false,
                onClick: () => {
                  setIsOpen(true);
                  if (event.order_id) {
                    openOrderConversation(event.order_id);
                  }
                  window.focus();
                }
              });
            }
          }
        },
        onStatusChange: (connected) => {
          console.log('Global WebSocket connection:', connected ? 'connected' : 'disconnected');
          
          if (connected && pollingInterval) {
            clearInterval(pollingInterval);
            pollingInterval = null;
          }
          // Fall back to polling until the connection returns.
          if (!connected && !pollingInterval) {
            console.log('WebSocket failed, falling back to polling');
            pollingInterval = setInterval(() => {
              fetchConversations();
            }, 10000); // Poll every 10 seconds
          }
        }
      });
    } catch (error) {
      console.error('WebSocket initialization failed, using polling:', error);
      // Fall back to polling immediately
      pollingInterval = setInterval(() => {
        fetchConversations();
      }, 10000);
    }
    
    return () => {
      if (wsCleanup) wsCleanup();
      if (pollingInterval) clearInterval(pollingInterval);
    };
  }, [token, user?.id, fetchConversations, openOrderConversation]);

  const value = useMemo(
    () => ({
      isOpen,
      supportOpening,
      conversations,
      activeConversationId,
      unreadCount,
      orderConversationId,
      startConversation,
      openConversation,
      openOrderConversation,
      openChat,
      openSupport,
      closeChat,
      refreshConversations: fetchConversations,
      fetchOrderConversation,
      setConversations,
      setActiveConversationId,
    }),
    [isOpen, supportOpening, conversations, activeConversationId, unreadCount, orderConversationId, startConversation, openConversation, openOrderConversation, openChat, openSupport, closeChat, fetchConversations, fetchOrderConversation]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};

export const useChat = () => {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    return {
      isOpen: false,
      conversations: [],
      activeConversationId: null,
      unreadCount: 0,
      orderConversationId: null,
      startConversation: async () => null,
      openConversation: () => {},
      openOrderConversation: async () => null,
      openChat: () => {},
      openSupport: () => {},
      closeChat: () => {},
      refreshConversations: async () => {},
      fetchOrderConversation: async () => null,
      setConversations: () => {},
      setActiveConversationId: () => {},
    };
  }
  return ctx;
};

const FloatingChat = () => {
  const location = useLocation();
  const { user, token, isAuthenticated } = useAuth();
  const { isOpen, supportOpening, closeChat, conversations, activeConversationId, openConversation, openSupport, refreshConversations, setActiveConversationId, unreadCount, orderConversationId } = useChat();
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [showMediaMenu, setShowMediaMenu] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [typingUsers, setTypingUsers] = useState([]);
  const [recordingUsers, setRecordingUsers] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const listEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const audioInputRef = useRef(null);
  const documentInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordingIntervalRef = useRef(null);
  const audioChunksRef = useRef([]);
  const typingTimeoutRef = useRef(null);
  const discardRecordingRef = useRef(false);

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;
  const activeOrderId = activeConversation?.order_id || (activeConversationId?.startsWith('order_chat_') ? activeConversationId.slice('order_chat_'.length) : null);
  const { notifyTyping, stopTyping } = useConversationActivity(activeConversationId, token, isRecording, activeOrderId);
  useRemoteActivityExpiry(activeConversationId, typingUsers, recordingUsers, setTypingUsers, setRecordingUsers);
  useActivityFallback(activeConversationId, token, isRealtimeConnected, setTypingUsers, setRecordingUsers, activeOrderId);
  const loadMessages = useCallback(async (forceReload = false) => {
    if (!token || !activeConversationId) return;
    setLoadingMessages(true);
    try {
      // Check if this is a delivery conversation (order_chat format)
      const isDeliveryConversation = Boolean(activeOrderId);
      
      let response;
      if (isDeliveryConversation) {
        // For delivery conversations, use the delivery chat endpoint
        const orderId = activeOrderId;
        response = await axios.get(`${API}/chat/conversation/${orderId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else {
        // For product conversations, use the regular endpoint
        response = await axios.get(`${API}/conversations/${activeConversationId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      
      const newMessages = response.data?.messages || [];
      
      // On force reload, replace all messages
      if (forceReload) {
        setMessages(newMessages);
      } else {
        // Merge messages intelligently - only add new messages, don't replace all
        setMessages(prev => {
          const existingIds = new Set(prev.map(m => m.id));
          const newMessagesToAdd = newMessages.filter(m => !existingIds.has(m.id));
          
          // If we have existing messages, only add new ones
          if (prev.length > 0) {
            return [...prev, ...newMessagesToAdd];
          }
          
          // First load, use all messages
          return newMessages;
        });
      }
    } catch (error) {
      console.error("Error loading messages:", error);
      toast.error("Impossible de charger les messages");
    } finally {
      setLoadingMessages(false);
    }
  }, [token, activeConversationId, activeOrderId]);

  useEffect(() => {
    if (!isOpen || !activeConversationId) return;
    loadMessages(true); // Force reload on open
  }, [isOpen, activeConversationId]);

  // Order conversations use the order room and its activity events.
  useEffect(() => {
    if (!isOpen || !token || !activeOrderId) return undefined;
    return createChatRealtime({
      conversationId: activeOrderId, token, isOrderChat: true,
      onStatusChange: setIsRealtimeConnected,
      onReconnect: () => loadMessages(false),
      onEvent: event => {
        if (event.type === 'new_message' && event.message) {
          setMessages(prev => prev.some(m => m.id === event.message.id) ? prev : [...prev.filter(m => !m.is_optimistic || m.sender_id !== event.message.sender_id), event.message]);
          return;
        }
        if (event.user_id === user?.id) return;
        const participant = { id: event.user_id, name: event.user_name || 'Votre interlocuteur' };
        if (event.type === 'typing_status') setTypingUsers(event.is_typing ? [participant] : []);
        if (event.type === 'voice_recording_status') setRecordingUsers(event.is_recording ? [participant] : []);
      }
    });
  }, [isOpen, token, activeOrderId, user?.id, loadMessages]);

  // HTTP polling for messages (backup if WebSocket fails)
  useEffect(() => {
    if (!isOpen || !activeConversationId || isRealtimeConnected) return;

    // Poll for new messages every 5 seconds for delivery conversations
    const pollingInterval = setInterval(() => {
      loadMessages(false); // Don't force reload, just merge new messages
      refreshConversations();
    }, 5000); // Poll every 5 seconds for faster delivery communication
    
    return () => clearInterval(pollingInterval);
  }, [isOpen, activeConversationId, isRealtimeConnected, loadMessages, refreshConversations]);

  useEffect(() => {
    scrollChatToBottom(listEndRef.current);
  }, [messages]);

  const handleMessageDeleted = useCallback((messageId) => {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    refreshConversations();
  }, [refreshConversations]);

  const handleDeleteConversation = async (conversationId, e) => {
    e.stopPropagation(); // Prevent selecting the conversation when clicking delete
    
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette conversation et tous ses messages ?')) {
      return;
    }

    try {
      await axios.delete(`${API}/conversations/${conversationId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      // If the deleted conversation was selected, clear selected conversation and messages
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }

      // Refresh conversations to remove deleted one from list
      refreshConversations();
    } catch (error) {
      console.error('Error deleting conversation:', error);
      toast.error('Erreur lors de la suppression de la conversation');
    }
  };

  // Media upload handlers
  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !activeConversationId) return;

    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post(
        activeOrderId ? `${API}/chat/conversation/${activeOrderId}/upload?message_type=image` : `${API}/conversations/${activeConversationId}/upload-image`,
        formData,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
      );

      setMessages(prev => [...prev, response.data.message]);
      refreshConversations();
    } catch (error) {
      console.error('Error uploading image:', error);
      toast.error('Erreur lors de l\'envoi de l\'image');
    } finally {
      setUploadingFile(false);
      fileInputRef.current.value = '';
    }
  };

  const handleDocumentUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !activeConversationId) return;

    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post(
        `${API}/conversations/${activeConversationId}/upload-document`,
        formData,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
      );

      setMessages(prev => [...prev, response.data.message]);
      refreshConversations();
    } catch (error) {
      console.error('Error uploading document:', error);
      toast.error('Erreur lors de l\'envoi du document');
    } finally {
      setUploadingFile(false);
      documentInputRef.current.value = '';
    }
  };

  const handleAudioUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !activeConversationId) return;

    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post(
        activeOrderId ? `${API}/chat/conversation/${activeOrderId}/upload?message_type=audio` : `${API}/conversations/${activeConversationId}/upload-audio`,
        formData,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
      );

      setMessages(prev => [...prev, response.data.message]);
      refreshConversations();
    } catch (error) {
      console.error('Error uploading audio:', error);
      toast.error('Erreur lors de l\'envoi de l\'audio');
    } finally {
      setUploadingFile(false);
      audioInputRef.current.value = '';
    }
  };

  // Audio recording functionality
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];
      
      mediaRecorderRef.current.ondataavailable = (e) => {
        audioChunksRef.current.push(e.data);
      };
      
      mediaRecorderRef.current.onstop = async () => {
        if (discardRecordingRef.current) {
          discardRecordingRef.current = false;
          stream.getTracks().forEach(track => track.stop());
          audioChunksRef.current = [];
          return;
        }
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioFile = new File([audioBlob], 'recording.webm', { type: 'audio/webm' });
        
        setUploadingFile(true);
        const formData = new FormData();
        formData.append('file', audioFile);
        formData.append('duration', recordingTime);
        
        try {
          const response = await axios.post(
            activeOrderId ? `${API}/chat/conversation/${activeOrderId}/upload?message_type=audio` : `${API}/conversations/${activeConversationId}/upload-audio`,
            formData,
            { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
          );
          
          setMessages(prev => [...prev, response.data.message]);
          refreshConversations();
        } catch (error) {
          console.error('Error uploading recording:', error);
          toast.error('Erreur lors de l\'envoi du message vocal');
        } finally {
          setUploadingFile(false);
        }
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
        audioChunksRef.current = [];
      };
      
      mediaRecorderRef.current.start();
      discardRecordingRef.current = false;
      setIsRecording(true);
      setRecordingTime(0);
      
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
      
    } catch (error) {
      console.error('Error starting recording:', error);
      toast.error('Impossible d\'accéder au microphone');
      throw error;
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
      setRecordingTime(0);
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      discardRecordingRef.current = true;
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
      setRecordingTime(0);
      audioChunksRef.current = [];
      toast.info('Enregistrement annulé');
    }
  };

  const formatRecordingTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeConversationId || !token) return;
    const content = newMessage.trim();
    setNewMessage("");
    
    // Stop typing indicator
    stopTyping();
    
    // Optimistic update
    const optimisticMessage = {
      id: `temp-${Date.now()}`,
      content: content,
      sender_id: user?.id,
      sender_type: 'customer',
      created_at: new Date().toISOString(),
      is_read: false,
      is_optimistic: true
    };
    setMessages(prev => [...prev, optimisticMessage]);
    
    try {
      // Check if this is a delivery conversation
      const isDeliveryConversation = Boolean(activeOrderId);
      
      const response = isDeliveryConversation
        ? await axios.post(`${API}/chat/send`, { order_id: activeOrderId, content, message_type: 'text' }, { headers: { Authorization: `Bearer ${token}` } })
        : await axios.post(`${API}/conversations/${activeConversationId}/messages`, { content }, { headers: { Authorization: `Bearer ${token}` } });
      const saved = response.data?.message || response.data;
      if (saved?.id) {
        setMessages(prev => {
          const withoutPending = prev.filter(m => m.id !== optimisticMessage.id);
          return withoutPending.some(m => m.id === saved.id) ? withoutPending : [...withoutPending, saved];
        });
      }
      refreshConversations();
    } catch (error) {
      setMessages(prev => prev.filter(m => m.id !== optimisticMessage.id));
      setNewMessage(content);
      toast.error("Erreur lors de l'envoi");
    }
  };
  
  const handleTyping = (e) => {
    setNewMessage(e.target.value);
    notifyTyping(e.target.value);
  };

  // Authenticated WebSocket provides immediate message, typing and recording events.
  useEffect(() => {
    if (!isOpen || !activeConversationId || !token || activeOrderId) return undefined;
    return createChatRealtime({
      conversationId: activeConversationId,
      token,
      onStatusChange: setIsRealtimeConnected,
      onReconnect: () => loadMessages(false),
      onEvent: (event) => {
        // Handle new messages from any conversation
        if (event.type === 'new_message' && event.message) {
          // If message is for current conversation, add it
          if (event.conversation_id === activeConversationId || !event.conversation_id) {
            setMessages(prev => {
              // If message already exists, don't add duplicate
              if (prev.some(message => message.id === event.message.id)) {
                return prev;
              }
              // If this is our own message, replace optimistic message
              if (event.message.sender_id === user?.id) {
                const optimisticIndex = prev.findIndex(m => m.is_optimistic && m.sender_id === user?.id);
                if (optimisticIndex >= 0) {
                  const newMessages = [...prev];
                  newMessages[optimisticIndex] = event.message;
                  return newMessages;
                }
              }
              return [...prev, event.message];
            });
            if (event.message.sender_id !== user?.id) {
              setTypingUsers([]);
              setRecordingUsers([]);
            }
          }
          // Always refresh conversations to update unread counts
          refreshConversations();
          return;
        }
        if (event.type === 'message_deleted' && event.message_id) {
          setMessages(prev => prev.filter(message => message.id !== event.message_id));
          return;
        }
        // Don't show own typing/recording indicators
        if (event.user_id === user?.id) return;
        
        // Handle typing status - show if it's for the current conversation
        if (event.type === 'typing_status') {
          if (event.conversation_id === activeConversationId || !event.conversation_id) {
            const participant = { id: event.user_id, name: activeConversation?.other_party_name || activeConversation?.seller_name || 'Votre interlocuteur' };
            setTypingUsers(event.is_typing ? [participant] : []);
          }
          return;
        }
        
        // Handle voice recording status - show if it's for the current conversation
        if (event.type === 'voice_recording_status') {
          if (event.conversation_id === activeConversationId || !event.conversation_id) {
            const participant = { id: event.user_id, name: activeConversation?.other_party_name || activeConversation?.seller_name || 'Votre interlocuteur' };
            setRecordingUsers(event.is_recording ? [participant] : []);
          }
          return;
        }
      },
    });
  }, [isOpen, activeConversationId, token, user?.id, activeConversation?.other_party_name, activeConversation?.seller_name, activeOrderId, refreshConversations, loadMessages]);

  // Fallback for networks that block WebSocket connections.
  // Disabled for now due to Apache WebSocket configuration issues
  // useEffect(() => {
  //   if (!isOpen || !activeConversationId || !token || isRealtimeConnected) return;
  //   
  //   const pollInterval = setInterval(async () => {
  //     try {
  //       const [typingResponse, recordingResponse] = await Promise.all([
  //         axios.get(`${API}/conversations/${activeConversationId}/typing-users`, {
  //           headers: { Authorization: `Bearer ${token}` }
  //         }),
  //         axios.get(`${API}/conversations/${activeConversationId}/voice-recording-users`, {
  //           headers: { Authorization: `Bearer ${token}` }
  //         })
  //       ]);
  //       
  //       setTypingUsers(typingResponse.data?.typing_users || []);
  //       setRecordingUsers(recordingResponse.data?.recording_users || []);
  //     } catch (error) {
  //       console.error('Error polling status:', error);
  //     }
  //   }, 3000);
  //   
  //   return () => clearInterval(pollInterval);
  // }, [isOpen, activeConversationId, token, isRealtimeConnected]);

  if (!isOpen) {
    return (
      <DraggableSupportButton onOpen={openSupport} routeKey={location.key} />
    );
  }

  return (
    <div className="floating-chat-panel fixed inset-x-0 top-0 bottom-[4.5rem] z-[90] flex flex-col overflow-hidden bg-white shadow-2xl lg:inset-auto lg:bottom-4 lg:right-4 lg:h-[75vh] lg:max-h-[620px] lg:w-[420px] lg:rounded-2xl lg:border lg:border-slate-200">
      {activeConversationId && <div className="h-12 shrink-0 bg-[#111c2d] text-white flex items-center justify-between px-4">
        <div className="flex items-center gap-2 font-semibold">
          <MessageCircle className="w-4 h-4" />
          Messagerie
        </div>
        <Button variant="ghost" size="icon" className="text-white hover:bg-white/20" onClick={closeChat}>
          <X className="w-4 h-4" />
        </Button>
      </div>}

      <div className="flex min-h-0 flex-1 flex-col">
        {supportOpening ? (
          <div className="flex h-full flex-col bg-[#111c2d] text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-700 p-4">
              <span className="font-semibold">Support Cloléo</span>
              <button type="button" onClick={closeChat} aria-label="Fermer le support"><X className="h-5 w-5" /></button>
            </div>
            <div role="status" className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-300">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-500 border-t-orange-400" /> Ouverture du support…
            </div>
          </div>
        ) : !activeConversationId ? (
          <ConversationList conversations={conversations} userId={user?.id} onSelect={c => openConversation(c.id)} onDelete={handleDeleteConversation}
            headerAction={<button type="button" onClick={closeChat} className="rounded-lg p-2 text-slate-300 hover:bg-white/10" aria-label="Fermer la messagerie"><X className="h-5 w-5" /></button>} />
        ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-12 items-center gap-3 border-b border-slate-200 px-3">
            <button type="button" onClick={() => { stopTyping(); setActiveConversationId(null); }} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Retour aux conversations">←</button>
            <ChatParticipantAvatar conversation={activeConversation} user={user} name={participantName(activeConversation, user?.id)} />
            <span className="min-w-0 truncate font-semibold text-slate-900">{participantName(activeConversation, user?.id)}</span>
          </div>
          <ConversationProduct conversation={activeConversation} userId={user?.id} onNavigate={closeChat} />
              <ConversationActivity typingUsers={typingUsers} recordingUsers={recordingUsers} />
          <div data-chat-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-3 space-y-2 bg-white">
            {loadingMessages ? (
              <p className="text-xs text-slate-500">Chargement...</p>
            ) : messages.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun message</p>
            ) : (
              <>
                {messages.map((m) => {
                  const isOwn = isOwnMessage(m, user?.id);
                  return (
                    <div
                      key={m.id}
                      className={`flex items-end gap-1 max-w-[85%] ${
                        isOwn ? "ml-auto flex-row-reverse" : "ml-0"
                      }`}
                    >
                      <ChatParticipantAvatar conversation={activeConversation} user={user} senderId={m.sender_id}
                        name={m.sender_name} className="h-7 w-7 text-xs" />
                      <div
                        className={`${(m.media_type || m.message_type) === 'image' && !m.content && !m.text ? 'text-xs' : 'px-3 py-2 rounded-xl text-xs'} ${
                          (m.media_type || m.message_type) === 'image' && !m.content && !m.text ? '' : isOwn ? "bg-fuchsia-600 text-white" : "bg-slate-100 text-slate-800"
                        }`}
                      >
                        {(m.media_type || m.message_type) === 'image' && (
                          <ChatImagePreview src={m.file_url || m.attachment} />
                        )}
                        {m.media_type === 'document' && (
                          <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg border border-blue-200">
                            <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                              <FileText className="w-4 h-4 text-blue-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-blue-900 truncate">{m.file_name}</p>
                              <p className="text-[10px] text-blue-600">
                                {m.file_size ? `${(m.file_size / 1024).toFixed(1)} KB` : 'Document'}
                              </p>
                            </div>
                            <a 
                              href={m.file_url} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 px-2 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-xs font-medium"
                            >
                              <FileText className="w-3 h-3" />
                              Télécharger
                            </a>
                          </div>
                        )}
                        {(m.media_type || m.message_type) === 'audio' && (
                          <div className="space-y-1">
                            <CustomAudioPlayer audioUrl={m.file_url || m.attachment} duration={m.duration} />
                          </div>
                        )}
                        {m.content || m.text}
                      </div>
                      {isOwn && activeConversationId && (
                        <ChatMessageDeleteButton
                          token={token}
                          conversationId={activeConversationId}
                          messageId={m.id}
                          onDeleted={handleMessageDeleted}
                          className={
                            isOwn
                              ? "text-fuchsia-200 hover:text-white"
                              : "text-slate-400 hover:text-red-500"
                          }
                          disabled={String(m.id).startsWith("temp-")}
                        />
                      )}
                    </div>
                  );
                })}
              </>
            )}
            <div ref={listEndRef} />
          </div>

          <form onSubmit={handleSend} className="p-2 border-t border-slate-200">
            <div className="flex items-center gap-2">
              <div className="relative">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowMediaMenu(!showMediaMenu)}
                  className="h-9 w-9 text-slate-500 hover:text-slate-700"
                >
                  <Upload className="w-4 h-4" />
                </Button>
                
                {showMediaMenu && (
                  <div className="absolute bottom-10 left-0 bg-white rounded-lg shadow-lg border border-slate-200 py-1 z-10 min-w-[140px]">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        fileInputRef.current?.click();
                        setShowMediaMenu(false);
                      }}
                      className="w-full justify-start"
                    >
                      <ImageIcon className="w-4 h-4 mr-2" />
                      Image
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        documentInputRef.current?.click();
                        setShowMediaMenu(false);
                      }}
                      className="w-full justify-start"
                    >
                      <FileText className="w-4 h-4 mr-2" />
                      Document
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        audioInputRef.current?.click();
                        setShowMediaMenu(false);
                      }}
                      className="w-full justify-start"
                    >
                      <Radio className="w-4 h-4 mr-2" />
                      Audio
                    </Button>
                    <div className="border-t pt-1">
                      {isRecording ? (
                        <div className="space-y-1 px-2">
                          <div className="text-center text-xs font-medium text-fuchsia-600">
                            {formatRecordingTime(recordingTime)}
                          </div>
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={cancelRecording}
                              className="flex-1 justify-start text-xs text-red-600"
                            >
                              Annuler
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={stopRecording}
                              className="flex-1 justify-start text-xs text-green-600"
                            >
                              Envoyer
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={startRecording}
                          className="w-full justify-start"
                        >
                          <Mic className="w-4 h-4 mr-2" />
                          Enregistrer
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
              
                      <Input
                        value={newMessage}
                        onChange={handleTyping}
                        placeholder="Écrire un message..."
                        className="h-9 text-sm flex-1"
                      />
              <Button type="submit" size="icon" className="h-9 w-9 bg-fuchsia-600 hover:bg-fuchsia-700" disabled={uploadingFile}>
                {uploadingFile ? (
                  <div className="w-4 h-4 border-2 border-fuchsia-200 border-t-fuchsia-600 rounded-full animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </Button>
            </div>
            
            {/* Hidden file inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <input
              ref={documentInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.txt"
              onChange={handleDocumentUpload}
              className="hidden"
            />
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              onChange={handleAudioUpload}
              className="hidden"
            />
          </form>
        </div>
        )}
      </div>
    </div>
  );
};

export default FloatingChat;
