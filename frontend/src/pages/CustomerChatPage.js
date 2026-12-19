import { publishConversationPhotos } from '../utils/profilePhotos';
import ChatParticipantAvatar from '../components/ChatParticipantAvatar';
import { isOwnMessage } from '../utils/messageOwnership';
import ChatImagePreview from '../components/ChatImagePreview';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { 
  MessageCircle, Send, X, Store, ArrowLeft, Search, LogOut,
  Image as ImageIcon, Clock, Check, CheckCheck, ChevronRight, Tag,
  FileText, Mic, Paperclip, Upload, Radio, Play, Pause
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useChat } from '../components/FloatingChat';
import { toast } from 'sonner';
import ChatMessageDeleteButton from '../components/ChatMessageDeleteButton';

import { API_BASE, API_URL } from '../config/api';
import { createChatRealtime } from '../services/chatRealtime';
import notificationService from '../services/notificationService';
import { ConversationList, ConversationProduct, ConversationActivity, participantName } from '../components/ConversationList';
import { useConversationActivity, useRemoteActivityExpiry, useActivityFallback } from '../hooks/useConversationActivity';
const API = API_URL;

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
        className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center hover:bg-purple-700 transition-colors flex-shrink-0"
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
            background: `linear-gradient(to right, #9333ea 0%, #9333ea ${(currentTime / (totalDuration || 1)) * 100}%, #e5e7eb ${(currentTime / (totalDuration || 1)) * 100}%, #e5e7eb 100%)`
          }}
        />
        <span className="text-xs text-gray-500 w-12 text-right flex-shrink-0">
          {formatTime(currentTime)} / {formatTime(totalDuration)}
        </span>
      </div>
    </div>
  );
};


const CustomerChatPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, token, isAuthenticated, logout, loading: authLoading } = useAuth();
  
  const { conversations: cachedConversations, refreshConversations } = useChat();
  const [conversations, setConversations] = useState(() => cachedConversations.filter(c =>
    user?.id && (c.customer_id === user.id || c.seller_id === user.id)));

  const conversationsRef = useRef(conversations);
  useEffect(() => { conversationsRef.current = conversations; }, [conversations]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(() => cachedConversations.length === 0);
  const [sending, setSending] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showMediaMenu, setShowMediaMenu] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [typingUsers, setTypingUsers] = useState([]);
  const [recordingUsers, setRecordingUsers] = useState([]);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const { notifyTyping, stopTyping } = useConversationActivity(selectedConversation?.id, token, isRecording);
  useRemoteActivityExpiry(selectedConversation?.id, typingUsers, recordingUsers, setTypingUsers, setRecordingUsers);
  useActivityFallback(selectedConversation?.id, token, isRealtimeConnected, setTypingUsers, setRecordingUsers);
  const [isTyping, setIsTyping] = useState(false);
  
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const audioInputRef = useRef(null);
  const documentInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordingIntervalRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const discardRecordingRef = useRef(false);

  // Share the request with the navigation and support panel.
  const fetchConversations = useCallback(async () => {
    if (!token) return;
    try {
      const list = await refreshConversations();
      if (list) { publishConversationPhotos(list); setConversations(list); }
    } finally {
      setLoading(false);
    }
  }, [token, refreshConversations]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/connexion');
      return;
    }
    fetchConversations();
    // Disabled polling to prevent message flickering
    // const interval = setInterval(fetchConversations, 60000); // 60s
    // return () => clearInterval(interval);
  }, [authLoading, isAuthenticated, navigate, fetchConversations]);

  // Scroll to top on page load and conversation change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [selectedConversation]);

  const loadMessages = useCallback(async (conversationId, forceReload = false) => {
    try {
      const response = await axios.get(`${API}/conversations/${conversationId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const newMessages = response.data.messages || [];
      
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
      
      // Mark as read
      await axios.put(`${API}/conversations/${conversationId}/read`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => {});
      
      // Update unread count in conversations list
      setConversations(prev => prev.map(c => 
        c.id === conversationId ? { ...c, unread_count: 0 } : c
      ));
    } catch (error) {
      console.error('Error loading messages:', error);
    }
  }, [token]);

  // HTTP polling for messages (WebSocket disabled due to Apache configuration)
  useEffect(() => {
    if (!selectedConversation) return;

    // Disabled polling to prevent message flickering
    // const pollingInterval = setInterval(() => {
    //   loadMessages(selectedConversation.id);
    // }, 15000); // Reduced from 10s to 15s to reduce flickering
    
    // return () => clearInterval(pollingInterval);
  }, [selectedConversation, loadMessages]);

  // Scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Send message
  const handleMessageDeleted = useCallback((messageId) => {
    setMessages(prev => prev.filter(m => m.id !== messageId));
    fetchConversations();
  }, [fetchConversations]);

  const handleDeleteConversation = async (conversationId, e) => {
    e.stopPropagation(); // Prevent selecting the conversation when clicking delete
    
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette conversation et tous ses messages ?')) {
      return;
    }

    try {
      await axios.delete(`${API}/conversations/${conversationId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      // Remove conversation from list
      setConversations(prev => prev.filter(c => c.id !== conversationId));

      // If the deleted conversation was selected, clear selected conversation and messages
      if (selectedConversation?.id === conversationId) {
        setSelectedConversation(null);
        setMessages([]);
      }

      toast.success('Conversation supprimée');
    } catch (error) {
      console.error('Error deleting conversation:', error);
      toast.error('Erreur lors de la suppression de la conversation');
    }
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!newMessage.trim() || !selectedConversation || sending) return;

    const messageContent = newMessage.trim();
    setNewMessage('');
    setSending(true);
    
    // Stop typing indicator
    stopTyping();

    const optimisticMessage = {
      id: `temp-${Date.now()}`,
      conversation_id: selectedConversation.id,
      sender_id: user.id,
      text: messageContent,
      created_at: new Date().toISOString(),
      is_read: false,
      status: 'sending',
      is_optimistic: true
    };

    setMessages(prev => [...prev, optimisticMessage]);

    try {
      const response = await axios.post(`${API}/conversations/${selectedConversation.id}/messages`, {
        content: messageContent
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setMessages(prev => prev.map(m => 
        m.id === optimisticMessage.id ? response.data : m
      ));
      
      // Update last message in conversations
      setConversations(prev => prev.map(c => 
        c.id === selectedConversation.id 
          ? { ...c, last_message: messageContent, last_message_at: new Date().toISOString() }
          : c
      ));
    } catch (error) {
      setMessages(prev => prev.filter(m => m.id !== optimisticMessage.id));
      setNewMessage(messageContent);
      toast.error('Erreur lors de l\'envoi');
    } finally {
      setSending(false);
    }
  };
  
  // Typing indicator functionality
  const setTypingStatus = async (isTyping) => {
    if (!selectedConversation || !token) return;
    try {
      await axios.post(
        `${API}/conversations/${selectedConversation.id}/typing`,
        { is_typing: isTyping },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (error) {
      console.error('Error setting typing status:', error);
    }
  };
  
  const handleTyping = (e) => {
    setNewMessage(e.target.value);
    notifyTyping(e.target.value);
  };

  // Voice recording indicator functionality
  const setVoiceRecordingStatus = async (isRecording) => {
    if (!selectedConversation || !token) return;
    try {
      await axios.post(
        `${API}/conversations/${selectedConversation.id}/voice-recording`,
        { is_recording: isRecording },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (error) {
      console.error('Error setting voice recording status:', error);
    }
  };
  
  // Audio recording functionality
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      const chunks = [];
      
      mediaRecorderRef.current.ondataavailable = (e) => {
        chunks.push(e.data);
      };
      
      mediaRecorderRef.current.onstop = async () => {
        if (discardRecordingRef.current) {
          discardRecordingRef.current = false;
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        const audioBlob = new Blob(chunks, { type: 'audio/webm' });
        const audioFile = new File([audioBlob], 'recording.webm', { type: 'audio/webm' });
        
        setUploadingFile(true);
        const formData = new FormData();
        formData.append('file', audioFile);
        formData.append('duration', recordingTime);
        
        try {
          console.log('Uploading recorded audio for conversation:', selectedConversation.id);
          const response = await axios.post(
            `${API}/conversations/${selectedConversation.id}/upload-audio`,
            formData,
            { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
          );
          
          console.log('Recorded audio upload response:', response.data);
          
          if (response.data.message) {
            setMessages(prev => [...prev, response.data.message]);
            scrollToBottom();
          }
        } catch (error) {
          console.error('Error uploading recording:', error);
          toast.error('Erreur lors de l\'envoi du message vocal');
        } finally {
          setUploadingFile(false);
        }
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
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
      toast.info('Enregistrement annulé');
    }
  };
  
  // Override recording functions to send status
  const startRecordingWithStatus = async () => {
    try {
      await startRecording();
      await setVoiceRecordingStatus(true);
    } catch (_) {
      await setVoiceRecordingStatus(false);
    }
  };
  
  const stopRecordingWithStatus = () => {
    setVoiceRecordingStatus(false);
    stopRecording();
  };
  
  const cancelRecordingWithStatus = () => {
    setVoiceRecordingStatus(false);
    cancelRecording();
  };
  
  // Authenticated WebSocket: messages, typing and voice-recording are immediate.
  useEffect(() => {
    if (!selectedConversation?.id || !token) return undefined;
    return createChatRealtime({
      conversationId: selectedConversation.id,
      token,
      onStatusChange: setIsRealtimeConnected,
      onReconnect: () => loadMessages(selectedConversation.id),
      onEvent: (event) => {
        if (event.type === 'new_message' && event.message) {
          // If message is for current conversation, add it
          if (event.conversation_id === selectedConversation.id || !event.conversation_id) {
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
          fetchConversations();
          
          // Show notification if message is not from current user and not for current conversation
          if (event.message?.sender_id !== user?.id && event.conversation_id !== selectedConversation.id) {
            const senderName = event.message?.sender_name || event.message?.sender_type === 'seller' ? 'Vendeur' : 'Client';
            
            // Show toast notification
            toast.info(`Nouveau message de ${senderName}`, {
              action: {
                label: 'Voir',
                onClick: () => {
                  if (event.conversation_id) {
                    // Find and select the conversation
                    const conversation = conversationsRef.current.find(c => c.id === event.conversation_id);
                    if (conversation) {
                      setSelectedConversation(conversation);
                    }
                  }
                }
              }
            });
            
            // Show browser notification
            notificationService.showNotification(`Nouveau message de ${senderName}`, {
              body: event.message?.content || event.message?.text || 'Message',
              icon: '/logo192.png',
              badge: '/badge72.png',
              tag: `chat-${event.conversation_id}`,
              requireInteraction: false,
              onClick: () => {
                if (event.conversation_id) {
                  const conversation = conversationsRef.current.find(c => c.id === event.conversation_id);
                  if (conversation) {
                    setSelectedConversation(conversation);
                  }
                }
                window.focus();
              }
            });
          }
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
          if (event.conversation_id === selectedConversation.id || !event.conversation_id) {
            const participant = { id: event.user_id, name: selectedConversation.other_party_name || selectedConversation.seller_name || 'Votre interlocuteur' };
            setTypingUsers(event.is_typing ? [participant] : []);
          }
          return;
        }
        
        // Handle voice recording status - show if it's for the current conversation
        if (event.type === 'voice_recording_status') {
          if (event.conversation_id === selectedConversation.id || !event.conversation_id) {
            const participant = { id: event.user_id, name: selectedConversation.other_party_name || selectedConversation.seller_name || 'Votre interlocuteur' };
            setRecordingUsers(event.is_recording ? [participant] : []);
          }
          return;
        }
      },
    });
  }, [selectedConversation?.id, selectedConversation?.other_party_name, selectedConversation?.seller_name, token, user?.id, fetchConversations, loadMessages]);

  // Poll for new messages (backup if WebSocket fails)
  useEffect(() => {
    if (!selectedConversation?.id || !token || isRealtimeConnected) return;
    
    const pollInterval = setInterval(() => {
      loadMessages(false); // Don't force reload, just merge new messages
      fetchConversations();
    }, 10000); // Poll every 10 seconds
    
    return () => clearInterval(pollInterval);
  }, [selectedConversation?.id, token, isRealtimeConnected, loadMessages, fetchConversations]);

  const formatTime = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return "Aujourd'hui";
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return "Hier";
    return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  };

  const formatLastMessageTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) {
      return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  };

  // Group messages by date
  const groupedMessages = messages.reduce((groups, message) => {
    const date = formatDate(message.created_at);
    if (!groups[date]) groups[date] = [];
    groups[date].push(message);
    return groups;
  }, {});

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Media upload handlers
  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !selectedConversation) return;
    
    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      console.log('Uploading image for conversation:', selectedConversation.id);
      const response = await axios.post(
        `${API}/conversations/${selectedConversation.id}/upload-image`,
        formData,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
      );
      
      console.log('Image upload response:', response.data);
      
      if (response.data.message) {
        setMessages(prev => [...prev, response.data.message]);
        scrollToBottom();
      }
    } catch (error) {
      console.error('Error uploading image:', error);
      toast.error('Erreur lors de l\'envoi de l\'image');
    } finally {
      setUploadingFile(false);
      setShowMediaMenu(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDocumentUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !selectedConversation) return;
    
    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      console.log('Uploading document for conversation:', selectedConversation.id);
      const response = await axios.post(
        `${API}/conversations/${selectedConversation.id}/upload-document`,
        formData,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
      );
      
      console.log('Document upload response:', response.data);
      
      if (response.data.message) {
        setMessages(prev => [...prev, response.data.message]);
        scrollToBottom();
      }
    } catch (error) {
      console.error('Error uploading document:', error);
      toast.error('Erreur lors de l\'envoi du document');
    } finally {
      setUploadingFile(false);
      setShowMediaMenu(false);
      if (documentInputRef.current) {
        documentInputRef.current.value = '';
      }
    }
  };

  const handleAudioUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !selectedConversation) return;
    
    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      console.log('Uploading audio for conversation:', selectedConversation.id);
      const response = await axios.post(
        `${API}/conversations/${selectedConversation.id}/upload-audio`,
        formData,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' } }
      );
      
      console.log('Audio upload response:', response.data);
      
      if (response.data.message) {
        setMessages(prev => [...prev, response.data.message]);
        scrollToBottom();
      }
    } catch (error) {
      console.error('Error uploading audio:', error);
      toast.error('Erreur lors de l\'envoi de l\'audio');
    } finally {
      setUploadingFile(false);
      setShowMediaMenu(false);
      if (audioInputRef.current) {
        audioInputRef.current.value = '';
      }
    }
  };

  const formatRecordingTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Filter conversations
  const filteredConversations = conversations.filter(c => 
    !searchTerm || 
    c.seller_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.product_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  useEffect(() => {
    const targetConversationId = searchParams.get('conversation');
    if (!targetConversationId || conversations.length === 0) return;
    const target = conversations.find((c) => c.id === targetConversationId);
    if (target) {
      setSelectedConversation(target);
      loadMessages(target.id, true);
    }
  }, [searchParams, conversations, loadMessages]);

  return (
    <div className="chat-page home-premium-gradient" data-testid="customer-chat-page">
      <div className="chat-page-container">
        <div className="chat-page-panel premium-panel-soft overflow-hidden">
          <div className="chat-page-content flex">
            
            {/* Conversations List */}
            <div className={`min-h-0 w-full lg:w-96 ${selectedConversation ? 'hidden lg:block' : 'block'}`}>
              <ConversationList loading={loading || authLoading} conversations={conversations} userId={user?.id} activeId={selectedConversation?.id}
                onSelect={c => { setSelectedConversation(c); loadMessages(c.id, true); }} onDelete={handleDeleteConversation}
                headerAction={<button type="button" onClick={handleLogout} className="rounded-lg p-2 text-slate-300 hover:bg-white/10" aria-label="Déconnexion"><LogOut className="h-4 w-4" /></button>} />
            </div>

            {/* Chat Area (Right Panel) */}
            <div className={`min-h-0 min-w-0 flex-1 flex-col ${selectedConversation ? 'flex' : 'hidden lg:flex'}`}>
              {selectedConversation ? (
                <>
                  {/* Chat Header */}
                  <div className="flex items-center gap-3 border-b border-gray-200 bg-white p-3 md:p-4">
                    <button type="button" onClick={() => { stopTyping(); setSelectedConversation(null); }} className="rounded-full p-2 hover:bg-gray-100 lg:hidden" aria-label="Retour aux conversations"><ArrowLeft className="h-5 w-5" /></button>
                    <ChatParticipantAvatar conversation={selectedConversation} user={user} name={participantName(selectedConversation, user?.id)} />
                    <span className="min-w-0 truncate font-semibold text-gray-900">{participantName(selectedConversation, user?.id)}</span>
                  </div>
                  <ConversationProduct conversation={selectedConversation} userId={user?.id} />
              <ConversationActivity typingUsers={typingUsers} recordingUsers={recordingUsers} />

                  {/* Messages */}
                  <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
                    {Object.entries(groupedMessages).map(([date, dateMessages]) => (
                      <div key={date}>
                        <div className="flex items-center justify-center my-4">
                          <span className="px-3 py-1 bg-white text-xs text-gray-500 rounded-full shadow-sm border">
                            {date}
                          </span>
                        </div>
                        {dateMessages.map((message) => {
                          const isOwn = isOwnMessage(message, user?.id);
                          return (
                          <div
                            key={message.id}
                            className={`flex items-end gap-1 ${isOwn ? 'justify-end [&>span:first-child]:order-last' : 'justify-start'} mb-3`}
                          >
                            <ChatParticipantAvatar conversation={selectedConversation} user={user} senderId={message.sender_id}
                              name={message.sender_name} fallbackPhoto={message.sender_photo} className="h-8 w-8 text-xs" />
                            {isOwn && selectedConversation && (
                              <ChatMessageDeleteButton
                                token={token}
                                conversationId={selectedConversation.id}
                                messageId={message.id}
                                onDeleted={handleMessageDeleted}
                                className="text-purple-200 hover:text-white"
                                disabled={message.status === 'sending' || String(message.id).startsWith('temp-')}
                              />
                            )}
                            <div
                              className={`${message.media_type === 'image' && !message.content && !message.text ? 'max-w-[75%]' : 'max-w-[75%] px-4 py-2.5 rounded-2xl'} ${
                                message.media_type === 'image' && !message.content && !message.text ? '' : isOwn
                                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-br-md'
                                  : 'bg-white text-gray-800 rounded-bl-md shadow-sm border border-gray-100'
                              } ${message.status === 'sending' ? 'opacity-70' : ''}`}
                            >
                              {message.type === 'offer' ? (
                                <div className="space-y-2">
                                  <p className="text-sm font-semibold">Offre spéciale reçue</p>
                                  <p className="text-sm">{(message.offer_price_fcfa || 0).toLocaleString()} FCFA</p>
                                  <Link
                                    to={message.offer_url || '#'}
                                    className="inline-flex items-center gap-1 text-xs underline"
                                  >
                                    <Tag className="w-3 h-3" />
                                    Voir l'offre et payer
                                  </Link>
                                  {message.text && <p className="text-xs opacity-90">{message.text}</p>}
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {message.media_type === 'image' && (
                                    <ChatImagePreview src={message.file_url || message.attachment} />
                                  )}
                                  {message.media_type === 'document' && (
                                    <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                                      <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                                        <FileText className="w-6 h-6 text-blue-600" />
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-blue-900 truncate">{message.file_name}</p>
                                        <p className="text-xs text-blue-600">
                                          {message.file_size ? `${(message.file_size / 1024).toFixed(1)} KB` : 'Document'}
                                        </p>
                                      </div>
                                      <a 
                                        href={message.file_url} 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                                      >
                                        <FileText className="w-4 h-4" />
                                        Télécharger
                                      </a>
                                    </div>
                                  )}
                                  {message.media_type === 'audio' && (
                                    <div className="space-y-2">
                                      <CustomAudioPlayer audioUrl={message.file_url} duration={message.duration} />
                                    </div>
                                  )}
                                  {message.content && (
                                    <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                                  )}
                                  {message.text && !message.content && (
                                    <p className="text-sm whitespace-pre-wrap">{message.text}</p>
                                  )}
                                </div>
                              )}
                              <div className={`flex items-center justify-end gap-1 mt-1 ${
                                isOwn ? 'text-purple-200' : 'text-gray-400'
                              }`}>
                                <span className="text-[10px]">{formatTime(message.created_at)}</span>
                                {isOwn && (
                                  message.status === 'sending' ? (
                                    <Clock className="w-3 h-3" />
                                  ) : message.is_read ? (
                                    <CheckCheck className="w-3 h-3" />
                                  ) : (
                                    <Check className="w-3 h-3" />
                                  )
                                )}
                              </div>
                            </div>
                          </div>
                        );
                        })}
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                  
                  {/* Message Input */}
                  <form onSubmit={handleSend} className="p-4 border-t border-gray-200 bg-white">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setShowMediaMenu(!showMediaMenu)}
                          disabled={uploadingFile}
                        >
                          <Upload className="w-4 h-4" />
                        </Button>
                        
                        {showMediaMenu && (
                          <div className="absolute bottom-full left-0 mb-2 bg-white border rounded-lg shadow-lg p-2 space-y-1 z-10">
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
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={stopRecordingWithStatus}
                                  className="w-full justify-start text-red-600"
                                >
                                  <X className="w-4 h-4 mr-2" />
                                  Stop ({formatRecordingTime(recordingTime)})
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={startRecordingWithStatus}
                                  className="w-full justify-start"
                                >
                                  <Mic className="w-4 h-4 mr-2" />
                                  Enregistrer
                                </Button>
                              )}
                            </div>
                          </div>
                        )}
                        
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
                      </div>
                      
                      <Input
                        value={newMessage}
                        onChange={handleTyping}
                        placeholder="Écrivez votre message..."
                        className="flex-1 bg-gray-50 border-gray-200 focus:border-purple-400"
                        disabled={sending || uploadingFile}
                      />
                      <Button
                        type="submit"
                        disabled={!newMessage.trim() || sending || uploadingFile}
                        className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 px-6"
                      >
                        {sending || uploadingFile ? (
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                      </Button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center bg-gray-50">
                  <div className="text-center p-8">
                    <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gradient-to-br from-purple-100 to-indigo-100 flex items-center justify-center">
                      <MessageCircle className="w-10 h-10 text-purple-500" />
                    </div>
                    <h3 className="text-xl font-semibold text-gray-900 mb-2">Vos messages</h3>
                    <p className="text-gray-500 max-w-sm">
                      Sélectionnez une conversation pour voir vos messages avec les vendeurs.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerChatPage;
